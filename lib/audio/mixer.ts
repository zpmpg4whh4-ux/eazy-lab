// Grafo de mezcla compartido por la reproducción y la exportación:
// clip → ganancia → [efectos] → fader → paneo → medidor → master → medidor → salida
import { createEffect, EFFECT_ORDER, FxNode } from "../effects";
import { Project, Track } from "../types";
import { isAudible } from "./scheduler";

interface Strip {
  input: GainNode;
  fader: GainNode;
  panner: StereoPannerNode;
  meter: AnalyserNode;
  fx: Partial<Record<string, FxNode>>;
  signature: string;
}

export class Mixer {
  private strips = new Map<string, Strip>();
  readonly master: GainNode;
  readonly masterMeter: AnalyserNode;

  constructor(private ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.masterMeter = ctx.createAnalyser();
    this.masterMeter.fftSize = 512;
    this.master.connect(this.masterMeter);
    this.masterMeter.connect(ctx.destination);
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
        fader: this.ctx.createGain(),
        panner: this.ctx.createStereoPanner(),
        meter: this.ctx.createAnalyser(),
        fx: {},
        signature: "?",
      };
      s.meter.fftSize = 512;
      s.fader.connect(s.panner);
      s.panner.connect(s.meter);
      s.meter.connect(this.master);
      this.strips.set(track.id, s);
    }
    const active = EFFECT_ORDER.filter((n) => track.fx[n].on);
    const signature = active.join();
    if (signature !== s.signature) {
      // Solo se reconecta cuando se activa o desactiva un efecto.
      s.input.disconnect();
      Object.values(s.fx).forEach((f) => f!.dispose());
      s.fx = {};
      let last: AudioNode = s.input;
      for (const name of active) {
        const fx = createEffect(this.ctx, name, track.fx[name], p.key);
        last.connect(fx.input);
        last = fx.output;
        s.fx[name] = fx;
      }
      last.connect(s.fader);
      s.signature = signature;
    } else {
      for (const name of active) s.fx[name]!.update({ ...track.fx[name], __key: p.key } as Record<string, unknown>);
    }
    this.apply(s.fader.gain, isAudible(p, track.id) ? track.volume : 0);
    this.apply(s.panner.pan, track.pan);
  }

  private destroy(s: Strip) {
    s.input.disconnect();
    Object.values(s.fx).forEach((f) => f!.dispose());
    s.fader.disconnect();
    s.panner.disconnect();
    s.meter.disconnect();
  }
}
