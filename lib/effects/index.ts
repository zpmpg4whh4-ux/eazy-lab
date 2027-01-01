// Cadena de efectos. Para añadir uno: su tipo en Effects, una fábrica aquí y sus controles en EFFECT_UI.
// Funciona igual en AudioContext (tiempo real) y OfflineAudioContext (exportación).
import { EffectName, Effects, MiVozTuning } from "../types";
import { autotuneReady, parseKey } from "./autotune";

export interface FxNode {
  input: AudioNode;
  output: AudioNode;
  update(params: Record<string, unknown>): void;
  dispose(): void;
}

export const EFFECT_ORDER: EffectName[] = ["autotune", "filter", "gate", "eq", "compressor", "deesser", "distortion", "delay", "reverb"];

export const EFFECT_UI: Record<EffectName, { label: string; params: [key: string, label: string, min: number, max: number, step: number][] }> = {
  autotune: { label: "Autotune (tonalidad del proyecto)", params: [["retune", "Velocidad", 0, 1, 0.01], ["amount", "Corrección", 0, 1, 0.01], ["mix", "Mezcla", 0, 1, 0.01]] },
  filter: { label: "Filtro", params: [["type", "Bajo / Alto", 0, 1, 1], ["freq", "Frecuencia (Hz)", 40, 16000, 10], ["q", "Resonancia", 0.1, 12, 0.1]] },
  distortion: { label: "Distorsión", params: [["amount", "Cantidad", 0, 1, 0.01]] },
  eq: { label: "Ecualizador", params: [["low", "Graves (dB)", -18, 18, 0.5], ["mid", "Medios (dB)", -18, 18, 0.5], ["high", "Agudos (dB)", -18, 18, 0.5]] },
  compressor: { label: "Compresor", params: [["threshold", "Umbral (dB)", -60, 0, 1], ["ratio", "Ratio", 1, 20, 0.5], ["attack", "Ataque (s)", 0, 0.5, 0.005], ["release", "Release (s)", 0.02, 1, 0.01]] },
  gate: { label: "Puerta de ruido", params: [["threshold", "Umbral (dB)", -60, -10, 1]] },
  deesser: { label: "De-esser", params: [["amount", "Cantidad", 0, 1, 0.01]] },
  delay: { label: "Delay a tempo", params: [["feedback", "Feedback", 0, 0.85, 0.01], ["mix", "Mezcla", 0, 1, 0.01]] },
  reverb: { label: "Reverb", params: [["decay", "Cola (s)", 0.2, 6, 0.1], ["mix", "Mezcla", 0, 1, 0.01]] },
};

/** Muestra un valor FX con los decimales de su paso (el delay calculado por BPM no sale como 0.473684210…). */
export const formatFxValue = (value: number, step: number): string =>
  value.toFixed(String(step).split(".")[1]?.length ?? 0);

const set = (p: AudioParam, v: number, ctx: BaseAudioContext) => {
  // En render offline (aún no iniciado) se fija el valor; en vivo se suaviza para evitar clics.
  if (ctx instanceof AudioContext) p.setTargetAtTime(v, ctx.currentTime, 0.015);
  else p.value = v;
};

function chain(nodes: AudioNode[], update: FxNode["update"]): FxNode {
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
  return { input: nodes[0], output: nodes[nodes.length - 1], update, dispose: () => nodes.forEach((n) => n.disconnect()) };
}

export function distortionCurve(amount: number) {
  const k = 1 + amount * 40;
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

/** Respuesta al impulso con ruido determinista: la exportación suena igual cada vez. */
export function impulse(ctx: BaseAudioContext, decay: number) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * decay));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = ((seed / 2147483647) * 2 - 1) * Math.pow(1 - i / len, 3);
    }
  }
  return buf;
}

function wetDry(ctx: BaseAudioContext, build: (send: GainNode, wet: GainNode) => AudioNode[]) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const wet = ctx.createGain();
  input.connect(output); // señal seca
  const extra = build(input, wet);
  wet.connect(output);
  const dispose = () => [input, output, wet, ...extra].forEach((n) => n.disconnect());
  return { input, output, wet, dispose };
}

/** Divisiones musicales del delay, en beats. */
export const DELAY_DIVISIONS: [beats: number, label: string][] = [
  [1, "1/4"],
  [0.75, "1/8·"],
  [0.5, "1/8"],
  [0.25, "1/16"],
];

/** Segundos del delay según división y BPM (proyectos viejos: su time guardado). */
export function delaySeconds(delay: Effects["delay"], bpm: number): number {
  if (delay.division && delay.division > 0) return Math.min(2, (60 / Math.max(40, Math.min(300, bpm || 120))) * delay.division);
  return Math.max(0.02, Math.min(2, delay.time || 0.3));
}

// Puerta de ruido y de-esser en un AudioWorklet compartido. Sin worklet,
// ambos dejan pasar la señal seca (igual que el autotune).
const VOICE_PROCESSOR = `
class EazyVoiceFx extends AudioWorkletProcessor{
  static get parameterDescriptors(){return[
    {name:'mode',defaultValue:0,minValue:0,maxValue:1},
    {name:'threshold',defaultValue:-42,minValue:-60,maxValue:0},
    {name:'amount',defaultValue:0.5,minValue:0,maxValue:1},
  ];}
  constructor(){super();this.env=0;this.gain=1;this.hp=0;this.prev=0;}
  process(inputs,outputs,params){
    const input=inputs[0],output=outputs[0];
    if(!input||!input[0]||!output||!output[0])return true;
    const mode=params.mode[0],thr=Math.pow(10,params.threshold[0]/20),amount=params.amount[0];
    const frames=input[0].length;
    for(let i=0;i<frames;i++){
      let mono=0;for(const ch of input)mono+=ch[i];mono/=input.length;
      // Envolvente rápida para decidir puerta / eses.
      this.env=Math.max(Math.abs(mono),this.env*0.995);
      if(mode<0.5){
        const target=this.env>thr?1:0;
        this.gain+=(target-this.gain)*(target>this.gain?0.02:0.002);
        for(let c=0;c<output.length;c++)output[c][i]=(input[c]?.[i]??mono)*this.gain;
      }else{
        // De-esser: resta parte del contenido agudo cuando pega fuerte.
        this.hp=0.92*(this.hp+mono-this.prev);this.prev=mono;
        const over=Math.max(0,Math.min(1,(this.env-0.12)/0.5));
        const cut=amount*over*0.9;
        for(let c=0;c<output.length;c++)output[c][i]=(input[c]?.[i]??mono)-this.hp*cut;
      }
    }
    return true;
  }
}
registerProcessor('eazy-voice-fx',EazyVoiceFx);
`;
const voiceRegistered = new WeakSet<BaseAudioContext>();
const voiceRegistering = new WeakMap<BaseAudioContext, Promise<boolean>>();
export function registerVoiceFx(ctx: BaseAudioContext): Promise<boolean> {
  if (voiceRegistered.has(ctx)) return Promise.resolve(true);
  let pending = voiceRegistering.get(ctx);
  if (!pending) {
    pending = (async () => {
      try {
        if (!ctx.audioWorklet) return false;
        const url = URL.createObjectURL(new Blob([VOICE_PROCESSOR], { type: "application/javascript" }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
        voiceRegistered.add(ctx);
        return true;
      } catch { return false; }
    })();
    voiceRegistering.set(ctx, pending);
  }
  return pending;
}
export const voiceFxReady = (ctx: BaseAudioContext) => voiceRegistered.has(ctx);

export function createEffect<K extends EffectName>(ctx: BaseAudioContext, name: K, initial: Effects[K], key = "C menor", bpm = 120): FxNode {
  let currentKey = key;
  let currentBpm = bpm;
  let fx: FxNode;
  switch (name) {
    case "autotune": {
      if (autotuneReady(ctx)) {
        const node = new AudioWorkletNode(ctx, "eazy-autotune", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        fx = chain([node], (p) => {
          const { root, minor } = parseKey(currentKey);
          const values: Record<string, number> = {
            retune: p.retune as number,
            amount: p.amount as number,
            mix: p.mix as number,
            root,
            minor: minor ? 1 : 0,
            chromatic: (p.chromatic as number) ?? 0,
          };
          for (const [param, value] of Object.entries(values)) {
            const audioParam = node.parameters.get(param);
            if (audioParam) set(audioParam, value, ctx);
          }
        });
      } else {
        // Sin AudioWorklet registrado: pasa la señal seca (ver registerAutotune).
        fx = chain([ctx.createGain()], () => {});
      }
      break;
    }
    case "filter": {
      const f = ctx.createBiquadFilter();
      fx = chain([f], (p) => {
        f.type = p.type === 1 ? "highpass" : "lowpass";
        set(f.frequency, p.freq as number, ctx);
        set(f.Q, p.q as number, ctx);
      });
      break;
    }
    case "distortion": {
      const w = ctx.createWaveShaper();
      w.oversample = "2x";
      let last = -1;
      fx = chain([w], (p) => {
        if (p.amount !== last) w.curve = distortionCurve((last = p.amount as number));
      });
      break;
    }
    case "eq": {
      const [lo, mid, hi] = [0, 1, 2].map(() => ctx.createBiquadFilter());
      lo.type = "lowshelf";
      lo.frequency.value = 200;
      mid.type = "peaking";
      mid.frequency.value = 1000;
      hi.type = "highshelf";
      hi.frequency.value = 5000;
      fx = chain([lo, mid, hi], (p) => {
        set(lo.gain, p.low as number, ctx);
        set(mid.gain, p.mid as number, ctx);
        set(hi.gain, p.high as number, ctx);
      });
      break;
    }
    case "compressor": {
      const c = ctx.createDynamicsCompressor();
      fx = chain([c], (p) => {
        for (const k of ["threshold", "ratio", "attack", "release"] as const) set(c[k], p[k] as number, ctx);
      });
      break;
    }
    case "gate":
    case "deesser": {
      if (voiceFxReady(ctx)) {
        const node = new AudioWorkletNode(ctx, "eazy-voice-fx", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
        fx = chain([node], (p) => {
          const values: Record<string, number> = {
            mode: name === "deesser" ? 1 : 0,
            threshold: (p.threshold as number) ?? -42,
            amount: (p.amount as number) ?? 0.5,
          };
          for (const [param, value] of Object.entries(values)) {
            const audioParam = node.parameters.get(param);
            if (audioParam) set(audioParam, value, ctx);
          }
        });
      } else {
        fx = chain([ctx.createGain()], () => {});
      }
      break;
    }
    case "delay": {
      const d = ctx.createDelay(2);
      const fb = ctx.createGain();
      const n = wetDry(ctx, (input, wet) => {
        input.connect(d);
        d.connect(fb);
        fb.connect(d);
        d.connect(wet);
        return [d, fb];
      });
      fx = {
        ...n,
        update: (p) => {
          set(d.delayTime, delaySeconds(p as unknown as Effects["delay"], currentBpm), ctx);
          set(fb.gain, p.feedback as number, ctx);
          set(n.wet.gain, p.mix as number, ctx);
        },
      };
      break;
    }
    default: {
      const conv = ctx.createConvolver();
      const n = wetDry(ctx, (input, wet) => {
        input.connect(conv);
        conv.connect(wet);
        return [conv];
      });
      let last = -1;
      fx = {
        ...n,
        update: (p) => {
          if (p.decay !== last) conv.buffer = impulse(ctx, (last = p.decay as number));
          set(n.wet.gain, p.mix as number, ctx);
        },
      };
    }
  }
  const baseUpdate = fx.update;
  fx.update = (p) => {
    if (typeof p.__key === "string") currentKey = p.__key;
    if (typeof p.__bpm === "number") currentBpm = p.__bpm;
    baseUpdate(p);
  };
  fx.update(initial);
  return fx;
}

/** Segundos extra que necesita el render para que delay/reverb no se corten. */
export function fxTail(fx: Effects, bpm = 120) {
  const delay = fx.delay.on ? Math.min(12, delaySeconds(fx.delay, bpm) * (1 + Math.log(0.001) / Math.log(Math.max(0.01, fx.delay.feedback)))) : 0;
  return (fx.reverb.on ? fx.reverb.decay : 0) + delay;
}

/**
 * Preset «Voz EAZY»: cadena vocal de trap/reguetón de un toque.
 * El delay va a corchea con puntillo según el BPM del proyecto.
 */
export type VocalFlavor = "melodico" | "agresivo" | "adlib" | "mivoz";
export const VOCAL_FLAVORS: { id: VocalFlavor; name: string; text: string }[] = [
  { id: "melodico", name: "Melódico", text: "Autotune marcado, delay y reverb de reguetón" },
  { id: "agresivo", name: "Agresivo", text: "Presencia, compresión fuerte y saturación leve" },
  { id: "adlib", name: "Ad-lib", text: "Eco y espacio para dobles y respuestas" },
  { id: "mivoz", name: "Mi Voz EAZY", text: "Tu cadena personal, ajustada a tu voz" },
];

/** Ajuste de fábrica de «Mi Voz EAZY» antes de analizar una referencia. */
export const MI_VOZ_DEFAULT: MiVozTuning = {
  filterFreq: 90,
  eqLow: -3.5,
  eqMid: 1.5,
  eqHigh: 3,
  compThreshold: -19,
  compRatio: 3.5,
  gateThreshold: -44,
  deesser: 0.55,
};

export function vocalPreset(bpm: number, flavor: VocalFlavor = "melodico", tuning?: MiVozTuning | null): Effects {
  const base: Effects = {
    autotune: { on: true, retune: 0.85, amount: 1, mix: 1 },
    filter: { on: true, type: 1, freq: 80, q: 0.7 },
    gate: { on: true, threshold: -42 },
    distortion: { on: false, amount: 0.3 },
    eq: { on: true, low: -3, mid: 1, high: 2.5 },
    compressor: { on: true, threshold: -18, ratio: 3, attack: 0.01, release: 0.18 },
    deesser: { on: true, amount: 0.5 },
    delay: { on: true, time: Math.min(1.5, (60 / Math.max(40, bpm)) * 0.75), division: 0.75, feedback: 0.28, mix: 0.14 },
    reverb: { on: true, decay: 1.9, mix: 0.16 },
  };
  if (flavor === "agresivo") {
    base.autotune = { on: true, retune: 0.95, amount: 1, mix: 1 };
    base.eq = { on: true, low: -4, mid: 2.5, high: 4 };
    base.compressor = { on: true, threshold: -22, ratio: 5, attack: 0.004, release: 0.12 };
    base.distortion = { on: true, amount: 0.18 };
    base.deesser = { on: true, amount: 0.65 };
    base.delay = { ...base.delay, division: 0.5, feedback: 0.2, mix: 0.08 };
    base.reverb = { on: true, decay: 1.2, mix: 0.08 };
  } else if (flavor === "mivoz") {
    // Cadena personal completa: puerta → corte de graves → EQ de presencia →
    // de-esser → compresor → autotune → delay a tempo → reverb. Los valores
    // salen del ajuste guardado («Analizar mi voz») o del de fábrica.
    const t = { ...MI_VOZ_DEFAULT, ...(tuning ?? {}) };
    base.autotune = { on: true, retune: 0.9, amount: 1, mix: 1 };
    base.filter = { on: true, type: 1, freq: t.filterFreq, q: 0.7 };
    base.gate = { on: true, threshold: t.gateThreshold };
    base.eq = { on: true, low: t.eqLow, mid: t.eqMid, high: t.eqHigh };
    base.compressor = { on: true, threshold: t.compThreshold, ratio: t.compRatio, attack: 0.008, release: 0.16 };
    base.deesser = { on: true, amount: t.deesser };
    base.delay = { ...base.delay, division: 0.75, feedback: 0.26, mix: 0.12 };
    base.reverb = { on: true, decay: 1.8, mix: 0.14 };
  } else if (flavor === "adlib") {
    base.autotune = { on: true, retune: 0.7, amount: 0.9, mix: 0.9 };
    base.eq = { on: true, low: -5, mid: 0, high: 3 };
    base.compressor = { on: true, threshold: -16, ratio: 3, attack: 0.01, release: 0.2 };
    base.delay = { ...base.delay, division: 0.75, feedback: 0.45, mix: 0.32 };
    base.reverb = { on: true, decay: 2.6, mix: 0.3 };
  }
  return base;
}
