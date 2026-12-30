// Sintetizador polifónico: 2 osciladores (+unison y sub) → filtro paso bajo → envolvente ADSR, con vibrato.
import { SynthSettings } from "../types";

export const midiToHz = (pitch: number) => 440 * Math.pow(2, (pitch - 69) / 12);

/** Nivel 0..1 de la envolvente a `t` segundos de iniciada la nota, mientras sigue pulsada. */
export function envelopeLevel(s: Pick<SynthSettings, "attack" | "decay" | "sustain">, t: number) {
  if (t < s.attack) return t / s.attack;
  if (t < s.attack + s.decay) return 1 - (1 - s.sustain) * ((t - s.attack) / s.decay);
  return s.sustain;
}

export interface NoteVoice {
  sources: AudioScheduledSourceNode[];
  /** Corta la nota en `when` con un fundido corto (mono 808 / choke). */
  cut(when: number): void;
}

export function playNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  s: SynthSettings,
  pitch: number,
  velocity: number,
  at: number,
  duration: number,
  previousPitch?: number,
): AudioScheduledSourceNode[] {
  return playNoteVoice(ctx, out, s, pitch, velocity, at, duration, previousPitch).sources;
}

export function playNoteVoice(
  ctx: BaseAudioContext,
  out: AudioNode,
  s: SynthSettings,
  pitch: number,
  velocity: number,
  at: number,
  duration: number,
  previousPitch?: number,
): NoteVoice {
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
  // Drive: saturación suave que crea armónicos audibles en bocina de celular.
  const drive = Math.max(0, Math.min(1, s.drive ?? 0));
  if (drive > 0.01) {
    const shaper = ctx.createWaveShaper();
    const k = 1 + drive * 18;
    const curve = new Float32Array(512);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    shaper.curve = curve;
    shaper.oversample = "2x";
    const makeup = ctx.createGain();
    makeup.gain.value = 1 - drive * 0.25;
    filter.connect(shaper);
    shaper.connect(makeup);
    makeup.connect(amp);
  } else {
    filter.connect(amp);
  }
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
      const targetHz = midiToHz(pitch + octave * 12);
      const glide = Math.max(0, Math.min(0.5, s.glide ?? 0));
      if (glide > 0.005 && previousPitch !== undefined && previousPitch !== pitch) {
        osc.frequency.setValueAtTime(midiToHz(previousPitch + octave * 12), at);
        osc.frequency.exponentialRampToValueAtTime(targetHz, at + glide);
      } else {
        osc.frequency.value = targetHz;
      }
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
  return {
    sources: voices,
    cut(when: number) {
      const t = Math.max(when, ctx.currentTime);
      try {
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, g.value), t);
        g.exponentialRampToValueAtTime(0.0001, t + 0.03);
        for (const osc of oscs) osc.stop(t + 0.05);
      } catch {
        /* ya detenida */
      }
    },
  };
}
