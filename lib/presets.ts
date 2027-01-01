// Presets y plantillas de trap / reguetón.
// Patrones genéricos del género (dembow, half-time) con arreglos originales:
// sin samples ni melodías de terceros; todo se sintetiza con los instrumentos
// que ya trae EAZY LAB. Los pasos se escriben del 1 al 16, como en la rejilla.
import {
  defaultEffects,
  defaultKit,
  defaultSynth,
  DrumSound,
  emptySteps,
  newProject,
  Note,
  Pattern,
  Project,
  SynthSettings,
  Track,
  uid,
} from "./types";
import { eazyVoicePreset } from "./effects/eazyVoice";

export interface DrumPreset {
  id: string;
  name: string;
  genre: "reguetón" | "trap" | "trap latino";
  bpm: number;
  description: string;
  /** Pasos activos por sonido, numerados del 1 al 16. */
  steps: Partial<Record<DrumSound, number[]>>;
}

const EIGHTHS = [1, 3, 5, 7, 9, 11, 13, 15]; // corcheas
const SIXTEENTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
const DEMBOW_SNARE = [4, 7, 12, 15]; // el golpe sincopado que define el dembow
const FOUR_FLOOR_KICK = [1, 5, 9, 13];

export const DRUM_PRESETS: DrumPreset[] = [
  {
    id: "dembow-clasico",
    name: "Dembow clásico",
    genre: "reguetón",
    bpm: 95,
    description: "Kick en los cuatro tiempos, snare sincopado (4, 7, 12, 15) y hats en corcheas.",
    steps: { kick: FOUR_FLOOR_KICK, snare: DEMBOW_SNARE, hat: EIGHTHS },
  },
  {
    id: "dembow-perreo",
    name: "Dembow perreo",
    genre: "reguetón",
    bpm: 92,
    description: "Dembow con clap en vez de snare, hats en semicorcheas, rim y open hat de adorno.",
    steps: {
      kick: FOUR_FLOOR_KICK,
      clap: DEMBOW_SNARE,
      hat: SIXTEENTHS,
      rim: [11],
      openhat: [16],
    },
  },
  {
    id: "trap",
    name: "Trap",
    genre: "trap",
    bpm: 140,
    description: "Half-time: snare y clap solo en el paso 9, kick sincopado y redoble de hats al final.",
    steps: {
      kick: [1, 8, 11],
      snare: [9],
      clap: [9],
      hat: [...EIGHTHS, 14, 16], // corcheas + redoble de semicorcheas en el último tiempo
      openhat: [5],
    },
  },
  {
    id: "trap-latino",
    name: "Trap latino",
    genre: "trap latino",
    bpm: 98,
    description: "Base dembow con hats tipo trap: corcheas, redoble final y open hat de adorno.",
    steps: {
      kick: FOUR_FLOOR_KICK,
      snare: DEMBOW_SNARE,
      clap: [7, 15],
      hat: [...EIGHTHS, 14, 16],
      openhat: [10],
    },
  },
];

export const presetById = (id: string) => DRUM_PRESETS.find((p) => p.id === id);

/** Convierte un preset en un patrón nuevo (id propio) listo para el proyecto. */
export function patternFromPreset(preset: DrumPreset): Pattern {
  const steps = emptySteps();
  for (const [sound, list] of Object.entries(preset.steps) as [DrumSound, number[]][]) {
    for (const step of list) if (step >= 1 && step <= 16) steps[sound][step - 1] = true;
  }
  // Swing y rolls de fábrica: el dembow respira y el hat de trap redobla.
  const swing = preset.genre === "trap" ? 0.08 : 0.14;
  const rolls: Pattern["rolls"] = {};
  const hatRolls = Array(16).fill(1) as number[];
  if (preset.id === "trap") hatRolls[15] = 4;
  if (preset.id === "trap-latino") hatRolls[15] = 3; // tresillo de cierre
  if (hatRolls.some((r) => r > 1)) rolls.hat = hatRolls;
  return { id: uid(), name: preset.name, steps, bars: 1, swing, rolls };
}

// ---------- Plantillas de proyecto ----------

export interface ProjectTemplate {
  id: string;
  name: string;
  projectName: string;
  bpm: number;
  key: string;
  presetId: string;
  description: string;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: "regueton",
    name: "Reguetón",
    projectName: "Beat de reguetón",
    bpm: 95,
    key: "F menor",
    presetId: "dembow-clasico",
    description: "Dembow clásico a 95 BPM con 808, melodía menor y pista de voz.",
  },
  {
    id: "trap",
    name: "Trap",
    projectName: "Beat de trap",
    bpm: 140,
    key: "C# menor",
    presetId: "trap",
    description: "Trap half-time a 140 BPM con 808 largo, melodía oscura y pista de voz.",
  },
  {
    id: "trap-latino",
    name: "Trap latino",
    projectName: "Beat trap latino",
    bpm: 98,
    key: "D menor",
    presetId: "trap-latino",
    description: "Híbrido dembow + hats de trap a 98 BPM, con 808, melodía y voz.",
  },
];

const BARS = 4;
const BEATS = BARS * 4; // 16 beats de loop

/** 808: senoidal grave, decay largo y filtro bajo, como un sub que sigue al kick. */
const synth808 = (): SynthSettings => ({
  ...defaultSynth(),
  wave1: "sine",
  wave2: "sine",
  mix: 0,
  detune: 0,
  attack: 0.005,
  decay: 1.2,
  sustain: 0.35,
  release: 0.4,
  cutoff: 900,
  resonance: 1,
  volume: 0.82,
  drive: 0.45, // armónicos: el 808 se oye en la bocina del celular
  glide: 0.06,
  mono: true,
});

/** Piano eléctrico romántico: ataque rápido y cola larga, como keys de reguetón. */
const synthPiano = (): SynthSettings => ({
  ...defaultSynth(),
  wave1: "sine",
  wave2: "triangle",
  mix: 0.65,
  octave2: 1,
  detune: 3,
  attack: 0.004,
  decay: 1.6,
  sustain: 0.18,
  release: 1.1,
  cutoff: 5200,
  volume: 0.55,
});

/** Melodía suave con un poco de delay y reverb de la pista. */
const synthMelody = (): SynthSettings => ({
  ...defaultSynth(),
  wave1: "triangle",
  wave2: "sine",
  mix: 0.3,
  detune: 5,
  attack: 0.01,
  decay: 0.3,
  sustain: 0.5,
  release: 0.35,
  cutoff: 2600,
  volume: 0.45,
});

const note = (pitch: number, start: number, length: number, velocity = 0.85): Note => ({
  id: uid(),
  pitch,
  start,
  length,
  velocity,
});

/**
 * Notas del 808: una por cada golpe de kick del patrón, repetidas en los 4
 * compases sobre la raíz de la tonalidad (con una quinta de adorno al final).
 */
function bassNotes(preset: DrumPreset, root: number): Note[] {
  const kicks = preset.steps.kick ?? [1];
  const notes: Note[] = [];
  for (let bar = 0; bar < BARS; bar++) {
    kicks.forEach((step, i) => {
      const start = bar * 4 + (step - 1) / 4;
      const next = i + 1 < kicks.length ? bar * 4 + (kicks[i + 1] - 1) / 4 : (bar + 1) * 4;
      const pitch = bar === BARS - 1 && i === kicks.length - 1 ? root + 7 : root;
      notes.push(note(pitch, start, Math.min(next - start, 1.75) * 0.92, 0.95));
    });
  }
  return notes;
}

/** Melodías menores sencillas y originales, una frase por plantilla (4 compases). */
const MELODIES: Record<string, [pitch: number, start: number, length: number][]> = {
  // Piano romántico de reguetón (original): arpegios Fm - Db - Ab - Eb
  // con línea cantable encima, síncopa típica del género. F menor.
  regueton: [
    // Compás 1 · Fm (F Ab C)
    [53, 0, 1.5], [56, 0.5, 1], [60, 1, 1], [65, 1.5, 0.75], [68, 2.5, 0.5], [65, 3, 0.75], [60, 3.5, 0.5],
    // Compás 2 · Db (Db F Ab)
    [49, 4, 1.5], [53, 4.5, 1], [56, 5, 1], [61, 5.5, 0.75], [65, 6.5, 0.5], [61, 7, 0.75], [56, 7.5, 0.5],
    // Compás 3 · Ab (Ab C Eb)
    [56, 8, 1.5], [60, 8.5, 1], [63, 9, 1], [68, 9.5, 0.75], [72, 10.5, 0.5], [68, 11, 0.75], [63, 11.5, 0.5],
    // Compás 4 · Eb (Eb G Bb) y regreso a Fm
    [51, 12, 1.5], [55, 12.5, 1], [58, 13, 1], [63, 13.5, 0.75], [65, 14.5, 0.5], [68, 15, 0.75],
  ],
  // C# menor, oscura y espaciada: C#5 E5 G#4 B4
  trap: [
    [73, 0, 1.5], [76, 2, 1], [68, 3.5, 0.5],
    [71, 4, 1.5], [73, 6, 1], [76, 7, 0.75],
    [73, 8, 1.5], [68, 10, 1], [66, 11, 0.75],
    [64, 12, 1.5], [66, 14, 1], [73, 15, 0.75],
  ],
  // D menor: D5 F5 A4 C5
  "trap-latino": [
    [74, 0, 0.75], [77, 1, 0.5], [74, 1.5, 0.5], [69, 2.5, 0.5], [72, 3, 0.75],
    [74, 4, 0.75], [77, 5, 0.5], [81, 5.5, 0.5], [77, 6.5, 0.5], [74, 7, 0.75],
    [72, 8, 0.75], [74, 9, 0.5], [77, 9.5, 0.5], [74, 10.5, 0.5], [69, 11, 0.75],
    [70, 12, 0.75], [72, 13, 0.5], [74, 13.5, 1.5], [77, 15, 0.75],
  ],
};

/** Raíz del 808 (MIDI) según la tonalidad de cada plantilla. */
const ROOTS: Record<string, number> = { regueton: 41, trap: 37, "trap-latino": 38 }; // F2, C#2, D2

const track = (patch: Partial<Track> & Pick<Track, "name" | "color">): Track => ({
  id: uid(),
  volume: 0.8,
  pan: 0,
  mute: false,
  solo: false,
  locked: false,
  fx: defaultEffects(),
  ...patch,
});

/** Proyecto completo y listo para producir: batería, 808, melodía y voz en loop. */
export function createTemplateProject(templateId: string): Project {
  const template = PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? PROJECT_TEMPLATES[0];
  const preset = presetById(template.presetId)!;
  const pattern = patternFromPreset(preset);

  const drums = track({ name: "Batería", color: "#FF2EE6", kind: "drum", kit: defaultKit(), volume: 0.78 });
  const bass = track({ name: "808 / Bajo", color: "#B800A8", kind: "synth", synth: synth808(), volume: 0.8 });
  const melodyFx = defaultEffects();
  melodyFx.delay = { on: true, time: 0.375, division: 0.75, feedback: 0.3, mix: 0.22 }; // 1/8 con puntillo, sigue el BPM
  melodyFx.reverb = { on: true, decay: 2, mix: 0.18 };
  const isPiano = template.id === "regueton";
  const melody = track({ name: isPiano ? "Piano" : "Melodía", color: "#A78BFA", kind: "synth", synth: isPiano ? synthPiano() : synthMelody(), fx: melodyFx, volume: 0.62 });
  const voice = track({ name: "Voz", color: "#FF7DF0", kind: "audio", volume: 0.9, eazyVoice: eazyVoicePreset("melodico") });

  return {
    ...newProject(template.projectName),
    bpm: template.bpm,
    key: template.key,
    masterVolume: 0.82,
    masterLimiter: true,
    sidechain: true,
    loop: { on: true, startBeat: 0, endBeat: BEATS },
    tracks: [drums, bass, melody, voice],
    patterns: [pattern],
    noteClips: [
      { id: uid(), trackId: drums.id, name: pattern.name, startBeat: 0, length: BEATS, offset: 0, patternId: pattern.id },
      {
        id: uid(),
        trackId: bass.id,
        name: "808",
        startBeat: 0,
        length: BEATS,
        offset: 0,
        notes: bassNotes(preset, ROOTS[template.id] ?? 38),
      },
      {
        id: uid(),
        trackId: melody.id,
        name: isPiano ? "Piano" : "Melodía",
        startBeat: 0,
        length: BEATS,
        offset: 0,
        notes: (MELODIES[template.id] ?? MELODIES.regueton).map(([pitch, start, length]) => note(pitch, start, length)),
      },
    ],
  };
}
