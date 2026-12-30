// Banco de presets propio de EAZY LAB, estilo rompler/wavetable:
// sonidos listos para producir (campanas, pads, plucks, keys, leads,
// bajos, cuerdas...) hechos solo con los osciladores del synth de la casa.
// Nombres genéricos propios; sin sonidos ni marcas de terceros.
import { defaultSynth, SynthSettings } from "../types";

export interface SynthPreset {
  id: string;
  name: string;
  category: string;
  settings: SynthSettings;
}

const preset = (id: string, name: string, category: string, patch: Partial<SynthSettings>): SynthPreset => ({
  id,
  name,
  category,
  settings: { ...defaultSynth(), ...patch, preset: name },
});

export const SYNTH_PRESETS: SynthPreset[] = [
  // Campanas
  preset("campana-trap", "Campana Trap", "Campanas", {
    wave1: "sine", wave2: "sine", mix: 0.55, detune: 0, octave2: 2,
    attack: 0.002, decay: 1.4, sustain: 0.05, release: 1.2, cutoff: 9000, resonance: 0.5, volume: 0.55,
  }),
  preset("campana-cristal", "Campana Cristal", "Campanas", {
    wave1: "triangle", wave2: "sine", mix: 0.7, octave2: 2,
    attack: 0.002, decay: 2, sustain: 0.02, release: 1.8, cutoff: 12000, volume: 0.5, vibratoDepth: 4, vibratoRate: 4.5,
  }),
  preset("caja-musical", "Caja Musical", "Campanas", {
    wave1: "sine", wave2: "triangle", mix: 0.4, octave2: 1,
    attack: 0.001, decay: 0.9, sustain: 0.03, release: 0.8, cutoff: 7000, volume: 0.6,
  }),
  // Pads
  preset("pad-oscuro", "Pad Oscuro", "Pads", {
    wave1: "sawtooth", wave2: "sawtooth", mix: 0.5, detune: 14, unison: 3,
    attack: 0.8, decay: 1.2, sustain: 0.7, release: 2.2, cutoff: 1100, resonance: 2, volume: 0.42,
  }),
  preset("pad-neon", "Pad Neón", "Pads", {
    wave1: "sawtooth", wave2: "square", mix: 0.45, detune: 10, unison: 5,
    attack: 0.45, decay: 1, sustain: 0.75, release: 1.8, cutoff: 2600, resonance: 1.5, volume: 0.4,
  }),
  preset("coro-aire", "Coro de Aire", "Pads", {
    wave1: "triangle", wave2: "sine", mix: 0.6, detune: 6, unison: 3,
    attack: 1, decay: 1.5, sustain: 0.8, release: 2.5, cutoff: 3200, volume: 0.48, vibratoDepth: 8, vibratoRate: 4,
  }),
  preset("cuerdas", "Cuerdas", "Pads", {
    wave1: "sawtooth", wave2: "sawtooth", mix: 0.5, detune: 8, unison: 3,
    attack: 0.35, decay: 0.8, sustain: 0.85, release: 1.4, cutoff: 3800, resonance: 1, volume: 0.45, vibratoDepth: 6, vibratoRate: 5.5,
  }),
  // Plucks y keys
  preset("pluck-neon", "Pluck Neón", "Plucks y keys", {
    wave1: "square", wave2: "sawtooth", mix: 0.35, detune: 5,
    attack: 0.002, decay: 0.28, sustain: 0.08, release: 0.35, cutoff: 4200, resonance: 4, volume: 0.55,
  }),
  preset("pluck-madera", "Pluck Madera", "Plucks y keys", {
    wave1: "triangle", wave2: "sine", mix: 0.45, octave2: 1,
    attack: 0.002, decay: 0.4, sustain: 0.05, release: 0.4, cutoff: 2600, volume: 0.6,
  }),
  preset("keys-suave", "Keys Suave", "Plucks y keys", {
    wave1: "triangle", wave2: "sine", mix: 0.5, detune: 4,
    attack: 0.01, decay: 0.9, sustain: 0.35, release: 0.9, cutoff: 3400, volume: 0.58,
  }),
  preset("piano-electrico", "Piano Eléctrico", "Plucks y keys", {
    wave1: "sine", wave2: "triangle", mix: 0.65, octave2: 1,
    attack: 0.004, decay: 1.6, sustain: 0.18, release: 1.1, cutoff: 5200, volume: 0.6, vibratoDepth: 5, vibratoRate: 4.2,
  }),
  preset("arpa", "Arpa", "Plucks y keys", {
    wave1: "triangle", wave2: "sine", mix: 0.55, octave2: 1,
    attack: 0.002, decay: 1.1, sustain: 0.04, release: 1, cutoff: 6500, volume: 0.55,
  }),
  // Leads
  preset("lead-sierra", "Lead Sierra", "Leads", {
    wave1: "sawtooth", wave2: "sawtooth", mix: 0.5, detune: 12, unison: 3,
    attack: 0.01, decay: 0.4, sustain: 0.8, release: 0.4, cutoff: 5200, resonance: 2, volume: 0.45, vibratoDepth: 10, vibratoRate: 5,
  }),
  preset("lead-cuadrado", "Lead Cuadrado", "Leads", {
    wave1: "square", wave2: "square", mix: 0.4, detune: 6,
    attack: 0.008, decay: 0.3, sustain: 0.75, release: 0.35, cutoff: 3600, resonance: 3, volume: 0.48,
  }),
  preset("flauta", "Flauta", "Leads", {
    wave1: "sine", wave2: "triangle", mix: 0.3,
    attack: 0.06, decay: 0.5, sustain: 0.85, release: 0.5, cutoff: 4200, volume: 0.55, vibratoDepth: 14, vibratoRate: 5.2,
  }),
  preset("brass-suave", "Brass Suave", "Leads", {
    wave1: "sawtooth", wave2: "square", mix: 0.4, detune: 7, unison: 2,
    attack: 0.12, decay: 0.6, sustain: 0.8, release: 0.6, cutoff: 2400, resonance: 2.5, volume: 0.5,
  }),
  preset("organo", "Órgano", "Leads", {
    wave1: "sine", wave2: "sine", mix: 0.5, octave2: 1,
    attack: 0.02, decay: 0.4, sustain: 0.95, release: 0.25, cutoff: 6000, volume: 0.55,
  }),
  // Bajos
  preset("bajo-808", "Bajo 808", "Bajos", {
    wave1: "sine", wave2: "sine", mix: 0.25, octave2: -1,
    attack: 0.003, decay: 1.1, sustain: 0.25, release: 0.7, cutoff: 900, volume: 0.85, sub: 0.5,
  }),
  preset("bajo-reese", "Bajo Reese", "Bajos", {
    wave1: "sawtooth", wave2: "sawtooth", mix: 0.5, detune: 18, unison: 2,
    attack: 0.01, decay: 0.8, sustain: 0.7, release: 0.5, cutoff: 750, resonance: 4, volume: 0.6, sub: 0.7,
  }),
  preset("bajo-pluck", "Bajo Pluck", "Bajos", {
    wave1: "square", wave2: "sine", mix: 0.5, octave2: -1,
    attack: 0.002, decay: 0.35, sustain: 0.1, release: 0.3, cutoff: 1400, resonance: 5, volume: 0.7, sub: 0.4,
  }),
  // Ambiente
  preset("drone", "Drone", "Ambiente", {
    wave1: "sawtooth", wave2: "triangle", mix: 0.5, detune: 16, unison: 5, octave2: -1,
    attack: 1.8, decay: 2, sustain: 0.9, release: 3, cutoff: 900, resonance: 6, volume: 0.4, sub: 0.6,
  }),
  preset("guitarra-nylon", "Guitarra Nylon", "Ambiente", {
    wave1: "triangle", wave2: "sine", mix: 0.4,
    attack: 0.003, decay: 0.7, sustain: 0.06, release: 0.6, cutoff: 2800, volume: 0.62,
  }),
];

export const synthPresetById = (id: string) => SYNTH_PRESETS.find((p) => p.id === id);
