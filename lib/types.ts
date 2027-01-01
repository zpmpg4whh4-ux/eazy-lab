export const SCHEMA_VERSION = 4;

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
  /** Pasos por sonido: 16 por compás (bars compases). */
  steps: Record<DrumSound, boolean[]>;
  /** Compases del patrón: 1, 2 o 4 (sin valor = 1, proyectos viejos). */
  bars?: 1 | 2 | 4;
  /** Swing 0..0.6: retrasa las semicorcheas impares esa fracción de paso. */
  swing?: number;
  /** Velocity 0..1 por paso y sonido (sin valor = 1). */
  velocity?: Partial<Record<DrumSound, number[]>>;
  /** Rolls por paso: 1 = golpe normal, 2/3/4 = subdivisiones (3 = tresillo). */
  rolls?: Partial<Record<DrumSound, number[]>>;
}

export const patternBars = (p: Pattern): 1 | 2 | 4 => (p.bars === 2 || p.bars === 4 ? p.bars : 1);
export const patternStepCount = (p: Pattern) => patternBars(p) * STEPS;
export const patternBeats = (p: Pattern) => patternBars(p) * PATTERN_BEATS;

/** Cambia los compases de un patrón conservando lo ya escrito (repite al crecer). */
export function resizePattern(p: Pattern, bars: 1 | 2 | 4): Pattern {
  const from = patternStepCount(p);
  const to = bars * STEPS;
  const fit = <T,>(arr: T[] | undefined, fill: T): T[] =>
    Array.from({ length: to }, (_, i) => arr?.[i % Math.max(1, from)] ?? fill);
  const steps = Object.fromEntries(DRUM_SOUNDS.map(({ id }) => [id, fit(p.steps[id], false)])) as Pattern["steps"];
  const velocity = p.velocity
    ? (Object.fromEntries(Object.entries(p.velocity).map(([k, v]) => [k, fit(v, 1)])) as Pattern["velocity"])
    : undefined;
  const rolls = p.rolls
    ? (Object.fromEntries(Object.entries(p.rolls).map(([k, v]) => [k, fit(v, 1)])) as Pattern["rolls"])
    : undefined;
  return { ...p, bars, steps, velocity, rolls };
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
  /** Saturación 0..1 (808 que se oye en bocina de celular). */
  drive?: number;
  /** Glide en segundos entre notas (808 que se desliza). */
  glide?: number;
  /** Monofónico: una nota corta a la anterior (808 sin lodo de graves). */
  mono?: boolean;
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
  /** Puerta de ruido: threshold en dB (-60..0). */
  gate: { on: boolean; threshold: number };
  /** De-esser: amount 0..1 reduce las eses (5-9 kHz) cuando pegan fuerte. */
  deesser: { on: boolean; amount: number };
  /** division en beats (1 = 1/4, 0.5 = 1/8, 0.75 = 1/8 con puntillo); time es legado. */
  delay: { on: boolean; time: number; division?: number; feedback: number; mix: number };
  reverb: { on: boolean; decay: number; mix: number };
}
export type EffectName = keyof Effects;

/**
 * Ajuste personal de «Mi Voz EAZY» (v0.7.2): lo calcula «Analizar mi voz»
 * en el navegador y se guarda en el dispositivo, fuera de los proyectos,
 * para que la cadena personal persista entre proyectos.
 */
export interface MiVozTuning {
  filterFreq: number; // corte de graves (Hz)
  eqLow: number; // dB
  eqMid: number; // dB
  eqHigh: number; // dB (brillo)
  compThreshold: number; // dB
  compRatio: number;
  gateThreshold: number; // dB
  deesser: number; // 0..1
  /** Nombre del archivo analizado (solo informativo). */
  source?: string;
  savedAt?: number;
}

/**
 * EAZY VOICE (v0.8.0): plugin vocal insertable dentro de EAZY LAB, la misma
 * cadena del plugin VST3 de Eazy Money Records. Se guarda por pista en el
 * proyecto. Encendido reemplaza la cadena FX de la pista (que queda guardada
 * y vuelve al apagarlo o ponerlo en bypass); sin valor = proyecto anterior.
 */
export type EazyVoiceScale = "project" | "major" | "minor" | "chromatic";

export interface EazyVoiceParams {
  gate: number; // puerta de ruido, umbral dB (-60..0; -60 ≈ abierta)
  hpf: number; // pasa-altos Hz (20..400)
  tune: number; // cantidad de afinación 0..1
  scale: EazyVoiceScale; // escala de la afinación (project = tonalidad del proyecto)
  low: number; // EQ graves dB (shelf 200 Hz)
  presence: number; // EQ presencia dB (3.2 kHz)
  air: number; // EQ brillo dB (shelf 10 kHz)
  deess: number; // de-esser 0..1
  compThreshold: number; // compresor, umbral dB
  compRatio: number; // compresor, ratio
  compMakeup: number; // compresor, ganancia de salida dB
  drive: number; // saturación tanh 0..1
  delayDivision: number; // delay a tempo en beats (1, 0.75, 0.5, 0.25)
  delayMix: number; // delay mezcla 0..1
  delayFeedback: number; // delay eco 0..0.85
  verbMix: number; // reverb mezcla 0..1
  verbSize: number; // reverb tamaño/cola 0..1
  mix: number; // mezcla dry/wet del plugin 0..1
  output: number; // salida dB (-24..12)
}

export interface EazyVoiceState {
  /** Plugin insertado y encendido en la pista. */
  enabled: boolean;
  /** Bypass: insertado pero sin procesar (suenan los FX de la pista). */
  bypass: boolean;
  /** Nombre del preset aplicado («Personalizado» al mover una perilla). */
  preset: string;
  params: EazyVoiceParams;
}

export const defaultEazyVoiceParams = (): EazyVoiceParams => ({
  gate: -45,
  hpf: 80,
  tune: 0.7,
  scale: "project",
  low: -2,
  presence: 2,
  air: 3,
  deess: 0.35,
  compThreshold: -18,
  compRatio: 3,
  compMakeup: 3,
  drive: 0.12,
  delayDivision: 0.75,
  delayMix: 0.14,
  delayFeedback: 0.32,
  verbMix: 0.18,
  verbSize: 0.55,
  mix: 1,
  output: 0,
});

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
  /** Plugin EAZY VOICE insertado en la pista (v0.8.0; sin valor = no insertado). */
  eazyVoice?: EazyVoiceState;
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
  /** Toma descartada de un grupo de tomas: no suena ni se exporta. */
  muted?: boolean;
  /** Grupo de tomas grabadas en el mismo punto (elegir la mejor). */
  takeGroup?: string;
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
  /** Limitador «Pegada EAZY» en el master (sin valor = activado). */
  masterLimiter?: boolean;
  /** Sidechain kick → 808 (sin valor = activado en plantillas nuevas). */
  sidechain?: boolean;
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
  gate: { on: false, threshold: -42 },
  deesser: { on: false, amount: 0.5 },
  delay: { on: false, time: 0.375, division: 0.75, feedback: 0.35, mix: 0.3 },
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
  masterVolume: 0.85,
  masterLimiter: true,
  sidechain: true,
  loop: { on: false, startBeat: 0, endBeat: 16 },
  tracks: [newTrack(0)],
  clips: [],
  noteClips: [],
  patterns: [],
});

export const emptySteps = () => Object.fromEntries(DRUM_SOUNDS.map((s) => [s.id, Array(STEPS).fill(false)])) as Pattern["steps"];
export const newPattern = (index: number): Pattern => ({ id: uid(), name: `Patrón ${index + 1}`, steps: emptySteps(), bars: 1, swing: 0 });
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
  masterLimiter: p.masterLimiter ?? true,
  sidechain: p.sidechain ?? false,
  noteClips: p.noteClips ?? [],
  patterns: (p.patterns ?? []).map((pattern) => {
    const bars = patternBars(pattern);
    const count = bars * STEPS;
    const fit = <T,>(arr: T[] | undefined, fill: T): T[] =>
      Array.from({ length: count }, (_, i) => arr?.[i] ?? fill);
    return {
      ...pattern,
      bars,
      swing: Math.max(0, Math.min(0.6, pattern.swing ?? 0)),
      steps: Object.fromEntries(DRUM_SOUNDS.map(({ id }) => [id, fit(pattern.steps?.[id], false)])) as Pattern["steps"],
    };
  }),
  // v0.4: autotune en la cadena FX y fades en clips; los proyectos viejos
  // no los traen y se rellenan con los valores por defecto.
  tracks: (p.tracks ?? []).map((t) => {
    const defaults = defaultEffects();
    const fx = { ...defaults, ...t.fx } as Effects;
    for (const name of Object.keys(defaults) as (keyof Effects)[]) {
      fx[name] = { ...defaults[name], ...(t.fx?.[name] ?? {}) } as never;
    }
    // v0.8: EAZY VOICE es opcional; si viene, se rellenan los parámetros que
    // falten. Los proyectos sin plugin quedan exactamente como estaban.
    const eazyVoice = t.eazyVoice
      ? {
          enabled: t.eazyVoice.enabled === true,
          bypass: t.eazyVoice.bypass === true,
          preset: typeof t.eazyVoice.preset === "string" ? t.eazyVoice.preset : "Personalizado",
          params: { ...defaultEazyVoiceParams(), ...(t.eazyVoice.params ?? {}) },
        }
      : undefined;
    return { ...t, fx, eazyVoice, synth: t.synth ? { ...defaultSynth(), ...t.synth } : t.synth };
  }),
  clips: (p.clips ?? []).map((c) => ({ fadeIn: 0, fadeOut: 0, ...c })),
});

/** Todos los assets que usa un proyecto: clips de audio y samples del sampler. */
export const projectAssetIds = (p: Project): string[] => [
  ...p.clips.map((c) => c.assetId),
  ...p.tracks.flatMap((t) => Object.values(t.kit ?? {}).flatMap((pad) => (pad.sampleAssetId ? [pad.sampleAssetId] : []))),
];
