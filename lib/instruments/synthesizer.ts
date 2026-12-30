// Sintetizador polifónico: 2 osciladores → filtro paso bajo → envolvente ADSR.
import { SynthSettings } from "../types";

export const midiToHz = (pitch: number) => 440 * Math.pow(2, (pitch - 69) / 12);

/** Nivel 0..1 de la envolvente a `t` segundos de iniciada la nota, mientras sigue pulsada. */
export function envelopeLevel(s: Pick<SynthSettings, "attack" | "decay" | "sustain">, t: number) {
  if (t < s.attack) return t / s.attack;
  if (t < s.attack + s.decay) return 1 - (1 - s.sustain) * ((t - s.attack) / s.decay);
  return s.sustain;
}

export function playNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  s: SynthSettings,
  pitch: number,
  velocity: number,
  at: number,
  duration: number,
): AudioScheduledSourceNode[] {
  const attack = Math.max(0.002, s.attack);
  const decay = Math.max(0.002, s.decay);
  const release = Math.max(0.005, s.release);
  const env = { attack, decay, sustain: s.sustain };
  const peak = s.volume * velocity * 0.6;
  const off = at + Math.max(0.005, duration);

  const amp = ctx.createGain();
  const g = amp.gain;
  g.setValueAtTime(0, at);
  if (at + attack < off) {
    g.linearRampToValueAtTime(peak, at + attack);
    if (at + attack + decay < off) {
      g.linearRampToValueAtTime(peak * s.sustain, at + attack + decay);
      g.setValueAtTime(peak * s.sustain, off);
    } else g.linearRampToValueAtTime(peak * envelopeLevel(env, off - at), off);
  } else g.linearRampToValueAtTime(peak * envelopeLevel(env, off - at), off);
  g.linearRampToValueAtTime(0, off + release);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = s.cutoff;
  filter.Q.value = s.resonance;
  filter.connect(amp);
  amp.connect(out);

  return [
    { wave: s.wave1, level: 1 - s.mix, cents: 0 },
    { wave: s.wave2, level: s.mix, cents: s.detune + s.octave2 * 1200 },
  ].map(({ wave, level, cents }, i) => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = midiToHz(pitch);
    osc.detune.value = cents;
    const mix = ctx.createGain();
    mix.gain.value = level;
    osc.connect(mix);
    mix.connect(filter);
    osc.addEventListener("ended", () => {
      mix.disconnect();
      if (i === 0) amp.disconnect();
    });
    osc.start(at);
    osc.stop(off + release + 0.01);
    return osc;
  });
}
