// EAZY VOICE ♥ — plugin vocal insertable dentro de EAZY LAB (v0.8.0).
// La misma cadena y presets del plugin VST3 de Eazy Money Records, sobre el
// motor de efectos de la casa: puerta → pasa-altos → afinación → EQ →
// de-esser → compresor → saturación → delay a tempo → reverb → mezcla/salida.
// Funciona igual en reproducción, monitoreo y exportación (WAV/MP3) porque
// el Mixer es compartido. Encendido reemplaza la cadena FX de la pista.
import {
  defaultEazyVoiceParams,
  EazyVoiceParams,
  EazyVoiceScale,
  EazyVoiceState,
  Effects,
  MiVozTuning,
  Track,
} from "../types";
import { createEffect, delaySeconds, distortionCurve, FxNode } from "./index";
import { parseKey } from "./autotune";

/** Rangos de cada perilla (los mismos del VST3). */
export const EAZY_VOICE_RANGES: Record<Exclude<keyof EazyVoiceParams, "scale">, [min: number, max: number]> = {
  gate: [-60, 0],
  hpf: [20, 400],
  tune: [0, 1],
  low: [-12, 12],
  presence: [-12, 12],
  air: [-12, 12],
  deess: [0, 1],
  compThreshold: [-48, 0],
  compRatio: [1, 20],
  compMakeup: [0, 24],
  drive: [0, 1],
  delayDivision: [0.25, 1],
  delayMix: [0, 1],
  delayFeedback: [0, 0.85],
  verbMix: [0, 1],
  verbSize: [0, 1],
  mix: [0, 1],
  output: [-24, 12],
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const SCALES: EazyVoiceScale[] = ["project", "major", "minor", "chromatic"];
export const DELAY_DIVISION_VALUES = [1, 0.75, 0.5, 0.25];

/** Recorta cualquier parámetro a su rango seguro (nada de NaN en el grafo). */
export function clampEazyVoiceParams(raw: Partial<EazyVoiceParams> | null | undefined): EazyVoiceParams {
  const defaults = defaultEazyVoiceParams();
  const out = { ...defaults };
  for (const key of Object.keys(EAZY_VOICE_RANGES) as (keyof typeof EAZY_VOICE_RANGES)[]) {
    const v = raw?.[key];
    const [min, max] = EAZY_VOICE_RANGES[key];
    out[key] = typeof v === "number" && Number.isFinite(v) ? clamp(v, min, max) : defaults[key];
  }
  out.delayDivision = DELAY_DIVISION_VALUES.includes(out.delayDivision) ? out.delayDivision : 0.75;
  out.scale = raw && SCALES.includes(raw.scale as EazyVoiceScale) ? (raw.scale as EazyVoiceScale) : "project";
  return out;
}

/** Sanea el estado que viene de un respaldo/comunidad; null = no hay plugin. */
export function sanitizeEazyVoice(raw: unknown): EazyVoiceState | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  return {
    enabled: r.enabled === true,
    bypass: r.bypass === true,
    preset: typeof r.preset === "string" && r.preset.trim() ? r.preset.slice(0, 40) : "Personalizado",
    params: clampEazyVoiceParams(
      r.params && typeof r.params === "object" ? (r.params as Partial<EazyVoiceParams>) : undefined,
    ),
  };
}

export type EazyVoicePresetId = "melodico" | "agresivo" | "adlib" | "mivoz";
export const EAZY_VOICE_PRESETS: { id: EazyVoicePresetId; name: string; text: string }[] = [
  { id: "melodico", name: "Melódico", text: "Afinación fuerte, delay y reverb de reguetón" },
  { id: "agresivo", name: "Agresivo", text: "Presencia, compresión fuerte y saturación" },
  { id: "adlib", name: "Ad-lib", text: "Eco y espacio para dobles y respuestas" },
  { id: "mivoz", name: "Mi Voz", text: "Tu cadena personal, ajustada a tu voz" },
];

// Valores de fábrica: los mismos del VST3 (Source/PluginProcessor.cpp).
const PRESET_PARAMS: Record<Exclude<EazyVoicePresetId, "mivoz">, Partial<EazyVoiceParams>> = {
  melodico: {
    gate: -45, hpf: 80, tune: 0.7, low: -2, presence: 2, air: 3, deess: 0.35,
    compThreshold: -18, compRatio: 3, compMakeup: 3, drive: 0.12,
    delayDivision: 0.75, delayMix: 0.14, delayFeedback: 0.32,
    verbMix: 0.18, verbSize: 0.55, mix: 1, output: 0,
  },
  agresivo: {
    gate: -40, hpf: 100, tune: 0.45, low: -3, presence: 4, air: 2, deess: 0.45,
    compThreshold: -22, compRatio: 6, compMakeup: 5, drive: 0.4,
    delayDivision: 0.5, delayMix: 0.08, delayFeedback: 0.22,
    verbMix: 0.08, verbSize: 0.35, mix: 1, output: 0,
  },
  adlib: {
    gate: -45, hpf: 120, tune: 0.6, low: -4, presence: 1, air: 4, deess: 0.3,
    compThreshold: -16, compRatio: 2.5, compMakeup: 2, drive: 0.08,
    delayDivision: 0.75, delayMix: 0.28, delayFeedback: 0.45,
    verbMix: 0.3, verbSize: 0.7, mix: 1, output: -2,
  },
};

const MI_VOZ_BASE: Partial<EazyVoiceParams> = {
  gate: -48, hpf: 70, tune: 0.25, low: 0, presence: 1.5, air: 1.5, deess: 0.25,
  compThreshold: -15, compRatio: 2, compMakeup: 2, drive: 0.05,
  delayDivision: 0.75, delayMix: 0.06, delayFeedback: 0.2,
  verbMix: 0.1, verbSize: 0.45, mix: 1, output: 0,
};

/**
 * «Mi Voz»: parte del preset suave del VST3 y, si existe el ajuste guardado
 * de «Analizar mi voz» en el dispositivo, lo aplica encima (corte de graves,
 * EQ, compresión, puerta y de-esser medidos de tu grabación).
 */
export function miVozParams(tuning?: MiVozTuning | null): EazyVoiceParams {
  const params = clampEazyVoiceParams({ ...defaultEazyVoiceParams(), ...MI_VOZ_BASE });
  if (!tuning) return params;
  return clampEazyVoiceParams({
    ...params,
    gate: tuning.gateThreshold,
    hpf: tuning.filterFreq,
    low: tuning.eqLow,
    presence: tuning.eqMid,
    air: tuning.eqHigh,
    deess: tuning.deesser,
    compThreshold: tuning.compThreshold,
    compRatio: tuning.compRatio,
  });
}

/** Estado listo para insertar con un preset de fábrica (encendido, sin bypass). */
export function eazyVoicePreset(id: EazyVoicePresetId, tuning?: MiVozTuning | null): EazyVoiceState {
  const meta = EAZY_VOICE_PRESETS.find((p) => p.id === id)!;
  const params =
    id === "mivoz"
      ? miVozParams(tuning)
      : clampEazyVoiceParams({ ...defaultEazyVoiceParams(), ...PRESET_PARAMS[id], scale: "project" });
  return { enabled: true, bypass: false, preset: meta.name, params };
}

/**
 * Al insertar el plugin por primera vez en una pista que ya tenía FX
 * vocales, las perillas nacen de esos FX para no cambiar el sonido de golpe.
 * Sin FX encendidos, arranca en Melódico.
 */
export function deriveEazyVoice(fx: Effects): EazyVoiceState {
  const anyOn = Object.values(fx).some((e) => e.on);
  if (!anyOn) return eazyVoicePreset("melodico");
  const params = clampEazyVoiceParams({
    gate: fx.gate.on ? fx.gate.threshold : -60,
    hpf: fx.filter.on && fx.filter.type === 1 ? fx.filter.freq : 60,
    tune: fx.autotune.on ? fx.autotune.amount : 0,
    scale: "project",
    low: fx.eq.on ? fx.eq.low : 0,
    presence: fx.eq.on ? fx.eq.mid : 0,
    air: fx.eq.on ? fx.eq.high : 0,
    deess: fx.deesser.on ? fx.deesser.amount : 0,
    compThreshold: fx.compressor.on ? fx.compressor.threshold : -18,
    compRatio: fx.compressor.on ? fx.compressor.ratio : 1,
    compMakeup: fx.compressor.on ? 3 : 0,
    drive: fx.distortion.on ? fx.distortion.amount : 0,
    delayDivision: fx.delay.division ?? 0.75,
    delayMix: fx.delay.on ? fx.delay.mix : 0,
    delayFeedback: fx.delay.feedback,
    verbMix: fx.reverb.on ? fx.reverb.mix : 0,
    verbSize: fx.reverb.on ? (fx.reverb.decay - 0.5) / 4.5 : 0.5,
    mix: 1,
    output: 0,
  });
  return { enabled: true, bypass: false, preset: "Personalizado", params };
}

/** ¿El plugin está procesando? (insertado, encendido y sin bypass) */
export const isEazyVoiceActive = (track: Pick<Track, "eazyVoice">): boolean =>
  track.eazyVoice?.enabled === true && track.eazyVoice.bypass !== true;

/** Cola de reverb en segundos según el tamaño 0..1. */
export const verbDecay = (size: number) => 0.5 + clamp(size, 0, 1) * 4.5;

/** Segundos extra de render para que delay/reverb del plugin no se corten. */
export function eazyVoiceTail(state: EazyVoiceState, bpm = 120): number {
  const p = state.params;
  const delay =
    p.delayMix > 0
      ? Math.min(
          12,
          delaySeconds({ on: true, time: 0.375, division: p.delayDivision, feedback: p.delayFeedback, mix: p.delayMix }, bpm) *
            (1 + Math.log(0.001) / Math.log(Math.max(0.01, p.delayFeedback))),
        )
      : 0;
  return (p.verbMix > 0 ? verbDecay(p.verbSize) : 0) + delay;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** Tonalidad efectiva de la afinación según la escala elegida en el plugin. */
export function tuneKey(projectKey: string, scale: EazyVoiceScale): { key: string; chromatic: number } {
  if (scale === "project") return { key: projectKey, chromatic: 0 };
  if (scale === "chromatic") return { key: projectKey, chromatic: 1 };
  const { root } = parseKey(projectKey);
  return { key: `${NOTE_NAMES[root]} ${scale === "major" ? "mayor" : "menor"}`, chromatic: 0 };
}

const setParam = (p: AudioParam, v: number, ctx: BaseAudioContext) => {
  if (ctx instanceof AudioContext) p.setTargetAtTime(v, ctx.currentTime, 0.015);
  else p.value = v;
};

/**
 * Nodo del plugin completo. `update` recibe los parámetros planos más
 * `__key` (tonalidad del proyecto) y `__bpm`, igual que el resto de FX.
 */
export function createEazyVoice(ctx: BaseAudioContext, initial: EazyVoiceState, key = "C menor", bpm = 120): FxNode {
  let currentKey = key;
  let currentBpm = bpm;

  const input = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const output = ctx.createGain();
  input.connect(dry);
  dry.connect(output);
  wet.connect(output);

  // Cadena húmeda en el orden del VST3, reutilizando los bloques de la casa.
  const gate = createEffect(ctx, "gate", { on: true, threshold: initial.params.gate }, key, bpm);
  const hpf = ctx.createBiquadFilter();
  hpf.type = "highpass";
  hpf.Q.value = 0.7;
  const tune = createEffect(ctx, "autotune", { on: true, retune: 0.85, amount: initial.params.tune, mix: 1 }, key, bpm);
  const [lowShelf, presencePeak, airShelf] = [0, 1, 2].map(() => ctx.createBiquadFilter());
  lowShelf.type = "lowshelf";
  lowShelf.frequency.value = 200;
  presencePeak.type = "peaking";
  presencePeak.frequency.value = 3200;
  presencePeak.Q.value = 0.9;
  airShelf.type = "highshelf";
  airShelf.frequency.value = 10000;
  const deess = createEffect(ctx, "deesser", { on: true, amount: initial.params.deess }, key, bpm);
  const comp = ctx.createDynamicsCompressor();
  comp.attack.value = 0.008;
  comp.release.value = 0.16;
  comp.knee.value = 18;
  const makeup = ctx.createGain();
  const shaper = ctx.createWaveShaper();
  shaper.oversample = "2x";
  const delay = createEffect(
    ctx, "delay",
    { on: true, time: 0.375, division: initial.params.delayDivision, feedback: initial.params.delayFeedback, mix: initial.params.delayMix },
    key, bpm,
  );
  const reverb = createEffect(
    ctx, "reverb",
    { on: true, decay: verbDecay(initial.params.verbSize), mix: initial.params.verbMix },
    key, bpm,
  );

  const blocks: AudioNode[] = [
    gate.input, gate.output, hpf, tune.input, tune.output,
    lowShelf, presencePeak, airShelf, deess.input, deess.output,
    comp, makeup, shaper, delay.input, delay.output, reverb.input, reverb.output,
  ];
  input.connect(gate.input);
  gate.output.connect(hpf);
  hpf.connect(tune.input);
  tune.output.connect(lowShelf);
  lowShelf.connect(presencePeak);
  presencePeak.connect(airShelf);
  airShelf.connect(deess.input);
  deess.output.connect(comp);
  comp.connect(makeup);
  makeup.connect(shaper);
  shaper.connect(delay.input);
  delay.output.connect(reverb.input);
  reverb.output.connect(wet);

  let lastDrive = -1;
  const update = (raw: Record<string, unknown>) => {
    if (typeof raw.__key === "string") currentKey = raw.__key;
    if (typeof raw.__bpm === "number") currentBpm = raw.__bpm;
    const p = clampEazyVoiceParams(raw as Partial<EazyVoiceParams>);
    gate.update({ threshold: p.gate });
    setParam(hpf.frequency, p.hpf, ctx);
    const { key: effectiveKey, chromatic } = tuneKey(currentKey, p.scale);
    tune.update({
      retune: 0.85,
      amount: p.tune,
      // Sin cantidad, la afinación no colorea: pasa la señal seca del bloque.
      mix: p.tune < 0.01 ? 0 : 1,
      chromatic,
      __key: effectiveKey,
    });
    setParam(lowShelf.gain, p.low, ctx);
    setParam(presencePeak.gain, p.presence, ctx);
    setParam(airShelf.gain, p.air, ctx);
    deess.update({ amount: p.deess });
    setParam(comp.threshold, p.compThreshold, ctx);
    setParam(comp.ratio, p.compRatio, ctx);
    setParam(makeup.gain, Math.pow(10, p.compMakeup / 20), ctx);
    if (p.drive !== lastDrive) {
      lastDrive = p.drive;
      shaper.curve = p.drive < 0.005 ? null : distortionCurve(p.drive);
    }
    delay.update({ division: p.delayDivision, feedback: p.delayFeedback, mix: p.delayMix, __bpm: currentBpm });
    reverb.update({ decay: verbDecay(p.verbSize), mix: p.verbMix });
    setParam(wet.gain, p.mix, ctx);
    setParam(dry.gain, 1 - p.mix, ctx);
    setParam(output.gain, Math.pow(10, p.output / 20), ctx);
  };
  update({ ...initial.params, __key: key, __bpm: bpm });

  return {
    input,
    output,
    update,
    dispose: () => {
      [input, dry, wet, output, ...blocks].forEach((n) => n.disconnect());
      gate.dispose();
      tune.dispose();
      deess.dispose();
      delay.dispose();
      reverb.dispose();
    },
  };
}
