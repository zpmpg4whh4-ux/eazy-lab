// Grafo de mezcla compartido por la reproducción y la exportación:
// clip → ganancia → [efectos] → fader → paneo → medidor → master → medidor → salida
import { createEffect, EFFECT_ORDER, FxNode } from "../effects";
import { createEazyVoice, isEazyVoiceActive } from "../effects/eazyVoice";
import { Project, Track } from "../types";
import { isAudible } from "./scheduler";
import { softClipCurve } from "./limiter";

interface Strip {
  input: GainNode;
  duck: GainNode; // sidechain: baja con cada kick (solo 808)
  fader: GainNode;
  panner: StereoPannerNode;
  meter: AnalyserNode;
  fx: Partial<Record<string, FxNode>>;
  voice: FxNode | null; // plugin EAZY VOICE insertado (reemplaza la cadena FX)
  signature: string;
}

export class Mixer {
  private strips = new Map<string, Strip>();
  readonly master: GainNode;
  readonly masterMeter: AnalyserNode;
  /** Medidor antes del limitador: para la luz de clip honesta. */
  readonly masterPreMeter: AnalyserNode;
  private limiterComp: DynamicsCompressorNode;
  private limiterShaper: WaveShaperNode;
  private limiterOn = true;

  constructor(private ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.masterPreMeter = ctx.createAnalyser();
    this.masterPreMeter.fftSize = 512;
    // Limitador «Pegada EAZY»: compresor rápido + recorte suave a -1 dBFS.
    this.limiterComp = ctx.createDynamicsCompressor();
    this.limiterComp.threshold.value = -3;
    this.limiterComp.knee.value = 0;
    this.limiterComp.ratio.value = 20;
    this.limiterComp.attack.value = 0.001;
    this.limiterComp.release.value = 0.12;
    this.limiterShaper = ctx.createWaveShaper();
    this.limiterShaper.curve = softClipCurve();
    this.limiterShaper.oversample = "2x";
    this.masterMeter = ctx.createAnalyser();
    this.masterMeter.fftSize = 512;
    this.master.connect(this.masterPreMeter);
    this.routeLimiter();
    this.masterMeter.connect(ctx.destination);
  }

  private routeLimiter() {
    this.masterPreMeter.disconnect();
    this.limiterComp.disconnect();
    this.limiterShaper.disconnect();
    if (this.limiterOn) {
      this.masterPreMeter.connect(this.limiterComp);
      this.limiterComp.connect(this.limiterShaper);
      this.limiterShaper.connect(this.masterMeter);
    } else {
      this.masterPreMeter.connect(this.masterMeter);
    }
  }

  /** Sidechain: baja la pista en `at` y la recupera en ~180 ms. */
  duck(trackId: string, at: number, amount = 0.45) {
    const strip = this.strips.get(trackId);
    if (!strip) return;
    const g = strip.duck.gain;
    const t = Math.max(at, this.ctx.currentTime);
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(0.05, 1 - amount), t);
    g.linearRampToValueAtTime(1, t + 0.18);
  }

  input(trackId: string): AudioNode | undefined {
    return this.strips.get(trackId)?.input;
  }

  meter(trackId: string): AnalyserNode | undefined {
    return this.strips.get(trackId)?.meter;
  }

  sync(p: Project) {
    for (const [id, s] of this.strips) {
      if (!p.tracks.some((t) => t.id === id)) {
        this.destroy(s);
        this.strips.delete(id);
      }
    }
    for (const track of p.tracks) this.syncStrip(p, track);
    this.apply(this.master.gain, p.masterVolume);
    const limiter = p.masterLimiter ?? true;
    if (limiter !== this.limiterOn) {
      this.limiterOn = limiter;
      this.routeLimiter();
    }
  }

  private apply(param: AudioParam, v: number) {
    if (this.ctx instanceof AudioContext) param.setTargetAtTime(v, this.ctx.currentTime, 0.015);
    else param.value = v;
  }

  private syncStrip(p: Project, track: Track) {
    let s = this.strips.get(track.id);
    if (!s) {
      s = {
        input: this.ctx.createGain(),
        duck: this.ctx.createGain(),
        fader: this.ctx.createGain(),
        panner: this.ctx.createStereoPanner(),
        meter: this.ctx.createAnalyser(),
        fx: {},
        voice: null,
        signature: "?",
      };
      s.meter.fftSize = 512;
      s.duck.connect(s.fader);
      s.fader.connect(s.panner);
      s.panner.connect(s.meter);
      s.meter.connect(this.master);
      this.strips.set(track.id, s);
    }
    // EAZY VOICE encendido es el insert de la pista y reemplaza su cadena FX
    // (que queda guardada y vuelve al apagarlo o ponerlo en bypass).
    const voiceActive = isEazyVoiceActive(track);
    const active = voiceActive ? [] : EFFECT_ORDER.filter((n) => track.fx[n].on);
    const signature = voiceActive ? "eazy-voice" : active.join();
    if (signature !== s.signature) {
      // Solo se reconecta cuando cambia la cadena (efecto o plugin on/off).
      s.input.disconnect();
      Object.values(s.fx).forEach((f) => f!.dispose());
      s.fx = {};
      s.voice?.dispose();
      s.voice = null;
      let last: AudioNode = s.input;
      if (voiceActive) {
        s.voice = createEazyVoice(this.ctx, track.eazyVoice!, p.key, p.bpm);
        last.connect(s.voice.input);
        last = s.voice.output;
      } else {
        for (const name of active) {
          const fx = createEffect(this.ctx, name, track.fx[name], p.key, p.bpm);
          last.connect(fx.input);
          last = fx.output;
          s.fx[name] = fx;
        }
      }
      last.connect(s.duck);
      s.signature = signature;
    } else if (voiceActive) {
      s.voice!.update({ ...track.eazyVoice!.params, __key: p.key, __bpm: p.bpm } as Record<string, unknown>);
    } else {
      for (const name of active) s.fx[name]!.update({ ...track.fx[name], __key: p.key, __bpm: p.bpm } as Record<string, unknown>);
    }
    this.apply(s.fader.gain, isAudible(p, track.id) ? track.volume : 0);
    this.apply(s.panner.pan, track.pan);
  }

  private destroy(s: Strip) {
    s.input.disconnect();
    Object.values(s.fx).forEach((f) => f!.dispose());
    s.voice?.dispose();
    s.duck.disconnect();
    s.fader.disconnect();
    s.panner.disconnect();
    s.meter.disconnect();
  }
}
