// Batería sintetizada en tiempo real (sin samples ni material de terceros).
import { DrumSound } from "../types";

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Un segundo de ruido determinista: la exportación suena igual cada vez. */
function noise(ctx: BaseAudioContext) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

export function playDrum(ctx: BaseAudioContext, out: AudioNode, sound: DrumSound, velocity: number, at: number): AudioScheduledSourceNode[] {
  const voices: AudioScheduledSourceNode[] = [];
  const amp = (peak: number, decay: number, dest: AudioNode = out, start = at) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, peak * velocity), start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    g.connect(dest);
    return g;
  };
  const tone = (type: OscillatorType, from: number, to: number, sweep: number, peak: number, decay: number) => {
    const o = ctx.createOscillator();
    const g = amp(peak, decay);
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + sweep);
    o.connect(g);
    o.addEventListener("ended", () => g.disconnect());
    o.start(at);
    o.stop(at + decay);
    voices.push(o);
  };
  const hiss = (type: BiquadFilterType, freq: number, peak: number, decay: number, start = at) => {
    const s = ctx.createBufferSource();
    s.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = amp(peak, decay, out, start);
    s.connect(f);
    f.connect(g);
    s.addEventListener("ended", () => g.disconnect());
    s.start(start);
    s.stop(start + decay);
    voices.push(s);
  };

  switch (sound) {
    case "kick":
      tone("sine", 150, 45, 0.12, 1, 0.45);
      break;
    case "snare":
      // Capas: cuerpo + ruido + chasquido, como un snare de trap.
      tone("triangle", 220, 160, 0.08, 0.5, 0.15);
      hiss("highpass", 1500, 0.6, 0.2);
      hiss("bandpass", 3200, 0.35, 0.08);
      break;
    case "clap":
      for (const d of [0, 0.012, 0.024]) hiss("bandpass", 1200, 0.7, d === 0.024 ? 0.18 : 0.02, at + d);
      hiss("highpass", 4500, 0.25, 0.22, at + 0.024);
      break;
    case "hat":
      // Ruido + parcial metálico: se distingue en bocina pequeña.
      hiss("highpass", 7000, 0.45, 0.05);
      tone("square", 9800, 9200, 0.03, 0.08, 0.04);
      break;
    case "openhat":
      hiss("highpass", 7000, 0.4, 0.35);
      tone("square", 9800, 9000, 0.2, 0.06, 0.3);
      break;
    case "tom":
      tone("sine", 200, 100, 0.2, 0.7, 0.3);
      break;
    case "rim":
      tone("square", 800, 700, 0.02, 0.35, 0.04);
  }
  return voices;
}

/** Sample propio de un pad del sampler: suena tal cual, con su volumen. */
export function playSample(
  ctx: BaseAudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  velocity: number,
  at: number,
): AudioScheduledSourceNode[] {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  g.gain.value = Math.max(0, velocity);
  src.connect(g);
  g.connect(out);
  src.addEventListener("ended", () => g.disconnect());
  src.start(at);
  return [src];
}
