// Sintetizador polifónico: 2 osciladores (+unison y sub) → filtro paso bajo → envolvente ADSR, con vibrato.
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

  const unison = Math.max(1, Math.min(5, Math.round(s.unison ?? 1)));
  const specs = [
    { wave: s.wave1, level: 1 - s.mix, cents: 0, octave: 0 },
    { wave: s.wave2, level: s.mix, cents: s.detune + s.octave2 * 1200, octave: 0 },
    ...((s.sub ?? 0) > 0 ? [{ wave: "sine" as OscillatorType, level: s.sub!, cents: 0, octave: -1 }] : []),
  ];
  const voices: AudioScheduledSourceNode[] = [];
  const oscs: OscillatorNode[] = [];
  specs.forEach(({ wave, level, cents, octave }, specIndex) => {
    const count = octave === -1 ? 1 : unison; // el sub siempre va solo y centrado
    for (let v = 0; v < count; v++) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.value = midiToHz(pitch + octave * 12);
      const spread = count > 1 ? (v - (count - 1) / 2) * 14 : 0;
      osc.detune.value = cents + spread;
      const mix = ctx.createGain();
      mix.gain.value = level / Math.sqrt(count);
      osc.connect(mix);
      mix.connect(filter);
      osc.addEventListener("ended", () => {
        mix.disconnect();
        if (specIndex === 0 && v === 0) amp.disconnect();
      });
      osc.start(at);
      osc.stop(off + release + 0.01);
      voices.push(osc);
      oscs.push(osc);
    }
  });

  // Vibrato con entrada suave (como un dedo que empieza a vibrar).
  if ((s.vibratoDepth ?? 0) > 0) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = s.vibratoRate ?? 5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(s.vibratoDepth!, Math.min(off, at + 0.35));
    lfo.connect(depth);
    for (const osc of oscs) depth.connect(osc.detune);
    lfo.addEventListener("ended", () => depth.disconnect());
    lfo.start(at);
    lfo.stop(off + release + 0.01);
    voices.push(lfo);
  }
  return voices;
}
