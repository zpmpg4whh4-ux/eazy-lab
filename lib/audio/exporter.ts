import { fxTail, registerVoiceFx } from "../effects";
import { eazyVoiceTail, isEazyVoiceActive } from "../effects/eazyVoice";
import { registerAutotune } from "../effects/autotune";
import { playDrum, playSample } from "../instruments/drumMachine";
import { NoteVoice, playNoteVoice } from "../instruments/synthesizer";
import { Project } from "../types";
import { beatsToSec } from "./edit";
import { applyClipGain } from "./fades";
import { Mixer } from "./mixer";
import { eventsInRange, isAudible, noteEventsInRange, songEndBeat } from "./scheduler";
import { encodeWav } from "./wav";
import { normalizeChannels, peakOf } from "./limiter";

const SAMPLE_RATE = 44100;

/** Renderiza toda la canción. Lanza un error si algo falta: nunca exporta una mezcla incompleta. */
export async function renderMix(p: Project, buffers: (assetId: string) => AudioBuffer | undefined) {
  const clips = p.clips.filter((c) => isAudible(p, c.trackId));
  const noteClips = p.noteClips.filter((c) => isAudible(p, c.trackId));
  const notes = noteEventsInRange({ ...p, noteClips }, 0, Infinity);
  if (!clips.length && !notes.length) throw new Error("No hay audio audible para exportar (revisa clips, Mute y Solo).");
  const missing = clips.find((c) => !buffers(c.assetId));
  if (missing) throw new Error(`Falta el audio del clip "${missing.name}".`);
  const missingSample = p.tracks
    .filter((t) => isAudible(p, t.id))
    .flatMap((t) => Object.values(t.kit ?? {}))
    .find((pad) => pad.sampleAssetId && !buffers(pad.sampleAssetId));
  if (missingSample) throw new Error(`Falta el sample "${missingSample.sampleName ?? "del sampler"}".`);

  const tail =
    0.1 +
    Math.max(0, ...p.tracks.filter((t) => isAudible(p, t.id)).map((t) => (isEazyVoiceActive(t) ? eazyVoiceTail(t.eazyVoice!, p.bpm) : fxTail(t.fx, p.bpm)) + (t.kind === "synth" ? (t.synth?.release ?? 0) : t.kind === "drum" ? 0.5 : 0)));
  const seconds = beatsToSec(songEndBeat({ ...p, clips, noteClips }), p.bpm) + tail;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  await registerAutotune(ctx); // en navegadores sin worklet offline, la voz sale sin corregir
  await registerVoiceFx(ctx);
  const mixer = new Mixer(ctx);
  mixer.sync(p);
  for (const ev of eventsInRange(clips, p.bpm, 0)) {
    const src = ctx.createBufferSource();
    src.buffer = buffers(ev.clip.assetId)!;
    const gain = ctx.createGain();
    applyClipGain(gain.gain, ev.delay, ev.duration, ev.clip, ev.elapsed);
    src.connect(gain);
    gain.connect(mixer.input(ev.clip.trackId)!);
    src.start(ev.delay, ev.offset, ev.duration);
  }
  const monoVoices = new Map<string, { voice: NoteVoice; pitch: number }>();
  const openHats = new Map<string, AudioScheduledSourceNode[]>();
  for (const ev of notes) {
    const track = p.tracks.find((t) => t.id === ev.trackId)!;
    const at = beatsToSec(ev.beat, p.bpm);
    if (ev.sound) {
      if (ev.sound === "hat") {
        for (const src of openHats.get(ev.trackId) ?? []) {
          try { src.stop(at); } catch { /* ya terminó */ }
        }
        openHats.delete(ev.trackId);
      }
      const sampleId = track.kit?.[ev.sound]?.sampleAssetId;
      const sampleBuffer = sampleId ? buffers(sampleId) : undefined;
      const voices = sampleBuffer
        ? playSample(ctx, mixer.input(ev.trackId)!, sampleBuffer, ev.velocity, at)
        : playDrum(ctx, mixer.input(ev.trackId)!, ev.sound, ev.velocity, at);
      if (ev.sound === "openhat") openHats.set(ev.trackId, voices);
      if (ev.sound === "kick" && (p.sidechain ?? false)) {
        for (const t of p.tracks) {
          if (t.kind === "synth" && (t.synth?.mono || /808|bajo|bass/i.test(t.name))) mixer.duck(t.id, at);
        }
      }
    } else if (track.synth) {
      const prev = monoVoices.get(ev.trackId);
      if (track.synth.mono && prev) prev.voice.cut(at);
      const voice = playNoteVoice(ctx, mixer.input(ev.trackId)!, track.synth, ev.pitch!, ev.velocity, at, beatsToSec(ev.length, p.bpm), prev?.pitch);
      if (track.synth.mono || (track.synth.glide ?? 0) > 0) monoVoices.set(ev.trackId, { voice, pitch: ev.pitch! });
    }
  }
  const out = await ctx.startRendering();
  let channels: Float32Array[] = [out.getChannelData(0), out.getChannelData(1)];
  // Con «Pegada EAZY» la exportación se normaliza a -1 dBFS: fuerte sin saturar.
  let peak = peakOf(channels);
  if (p.masterLimiter ?? true) {
    const normalized = normalizeChannels(channels);
    channels = normalized.channels;
    peak = normalized.peak;
  }
  return { blob: new Blob([encodeWav(channels, SAMPLE_RATE)], { type: "audio/wav" }), peak, seconds, channels, sampleRate: SAMPLE_RATE };
}
