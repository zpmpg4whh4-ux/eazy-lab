// Cadena de efectos. Para añadir uno: su tipo en Effects, una fábrica aquí y sus controles en EFFECT_UI.
// Funciona igual en AudioContext (tiempo real) y OfflineAudioContext (exportación).
import { EffectName, Effects } from "../types";
import { autotuneReady, parseKey } from "./autotune";

export interface FxNode {
  input: AudioNode;
  output: AudioNode;
  update(params: Record<string, unknown>): void;
  dispose(): void;
}

export const EFFECT_ORDER: EffectName[] = ["autotune", "filter", "distortion", "eq", "compressor", "delay", "reverb"];

export const EFFECT_UI: Record<EffectName, { label: string; params: [key: string, label: string, min: number, max: number, step: number][] }> = {
  autotune: { label: "Autotune (tonalidad del proyecto)", params: [["retune", "Velocidad", 0, 1, 0.01], ["amount", "Corrección", 0, 1, 0.01], ["mix", "Mezcla", 0, 1, 0.01]] },
  filter: { label: "Filtro", params: [["type", "Bajo / Alto", 0, 1, 1], ["freq", "Frecuencia (Hz)", 40, 16000, 10], ["q", "Resonancia", 0.1, 12, 0.1]] },
  distortion: { label: "Distorsión", params: [["amount", "Cantidad", 0, 1, 0.01]] },
  eq: { label: "Ecualizador", params: [["low", "Graves (dB)", -18, 18, 0.5], ["mid", "Medios (dB)", -18, 18, 0.5], ["high", "Agudos (dB)", -18, 18, 0.5]] },
  compressor: { label: "Compresor", params: [["threshold", "Umbral (dB)", -60, 0, 1], ["ratio", "Ratio", 1, 20, 0.5], ["attack", "Ataque (s)", 0, 0.5, 0.005], ["release", "Release (s)", 0.02, 1, 0.01]] },
  delay: { label: "Delay", params: [["time", "Tiempo (s)", 0.02, 1.5, 0.01], ["feedback", "Feedback", 0, 0.85, 0.01], ["mix", "Mezcla", 0, 1, 0.01]] },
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

function distortionCurve(amount: number) {
  const k = 1 + amount * 40;
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

/** Respuesta al impulso con ruido determinista: la exportación suena igual cada vez. */
function impulse(ctx: BaseAudioContext, decay: number) {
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

export function createEffect<K extends EffectName>(ctx: BaseAudioContext, name: K, initial: Effects[K], key = "C menor"): FxNode {
  let currentKey = key;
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
          set(d.delayTime, p.time as number, ctx);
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
    baseUpdate(p);
  };
  fx.update(initial);
  return fx;
}

/** Segundos extra que necesita el render para que delay/reverb no se corten. */
export function fxTail(fx: Effects) {
  const delay = fx.delay.on ? Math.min(12, fx.delay.time * (1 + Math.log(0.001) / Math.log(Math.max(0.01, fx.delay.feedback)))) : 0;
  return (fx.reverb.on ? fx.reverb.decay : 0) + delay;
}

/**
 * Preset «Voz EAZY»: cadena vocal de trap/reguetón de un toque.
 * El delay va a corchea con puntillo según el BPM del proyecto.
 */
export function vocalPreset(bpm: number): Effects {
  return {
    autotune: { on: true, retune: 0.85, amount: 1, mix: 1 },
    filter: { on: true, type: 1, freq: 80, q: 0.7 },
    distortion: { on: false, amount: 0.3 },
    eq: { on: true, low: -3, mid: 1, high: 2.5 },
    compressor: { on: true, threshold: -18, ratio: 3, attack: 0.01, release: 0.18 },
    delay: { on: true, time: Math.min(1.5, (60 / Math.max(40, bpm)) * 0.75), feedback: 0.28, mix: 0.14 },
    reverb: { on: true, decay: 1.9, mix: 0.16 },
  };
}
