// Validación y saneamiento de proyectos que vienen de fuera (respaldo
// .eazylab, comunidad o IndexedDB dañado). Un proyecto mal formado debe
// dar un error claro, nunca tumbar el estudio ni congelar la app:
// límites de cantidad, rangos finitos y referencias comprobadas.
import {
  COLORS,
  defaultEffects,
  defaultKit,
  defaultSynth,
  DRUM_SOUNDS,
  Effects,
  KEYS,
  migrate,
  Pattern,
  Project,
  SCHEMA_VERSION,
  Track,
} from "../types";
import { sanitizeEazyVoice } from "../effects/eazyVoice";

export const LIMITS = {
  tracks: 32,
  clips: 500,
  noteClips: 500,
  patterns: 128,
  notesPerClip: 10000,
  assets: 200,
  nameLength: 120,
  durationSec: 3600,
  beats: 100000,
} as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
const str = (v: unknown, fallback: string, max: number = LIMITS.nameLength): string =>
  typeof v === "string" && v.trim() ? v.slice(0, max) : fallback;
const bool = (v: unknown, fallback = false): boolean => (typeof v === "boolean" ? v : fallback);
const idOf = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= 200 ? v : null);

function fail(detail: string): never {
  throw new Error(`El proyecto está dañado o no es válido: ${detail}.`);
}

function sanitizeFx(raw: unknown): Effects {
  const defaults = defaultEffects();
  if (!isRecord(raw)) return defaults;
  const out = { ...defaults } as unknown as Record<string, Record<string, unknown>>;
  for (const name of Object.keys(defaults) as (keyof Effects)[]) {
    const src = isRecord(raw[name]) ? (raw[name] as Record<string, unknown>) : {};
    const base = defaults[name] as unknown as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...base, on: bool(src.on, base.on as boolean) };
    for (const key of Object.keys(base)) {
      if (key === "on") continue;
      const fallback = base[key] as number;
      // Rangos amplios pero finitos: nada de NaN/Infinity en el grafo de audio.
      merged[key] = num(src[key], fallback, -100000, 100000);
    }
    out[name] = merged;
  }
  const fx = out as unknown as Effects;
  fx.delay.division = [0.25, 0.5, 0.75, 1].includes(fx.delay.division ?? 0) ? fx.delay.division : undefined;
  fx.delay.feedback = num(fx.delay.feedback, 0.35, 0, 0.9);
  fx.delay.mix = num(fx.delay.mix, 0.3, 0, 1);
  fx.reverb.mix = num(fx.reverb.mix, 0.25, 0, 1);
  fx.reverb.decay = num(fx.reverb.decay, 2, 0.1, 12);
  return fx;
}

function sanitizeTrack(raw: unknown, index: number): Track {
  if (!isRecord(raw)) fail(`la pista ${index + 1} no es válida`);
  const id = idOf(raw.id);
  if (!id) fail(`la pista ${index + 1} no tiene identificador`);
  const kind = raw.kind === "drum" || raw.kind === "synth" || raw.kind === "audio" ? raw.kind : undefined;
  const track: Track = {
    id,
    name: str(raw.name, `Pista ${index + 1}`, 80),
    color: typeof raw.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : COLORS[index % COLORS.length],
    volume: num(raw.volume, 0.8, 0, 1.5),
    pan: num(raw.pan, 0, -1, 1),
    mute: bool(raw.mute),
    solo: bool(raw.solo),
    locked: bool(raw.locked),
    fx: sanitizeFx(raw.fx),
    eazyVoice: sanitizeEazyVoice(raw.eazyVoice),
    kind,
  };
  if (kind === "drum" || isRecord(raw.kit)) {
    const kit = defaultKit();
    if (isRecord(raw.kit)) {
      for (const { id: sound } of DRUM_SOUNDS) {
        const pad = isRecord(raw.kit[sound]) ? (raw.kit[sound] as Record<string, unknown>) : {};
        kit[sound] = {
          volume: num(pad.volume, 0.8, 0, 1.5),
          mute: bool(pad.mute),
          ...(idOf(pad.sampleAssetId) ? { sampleAssetId: idOf(pad.sampleAssetId)!, sampleName: str(pad.sampleName, "Sample", 80) } : {}),
        };
      }
    }
    track.kit = kit;
  }
  if (kind === "synth" || isRecord(raw.synth)) {
    const synth = { ...defaultSynth(), ...(isRecord(raw.synth) ? raw.synth : {}) };
    const waves: OscillatorType[] = ["sine", "triangle", "sawtooth", "square"];
    synth.wave1 = waves.includes(synth.wave1) ? synth.wave1 : "sawtooth";
    synth.wave2 = waves.includes(synth.wave2) ? synth.wave2 : "square";
    synth.mix = num(synth.mix, 0.35, 0, 1);
    synth.detune = num(synth.detune, 8, -1200, 1200);
    synth.octave2 = Math.round(num(synth.octave2, 0, -3, 3));
    synth.attack = num(synth.attack, 0.01, 0, 5);
    synth.decay = num(synth.decay, 0.2, 0, 10);
    synth.sustain = num(synth.sustain, 0.6, 0, 1);
    synth.release = num(synth.release, 0.25, 0, 10);
    synth.cutoff = num(synth.cutoff, 3500, 30, 20000);
    synth.resonance = num(synth.resonance, 1, 0, 30);
    synth.volume = num(synth.volume, 0.5, 0, 1.5);
    synth.unison = Math.round(num(synth.unison, 1, 1, 5));
    synth.vibratoRate = num(synth.vibratoRate, 5, 0, 20);
    synth.vibratoDepth = num(synth.vibratoDepth, 0, 0, 200);
    synth.sub = num(synth.sub, 0, 0, 1);
    synth.drive = num(synth.drive, 0, 0, 1);
    synth.glide = num(synth.glide, 0, 0, 0.5);
    synth.mono = bool(synth.mono);
    if (typeof synth.preset !== "string") delete synth.preset;
    track.synth = synth;
  }
  return track;
}

function sanitizePattern(raw: unknown, index: number): Pattern {
  if (!isRecord(raw)) fail(`el patrón ${index + 1} no es válido`);
  const id = idOf(raw.id);
  if (!id) fail(`el patrón ${index + 1} no tiene identificador`);
  const bars = raw.bars === 2 || raw.bars === 4 ? raw.bars : 1;
  const count = bars * 16;
  const stepsRaw = isRecord(raw.steps) ? raw.steps : {};
  const steps = Object.fromEntries(
    DRUM_SOUNDS.map(({ id: sound }) => {
      const arr = Array.isArray(stepsRaw[sound]) ? (stepsRaw[sound] as unknown[]) : [];
      return [sound, Array.from({ length: count }, (_, i) => arr[i] === true)];
    }),
  ) as Pattern["steps"];
  const perStep = (src: unknown, min: number, max: number, fallback: number) => {
    if (!isRecord(src)) return undefined;
    const out: Record<string, number[]> = {};
    for (const { id: sound } of DRUM_SOUNDS) {
      const arr = src[sound];
      if (Array.isArray(arr)) out[sound] = Array.from({ length: count }, (_, i) => num(arr[i], fallback, min, max));
    }
    return Object.keys(out).length ? out : undefined;
  };
  return {
    id,
    name: str(raw.name, `Patrón ${index + 1}`, 80),
    steps,
    bars,
    swing: num(raw.swing, 0, 0, 0.6),
    velocity: perStep(raw.velocity, 0.05, 1, 1) as Pattern["velocity"],
    rolls: perStep(raw.rolls, 1, 4, 1) as Pattern["rolls"],
  };
}

/**
 * Convierte datos crudos en un Project seguro o lanza un error claro.
 * Lo que falta con un valor por defecto sensato (tonalidad, loop…) se
 * rellena; lo extremo o corrupto se rechaza.
 */
export function validateProject(raw: unknown): Project {
  if (!isRecord(raw)) fail("falta el proyecto");
  if (typeof raw.schema === "number" && raw.schema > SCHEMA_VERSION)
    throw new Error("Este proyecto es de una versión más nueva de EAZY LAB.");
  if (!Array.isArray(raw.tracks) || raw.tracks.length === 0) fail("no tiene pistas");
  if (raw.tracks.length > LIMITS.tracks) fail(`tiene más de ${LIMITS.tracks} pistas`);
  const clipsRaw = Array.isArray(raw.clips) ? raw.clips : [];
  const noteClipsRaw = Array.isArray(raw.noteClips) ? raw.noteClips : [];
  const patternsRaw = Array.isArray(raw.patterns) ? raw.patterns : [];
  if (clipsRaw.length > LIMITS.clips) fail(`tiene más de ${LIMITS.clips} clips de audio`);
  if (noteClipsRaw.length > LIMITS.noteClips) fail(`tiene más de ${LIMITS.noteClips} clips de notas`);
  if (patternsRaw.length > LIMITS.patterns) fail(`tiene más de ${LIMITS.patterns} patrones`);

  const tracks = raw.tracks.map(sanitizeTrack);
  const trackIds = new Set(tracks.map((t) => t.id));
  if (trackIds.size !== tracks.length) fail("hay pistas con el mismo identificador");
  const patterns = patternsRaw.map(sanitizePattern);
  const patternIds = new Set(patterns.map((p) => p.id));

  const clips = clipsRaw.map((c, i) => {
    if (!isRecord(c)) fail(`el clip ${i + 1} no es válido`);
    const id = idOf(c.id);
    const trackId = idOf(c.trackId);
    const assetId = idOf(c.assetId);
    if (!id || !trackId || !assetId || !trackIds.has(trackId)) fail(`el clip ${i + 1} apunta a una pista que no existe`);
    const duration = num(c.duration, 0, 0, LIMITS.durationSec);
    if (duration <= 0) fail(`el clip ${i + 1} no tiene duración`);
    return {
      id,
      trackId,
      assetId,
      name: str(c.name, `Clip ${i + 1}`, 120),
      startBeat: num(c.startBeat, 0, 0, LIMITS.beats),
      offset: num(c.offset, 0, 0, LIMITS.durationSec),
      duration,
      gain: num(c.gain, 1, 0, 4),
      fadeIn: num(c.fadeIn, 0, 0, duration / 2),
      fadeOut: num(c.fadeOut, 0, 0, duration / 2),
      ...(c.muted === true ? { muted: true } : {}),
      ...(idOf(c.takeGroup) ? { takeGroup: idOf(c.takeGroup)! } : {}),
    };
  });

  const noteClips = noteClipsRaw.map((c, i) => {
    if (!isRecord(c)) fail(`el clip de notas ${i + 1} no es válido`);
    const id = idOf(c.id);
    const trackId = idOf(c.trackId);
    if (!id || !trackId || !trackIds.has(trackId)) fail(`el clip de notas ${i + 1} apunta a una pista que no existe`);
    const patternId = idOf(c.patternId);
    if (patternId && !patternIds.has(patternId)) fail(`el clip de notas ${i + 1} apunta a un patrón que no existe`);
    const notesRaw = Array.isArray(c.notes) ? c.notes : undefined;
    if (notesRaw && notesRaw.length > LIMITS.notesPerClip) fail(`un clip tiene más de ${LIMITS.notesPerClip} notas`);
    const notes = notesRaw?.map((n, j) => {
      if (!isRecord(n)) fail(`una nota del clip ${i + 1} no es válida`);
      return {
        id: idOf(n.id) ?? `nota-${i}-${j}`,
        pitch: Math.round(num(n.pitch, 60, 0, 127)),
        start: num(n.start, 0, 0, LIMITS.beats),
        length: num(n.length, 0.25, 0.01, LIMITS.beats),
        velocity: num(n.velocity, 0.85, 0, 1),
      };
    });
    return {
      id,
      trackId,
      name: str(c.name, `Clip ${i + 1}`, 120),
      startBeat: num(c.startBeat, 0, 0, LIMITS.beats),
      length: num(c.length, 4, 0.25, LIMITS.beats),
      offset: num(c.offset, 0, 0, LIMITS.beats),
      ...(patternId ? { patternId } : { notes: notes ?? [] }),
    };
  });

  const loopRaw = isRecord(raw.loop) ? raw.loop : {};
  const loopStart = num(loopRaw.startBeat, 0, 0, LIMITS.beats);
  const loopEnd = num(loopRaw.endBeat, 16, 0, LIMITS.beats);
  const project: Project = {
    id: idOf(raw.id) ?? fail("no tiene identificador"),
    schema: SCHEMA_VERSION,
    name: str(raw.name, "Proyecto sin título", 80),
    createdAt: num(raw.createdAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    updatedAt: num(raw.updatedAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    bpm: Math.round(num(raw.bpm, 120, 40, 300)),
    key: typeof raw.key === "string" && KEYS.includes(raw.key) ? raw.key : "C menor",
    masterVolume: num(raw.masterVolume, 0.85, 0, 1.5),
    masterLimiter: bool(raw.masterLimiter, true),
    sidechain: bool(raw.sidechain),
    loop: { on: bool(loopRaw.on), startBeat: loopStart, endBeat: loopEnd > loopStart ? loopEnd : loopStart + 16 },
    tracks,
    clips,
    noteClips,
    patterns,
  };
  return migrate(project);
}
