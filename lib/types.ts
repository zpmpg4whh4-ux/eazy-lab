export const SCHEMA_VERSION = 3;

export type TrackKind = "audio" | "drum" | "synth";

export const DRUM_SOUNDS = [
  { id: "kick", name: "Kick" },
  { id: "snare", name: "Snare" },
  { id: "clap", name: "Clap" },
  { id: "hat", name: "Hi-hat" },
  { id: "openhat", name: "Open hat" },
  { id: "tom", name: "Tom" },
  { id: "rim", name: "Rim" },
] as const;
export type DrumSound = (typeof DRUM_SOUNDS)[number]["id"];

export const STEPS = 16; // semicorcheas: un compás de 4/4
export const PATTERN_BEATS = STEPS / 4;

export interface Pattern {
  id: string;
  name: string;
  steps: Record<DrumSound, boolean[]>;
}

export interface KitPad {
  volume: number;
  mute: boolean;
  /** Sample propio del pad (asset en IndexedDB). Sin valor = sonido sintetizado. */
  sampleAssetId?: string;
  sampleName?: string;
}
export type Kit = Record<DrumSound, KitPad>;

export interface SynthSettings {
  wave1: OscillatorType;
  wave2: OscillatorType;
  mix: number; // 0 = solo oscilador 1, 1 = solo oscilador 2
  detune: number; // cents del oscilador 2
  octave2: number; // octavas del oscilador 2
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  cutoff: number;
  resonance: number;
  volume: number;
  /** Voces unison por oscilador (1..5) con desafinación repartida. */
  unison?: number;
  /** Vibrato: velocidad Hz y profundidad en cents. */
  vibratoRate?: number;
  vibratoDepth?: number;
  /** Nivel del sub-oscilador senoidal una octava abajo (0..1). */
  sub?: number;
  /** Nombre del preset del banco aplicado (informativo). */
  preset?: string;
}

export interface Note {
  id: string;
  pitch: number; // MIDI
  start: number; // beats desde el inicio del contenido
  length: number; // beats
  velocity: number; // 0..1
}

/** Clip de notas (sintetizador) o de patrón (batería). Todo en beats: sigue al BPM. */
export interface NoteClip {
  id: string;
  trackId: string;
  name: string;
  startBeat: number;
  length: number;
  offset: number;
  notes?: Note[];
  patternId?: string; // el patrón se repite cada compás
}

/** Cada efecto es un bloque de parámetros numéricos + interruptor. */
export interface Effects {
  /** Corrección de tono hacia la tonalidad del proyecto. retune/amount/mix: 0..1. */
  autotune: { on: boolean; retune: number; amount: number; mix: number };
  filter: { on: boolean; type: number; freq: number; q: number }; // type: 0 = paso bajo, 1 = paso alto
  distortion: { on: boolean; amount: number };
  eq: { on: boolean; low: number; mid: number; high: number }; // dB
  compressor: { on: boolean; threshold: number; ratio: number; attack: number; release: number };
  delay: { on: boolean; time: number; feedback: number; mix: number };
  reverb: { on: boolean; decay: number; mix: number };
}
export type EffectName = keyof Effects;

export interface Track {
  id: string;
  name: string;
  color: string;
  volume: number; // ganancia lineal 0..1.5
  pan: number; // -1..1
  mute: boolean;
  solo: boolean;
  locked: boolean;
  fx: Effects;
  kind?: TrackKind; // sin valor = audio (proyectos v0.1)
  kit?: Kit;
  synth?: SynthSettings;
}

/**
 * La posición se guarda en beats (el clip conserva su compás al cambiar el BPM);
 * offset y duración en segundos (el audio no se estira).
 */
export interface Clip {
  id: string;
  trackId: string;
  assetId: string;
  name: string;
  startBeat: number;
  offset: number;
  duration: number;
  gain: number;
  /** Fundidos de entrada/salida en segundos (0 = sin fundido). */
  fadeIn?: number;
  fadeOut?: number;
}

export interface Project {
  id: string;
  schema: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  bpm: number;
  key: string;
  masterVolume: number;
  loop: { on: boolean; startBeat: number; endBeat: number };
  tracks: Track[];
  clips: Clip[];
  noteClips: NoteClip[];
  patterns: Pattern[];
}

export interface Asset {
  id: string;
  name: string;
  data: ArrayBuffer;
  mime: string;
  duration: number;
  peaks: Float32Array; // pico absoluto por ventana
  createdAt: number;
}

export const PEAKS_PER_SECOND = 100;
export const COLORS = ["#FF2EE6", "#FF7DF0", "#DB2777", "#A78BFA", "#0EA5E9", "#10B981", "#F59E0B"];
export const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].flatMap((n) => [`${n} mayor`, `${n} menor`]);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export const defaultEffects = (): Effects => ({
  autotune: { on: false, retune: 0.8, amount: 1, mix: 1 },
  filter: { on: false, type: 0, freq: 2000, q: 1 },
  distortion: { on: false, amount: 0.3 },
  eq: { on: false, low: 0, mid: 0, high: 0 },
  compressor: { on: false, threshold: -18, ratio: 4, attack: 0.01, release: 0.2 },
  delay: { on: false, time: 0.3, feedback: 0.35, mix: 0.3 },
  reverb: { on: false, decay: 2, mix: 0.25 },
});

export const newTrack = (index: number): Track => ({
  id: uid(),
  name: `Pista ${index + 1}`,
  color: COLORS[index % COLORS.length],
  volume: 0.8,
  pan: 0,
  mute: false,
  solo: false,
  locked: false,
  fx: defaultEffects(),
});

export const newProject = (name = "Proyecto sin título"): Project => ({
  id: uid(),
  schema: SCHEMA_VERSION,
  name,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  bpm: 120,
  key: "C menor",
  masterVolume: 0.9,
  loop: { on: false, startBeat: 0, endBeat: 16 },
  tracks: [newTrack(0)],
  clips: [],
  noteClips: [],
  patterns: [],
});

export const emptySteps = () => Object.fromEntries(DRUM_SOUNDS.map((s) => [s.id, Array(STEPS).fill(false)])) as Pattern["steps"];
export const newPattern = (index: number): Pattern => ({ id: uid(), name: `Patrón ${index + 1}`, steps: emptySteps() });
export const defaultKit = () => Object.fromEntries(DRUM_SOUNDS.map((s) => [s.id, { volume: 0.8, mute: false }])) as Kit;
export const defaultSynth = (): SynthSettings => ({
  wave1: "sawtooth",
  wave2: "square",
  mix: 0.35,
  detune: 8,
  octave2: 0,
  attack: 0.01,
  decay: 0.2,
  sustain: 0.6,
  release: 0.25,
  cutoff: 3500,
  resonance: 1,
  volume: 0.5,
  unison: 1,
  vibratoRate: 5,
  vibratoDepth: 0,
  sub: 0,
});

/** Actualiza proyectos guardados con versiones anteriores sin perder nada. */
export const migrate = (p: Project): Project => ({
  ...p,
  schema: SCHEMA_VERSION,
  noteClips: p.noteClips ?? [],
  patterns: p.patterns ?? [],
  // v0.4: autotune en la cadena FX y fades en clips; los proyectos viejos
  // no los traen y se rellenan con los valores por defecto.
  tracks: (p.tracks ?? []).map((t) => ({ ...t, fx: { ...defaultEffects(), ...t.fx }, synth: t.synth ? { ...defaultSynth(), ...t.synth } : t.synth })),
  clips: (p.clips ?? []).map((c) => ({ fadeIn: 0, fadeOut: 0, ...c })),
});

/** Todos los assets que usa un proyecto: clips de audio y samples del sampler. */
export const projectAssetIds = (p: Project): string[] => [
  ...p.clips.map((c) => c.assetId),
  ...p.tracks.flatMap((t) => Object.values(t.kit ?? {}).flatMap((pad) => (pad.sampleAssetId ? [pad.sampleAssetId] : []))),
];
