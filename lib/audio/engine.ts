// Motor central. Todo el audio se programa sobre AudioContext.currentTime; el setInterval solo
// "rellena la agenda" con antelación, por lo que su imprecisión no afecta a la sincronía.
import { playDrum, playSample } from "../instruments/drumMachine";
import { NoteVoice, playNoteVoice } from "../instruments/synthesizer";
import { Clip, DrumSound, patternBeats, patternStepCount, Project } from "../types";
import { registerAutotune } from "../effects/autotune";
import { registerVoiceFx } from "../effects";
import { beatsToSec, secToBeats } from "./edit";
import { Mixer } from "./mixer";
import { applyClipGain } from "./fades";
import { eventsInRange, NoteEvent, noteEventsInRange } from "./scheduler";

const LOOKAHEAD = 1.5; // segundos (holgado porque las pestañas en segundo plano frenan los timers)
const NOTE_LOOKAHEAD = 0.25; // corto para que editar un patrón en vivo se oiga enseguida
const START_DELAY = 0.06;

interface Segment {
  at: number; // tiempo del contexto
  from: number; // beat
  to: number; // beat (Infinity sin loop)
  notesUntil: number; // hasta dónde se han programado las notas
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private project: Project | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private sources = new Set<AudioScheduledSourceNode>();
  private segments: Segment[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextClick = 0;
  private position = 0; // beat cuando está parado o en pausa
  private loopEnabled = true; // se desactiva mientras se graba
  private audition: { patternId: string; trackId: string } | null = null;
  private monoVoices = new Map<string, { voice: NoteVoice; pitch: number }>();
  private openHats = new Map<string, AudioScheduledSourceNode[]>();
  metronome = false;
  playing = false;

  /** Debe llamarse desde un gesto del usuario (exigencia de iOS y Chrome). */
  async init(): Promise<AudioContext> {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      await registerAutotune(this.ctx); // si falla, el autotune deja pasar la señal seca
      await registerVoiceFx(this.ctx); // puerta/de-esser; sin worklet pasan secos
      this.mixer = new Mixer(this.ctx);
      if (this.project) this.mixer.sync(this.project);
      // Al ocultar la pestaña los timers se frenan: se agenda más audio de inmediato.
      document.addEventListener("visibilitychange", () => this.playing && this.tick());
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
    return this.ctx;
  }

  get context() {
    return this.ctx;
  }

  /** Entrada de una pista (monitoreo de micrófono con sus FX). */
  trackInput(trackId: string): AudioNode | undefined {
    return this.mixer?.input(trackId);
  }

  /** Clics de cuenta de entrada: 4 golpes, el primero acentuado. */
  countIn(at: number, bpm: number) {
    const beatSec = 60 / Math.max(40, bpm);
    for (let i = 0; i < 4; i++) this.click(at + i * beatSec, i === 0);
  }

  /** Pico antes del limitador (luz de clip del master). */
  masterPeak(): number {
    const meter = this.mixer?.masterPreMeter;
    if (!meter) return 0;
    const data = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    return peak;
  }

  setBuffer(assetId: string, buffer: AudioBuffer) {
    this.buffers.set(assetId, buffer);
  }

  getBuffer(assetId: string) {
    return this.buffers.get(assetId);
  }

  /** Libera los buffers decodificados que no estén en `keep` (al cambiar de proyecto). */
  releaseBuffersExcept(keep: ReadonlySet<string>) {
    for (const id of this.buffers.keys()) if (!keep.has(id)) this.buffers.delete(id);
  }

  sync(p: Project) {
    const old = this.project;
    const needsReschedule =
      this.playing && old && (old.clips !== p.clips || old.bpm !== p.bpm || old.loop !== p.loop || old.id !== p.id || old.tracks.length !== p.tracks.length);
    const pos = needsReschedule ? this.beatNow() : 0;
    this.project = p;
    this.mixer?.sync(p);
    if (old && old.id !== p.id) this.stop();
    else if (this.audition && !p.patterns.some((x) => x.id === this.audition!.patternId)) this.stop();
    else if (needsReschedule) this.startAt(pos);
  }

  /** Devuelve el instante del contexto en que empieza a sonar. */
  async play(options: { loop?: boolean } = {}): Promise<number> {
    const ctx = await this.init();
    if (this.audition) this.halt();
    this.audition = null;
    this.loopEnabled = options.loop ?? true;
    return this.startAt(this.position, ctx.currentTime + START_DELAY);
  }

  /** Repite un patrón solo, a través de la pista de batería. El cursor del timeline no se mueve. */
  async playPattern(patternId: string, trackId: string) {
    const ctx = await this.init();
    if (this.playing && !this.audition) this.pause();
    this.audition = { patternId, trackId };
    this.loopEnabled = true;
    this.startAt(0, ctx.currentTime + START_DELAY);
  }

  get auditioning() {
    return this.playing ? (this.audition?.patternId ?? null) : null;
  }

  /** Paso 0..15 que suena ahora de ese patrón, o null. */
  patternStep(patternId: string): number | null {
    if (!this.playing || !this.project) return null;
    let beat: number | undefined;
    if (this.audition) {
      if (this.audition.patternId === patternId) beat = this.beatNow();
    } else {
      const now = this.beatNow();
      const clip = this.project.noteClips.find((c) => c.patternId === patternId && now >= c.startBeat && now < c.startBeat + c.length);
      if (clip) beat = now - clip.startBeat + clip.offset;
    }
    if (beat === undefined) return null;
    const pattern = this.project.patterns.find((x) => x.id === patternId);
    const total = pattern ? patternStepCount(pattern) : 16;
    return Math.floor(beat * 4) % total;
  }

  /** Escucha una nota o un golpe suelto a través de su pista. */
  async auditionNote(trackId: string, what: { pitch?: number; sound?: DrumSound }, velocity = 0.8) {
    const ctx = await this.init();
    this.playEvent({ trackId, beat: 0, length: 0, velocity, ...what }, ctx.currentTime + 0.01, 0.35);
  }

  pause() {
    if (!this.playing) return;
    if (this.audition) return this.stop();
    this.position = this.getPositionBeats();
    this.halt();
  }

  stop() {
    this.halt();
    // La escucha de un patrón no mueve el cursor de la canción.
    if (this.audition) this.audition = null;
    else this.position = 0;
  }

  seek(beat: number) {
    if (this.audition) this.stop();
    const b = Math.max(0, beat);
    if (this.playing) this.startAt(b);
    else this.position = b;
  }

  setMetronome(on: boolean) {
    this.metronome = on;
    if (this.playing) this.startAt(this.beatNow());
  }

  /** Cursor de la canción (se queda quieto mientras se escucha un patrón). */
  getPositionBeats(): number {
    return this.audition ? this.position : this.beatNow();
  }

  private beatNow(): number {
    if (!this.playing || !this.ctx || !this.project) return this.position;
    const now = this.ctx.currentTime;
    let seg = this.segments[0];
    for (const s of this.segments) if (s.at <= now) seg = s;
    return seg.from + secToBeats(Math.max(0, now - seg.at), this.project.bpm);
  }

  /** Lo que se está programando: la canción, o un compás con el patrón en escucha. */
  private current(): Project {
    const p = this.project!;
    if (!this.audition) return p;
    const { patternId, trackId } = this.audition;
    const pattern = p.patterns.find((x) => x.id === patternId);
    const beats = pattern ? patternBeats(pattern) : 4;
    return {
      ...p,
      clips: [],
      noteClips: [{ id: "audition", trackId, name: "", startBeat: 0, length: beats, offset: 0, patternId }],
      loop: { on: true, startBeat: 0, endBeat: beats },
    };
  }

  private startAt(beat: number, at?: number): number {
    const ctx = this.ctx!;
    const p = this.current();
    this.halt();
    const start = at ?? ctx.currentTime + START_DELAY;
    const loop = this.loopEnabled && p.loop.on && beat < p.loop.endBeat;
    if (!this.audition) this.position = beat;
    this.playing = true;
    this.segments = [{ at: start, from: beat, to: loop ? p.loop.endBeat : Infinity, notesUntil: beat }];
    this.nextClick = Math.ceil(beat - 1e-6);
    this.scheduleClips(this.segments[0]);
    this.tick();
    this.timer = setInterval(() => this.tick(), 50);
    return start;
  }

  private tick() {
    const ctx = this.ctx!;
    const p = this.current();
    const horizon = ctx.currentTime + LOOKAHEAD;
    for (;;) {
      const seg = this.segments[this.segments.length - 1];
      const segEnd = seg.at + beatsToSec(seg.to - seg.from, p.bpm);
      if (this.metronome) {
        while (this.nextClick < seg.to) {
          const t = seg.at + beatsToSec(this.nextClick - seg.from, p.bpm);
          if (t > horizon) break;
          this.click(t, this.nextClick % 4 === 0);
          this.nextClick++;
        }
      }
      if (segEnd > horizon) break;
      this.scheduleNotes(seg, p); // completa el segmento antes de pasar al siguiente
      const next: Segment = { at: segEnd, from: p.loop.startBeat, to: p.loop.endBeat, notesUntil: p.loop.startBeat };
      this.segments.push(next);
      this.nextClick = Math.ceil(next.from - 1e-6);
      this.scheduleClips(next);
    }
    for (const seg of this.segments) this.scheduleNotes(seg, p);
    // Conserva solo el segmento actual y los futuros.
    while (this.segments.length > 1 && this.segments[1].at <= ctx.currentTime) this.segments.shift();
  }

  private scheduleNotes(seg: Segment, p: Project) {
    const ctx = this.ctx!;
    const ahead = document.hidden ? LOOKAHEAD : NOTE_LOOKAHEAD;
    const upTo = Math.min(seg.to, seg.from + secToBeats(ctx.currentTime + ahead - seg.at, p.bpm));
    if (upTo <= seg.notesUntil) return;
    // Las notas sostenidas solo se recuperan al empezar, no en cada vuelta del loop.
    const resume = seg === this.segments[0] && seg.notesUntil === seg.from;
    for (const ev of noteEventsInRange(p, seg.notesUntil, upTo, resume, seg.to)) {
      this.playEvent(ev, seg.at + beatsToSec(ev.beat - seg.from, p.bpm), beatsToSec(ev.length, p.bpm));
    }
    seg.notesUntil = upTo;
  }

  private playEvent(ev: NoteEvent, at: number, duration: number) {
    const ctx = this.ctx!;
    const out = this.mixer!.input(ev.trackId);
    const track = this.project!.tracks.find((t) => t.id === ev.trackId);
    if (!out || !track) return;
    if (at < ctx.currentTime - 0.1) return; // demasiado tarde: mejor omitir que sonar fuera de tiempo
    const when = Math.max(at, ctx.currentTime);
    const sampleId = ev.sound ? track.kit?.[ev.sound]?.sampleAssetId : undefined;
    const sampleBuffer = sampleId ? this.buffers.get(sampleId) : undefined;
    let voices: AudioScheduledSourceNode[] = [];
    if (ev.sound) {
      // Choke: el hat cerrado corta el abierto de la misma pista.
      if (ev.sound === "hat") {
        for (const src of this.openHats.get(ev.trackId) ?? []) {
          try { src.stop(when); } catch { /* ya terminó */ }
        }
        this.openHats.delete(ev.trackId);
      }
      voices = sampleBuffer
        ? playSample(ctx, out, sampleBuffer, ev.velocity, when)
        : playDrum(ctx, out, ev.sound, ev.velocity, when);
      if (ev.sound === "openhat") this.openHats.set(ev.trackId, voices);
      // Sidechain kick → 808: baja las pistas de bajo con cada kick.
      if (ev.sound === "kick" && (this.project!.sidechain ?? false)) {
        for (const t of this.project!.tracks) {
          if (t.kind === "synth" && (t.synth?.mono || /808|bajo|bass/i.test(t.name))) this.mixer!.duck(t.id, when);
        }
      }
    } else if (track.synth) {
      const prev = this.monoVoices.get(ev.trackId);
      if (track.synth.mono && prev) prev.voice.cut(when);
      const voice = playNoteVoice(ctx, out, track.synth, ev.pitch!, ev.velocity, when, duration, prev?.pitch);
      if (track.synth.mono || (track.synth.glide ?? 0) > 0) {
        this.monoVoices.set(ev.trackId, { voice, pitch: ev.pitch! });
      }
      voices = voice.sources;
    }
    for (const v of voices) {
      this.sources.add(v);
      v.addEventListener("ended", () => this.sources.delete(v));
    }
  }

  private scheduleClips(seg: Segment) {
    const p = this.current();
    for (const ev of eventsInRange(p.clips, p.bpm, seg.from, seg.to)) {
      this.startClip(ev.clip, seg.at + ev.delay, ev.offset, ev.duration, ev.elapsed);
    }
  }

  private startClip(clip: Clip, at: number, offset: number, duration: number, elapsed: number) {
    const ctx = this.ctx!;
    const buffer = this.buffers.get(clip.assetId);
    const out = this.mixer!.input(clip.trackId);
    if (!buffer || !out) return;
    // Si el instante ya pasó, se salta esa parte para mantener la sincronía.
    const late = Math.max(0, ctx.currentTime - at);
    if (late >= duration) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    applyClipGain(gain.gain, at + late, duration - late, clip, elapsed + late);
    src.connect(gain);
    gain.connect(out);
    src.onended = () => {
      gain.disconnect();
      this.sources.delete(src);
    };
    src.start(at + late, offset + late, duration - late);
    this.sources.add(src);
  }

  private click(at: number, accent: boolean) {
    const ctx = this.ctx!;
    if (at < ctx.currentTime) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = accent ? 1600 : 1100;
    gain.gain.setValueAtTime(0.35, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination); // el metrónomo nunca entra en la mezcla exportada
    osc.start(at);
    osc.stop(at + 0.06);
    osc.onended = () => {
      gain.disconnect();
      this.sources.delete(osc);
    };
    this.sources.add(osc);
  }

  private halt() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const s of this.sources) {
      s.onended = null;
      s.stop();
      s.disconnect();
    }
    this.sources.clear();
    this.monoVoices.clear();
    this.openHats.clear();
    this.playing = false;
  }

  /** Pico 0..1 de una pista o del master. */
  level(trackId: string | null): number {
    const meter = trackId ? this.mixer?.meter(trackId) : this.mixer?.masterMeter;
    if (!meter) return 0;
    const data = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    return Math.min(1, peak);
  }

  /** Escucha un archivo suelto (última toma) sin mover el transporte. */
  async preview(assetId: string, offset = 0, duration?: number) {
    const ctx = await this.init();
    const buffer = this.buffers.get(assetId);
    if (!buffer) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0, offset, duration);
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
  }
}

export const engine = new AudioEngine();
