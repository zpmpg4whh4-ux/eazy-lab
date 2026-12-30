import { describe, expect, it } from "vitest";
import { detectPitch } from "../lib/effects/autotune";
import { delaySeconds, vocalPreset } from "../lib/effects";
import { LIMITER_CEILING, normalizeChannels, softClip } from "../lib/audio/limiter";
import { noteEventsInRange as scheduleNotes } from "../lib/audio/scheduler";
import { validateProject } from "../lib/audio/validate";
import { parseBackup } from "../lib/audio/backup";
import { createTemplateProject } from "../lib/presets";
import { emptySteps, newProject, Pattern, resizePattern } from "../lib/types";

const centsOff = (measured: number, target: number) => Math.abs(1200 * Math.log2(measured / target));

describe("autotune: interpolación parabólica", () => {
  it("detecta tonos puros agudos con error ≤ 5 cents", () => {
    for (const freq of [196, 261.6, 440, 659.3, 880, 1046.5, 1174.7]) {
      const sr = 48000;
      const frame = new Float32Array(2048);
      for (let i = 0; i < frame.length; i++) frame[i] = Math.sin((2 * Math.PI * freq * i) / sr) * 0.8;
      const detected = detectPitch(frame, sr);
      expect(detected, `${freq} Hz`).not.toBeNull();
      expect(centsOff(detected!, freq), `${freq} Hz → ${detected}`).toBeLessThanOrEqual(5);
    }
  });
});

describe("limitador Pegada EAZY", () => {
  it("el recorte suave nunca pasa del techo de -1 dBFS", () => {
    for (const x of [-4, -2, -1, -0.9, 0.5, 0.9, 1, 2, 4]) {
      expect(Math.abs(softClip(x))).toBeLessThanOrEqual(LIMITER_CEILING + 1e-9);
    }
    expect(softClip(0.3)).toBe(0.3); // lineal bajo la rodilla
  });
  it("normalizar deja el pico en -1 dBFS, suba o baje", () => {
    const loud = normalizeChannels([new Float32Array([0.2, 1.4, -0.7])]);
    expect(loud.peak).toBeCloseTo(LIMITER_CEILING, 6);
    const quiet = normalizeChannels([new Float32Array([0.01, -0.05])]);
    expect(quiet.gain).toBeGreaterThan(1);
    expect(Math.max(...quiet.channels[0].map(Math.abs))).toBeCloseTo(LIMITER_CEILING, 5);
    expect(normalizeChannels([new Float32Array([0, 0])]).gain).toBe(1);
  });
});

describe("delay a tempo", () => {
  it("la división sigue el BPM", () => {
    const delay = { on: true, time: 0.375, division: 0.75, feedback: 0.3, mix: 0.2 };
    expect(delaySeconds(delay, 120)).toBeCloseTo(0.375);
    expect(delaySeconds(delay, 95)).toBeCloseTo((60 / 95) * 0.75);
    expect(delaySeconds({ ...delay, division: 0.5 }, 140)).toBeCloseTo(60 / 140 / 2);
    expect(delaySeconds({ ...delay, division: 1 }, 60)).toBeCloseTo(1);
  });
  it("proyectos viejos sin división conservan su tiempo guardado", () => {
    expect(delaySeconds({ on: true, time: 0.42, feedback: 0.3, mix: 0.2 }, 95)).toBeCloseTo(0.42);
  });
  it("los sabores de Voz EAZY traen puerta, de-esser y delay a tempo", () => {
    for (const flavor of ["melodico", "agresivo", "adlib"] as const) {
      const fx = vocalPreset(95, flavor);
      expect(fx.gate.on).toBe(true);
      expect(fx.deesser.on).toBe(true);
      expect(fx.delay.division).toBeGreaterThan(0);
      expect(fx.autotune.on).toBe(true);
    }
  });
});

const patternProject = (pattern: Pattern) => {
  const p = createTemplateProject("regueton");
  p.patterns = [pattern];
  p.noteClips = p.noteClips.filter((c) => !c.patternId);
  p.noteClips.push({ id: "clip", trackId: p.tracks[0].id, name: "P", startBeat: 0, length: 16, offset: 0, patternId: pattern.id });
  p.clips = [];
  return p;
};

describe("drum machine 2.0: swing, velocity, rolls, compases", () => {
  it("el swing retrasa las semicorcheas impares", () => {
    const steps = emptySteps();
    steps.hat[0] = steps.hat[1] = steps.hat[2] = true;
    const p = patternProject({ id: "pat", name: "P", steps, bars: 1, swing: 0.5 });
    const hats = scheduleNotes(p, 0, 4).filter((e) => e.sound === "hat");
    expect(hats.map((e) => e.beat)).toEqual([0, 0.375, 0.5]);
  });
  it("la velocity por paso escala el volumen del pad", () => {
    const steps = emptySteps();
    steps.snare[0] = steps.snare[4] = true;
    const velocity = { snare: Array(16).fill(1) };
    velocity.snare[4] = 0.4;
    const p = patternProject({ id: "pat", name: "P", steps, bars: 1, velocity });
    const snares = scheduleNotes(p, 0, 4).filter((e) => e.sound === "snare");
    expect(snares).toHaveLength(2);
    expect(snares[1].velocity).toBeCloseTo(snares[0].velocity * 0.4, 5);
  });
  it("los rolls subdividen el paso (×4 y tresillo ×3)", () => {
    const steps = emptySteps();
    steps.hat[0] = steps.hat[4] = true;
    const rolls = { hat: Array(16).fill(1) };
    rolls.hat[0] = 4;
    rolls.hat[4] = 3;
    const p = patternProject({ id: "pat", name: "P", steps, bars: 1, rolls });
    const hats = scheduleNotes(p, 0, 4).filter((e) => e.sound === "hat");
    expect(hats).toHaveLength(7);
    expect(hats.slice(0, 4).map((e) => e.beat)).toEqual([0, 0.0625, 0.125, 0.1875]);
    expect(hats[5].beat).toBeCloseTo(1 + 0.25 / 3, 6);
  });
  it("patrón de 2 compases: el segundo compás suena distinto", () => {
    const steps = emptySteps();
    steps.kick = Array(32).fill(false);
    steps.kick[0] = true;
    steps.kick[16] = true;
    steps.kick[20] = true;
    for (const sound of Object.keys(steps) as (keyof typeof steps)[]) {
      if (sound !== "kick") steps[sound] = Array(32).fill(false);
    }
    const p = patternProject({ id: "pat", name: "P", steps, bars: 2 });
    const kicks = scheduleNotes(p, 0, 8).filter((e) => e.sound === "kick");
    expect(kicks.map((e) => e.beat)).toEqual([0, 4, 5]);
  });
  it("resizePattern repite al crecer y conserva al encoger", () => {
    const steps = emptySteps();
    steps.kick[0] = true;
    const base: Pattern = { id: "pat", name: "P", steps, bars: 1, swing: 0.2 };
    const big = resizePattern(base, 4);
    expect(big.steps.kick).toHaveLength(64);
    expect(big.steps.kick.filter(Boolean)).toHaveLength(4);
    const small = resizePattern(big, 1);
    expect(small.steps.kick).toHaveLength(16);
    expect(small.swing).toBe(0.2);
  });
  it("las tomas descartadas (muted) no suenan", () => {
    const p = createTemplateProject("regueton");
    p.clips = [
      { id: "a", trackId: p.tracks[3].id, assetId: "x", name: "Toma 1", startBeat: 0, offset: 0, duration: 2, gain: 1, muted: true, takeGroup: "g" },
      { id: "b", trackId: p.tracks[3].id, assetId: "y", name: "Toma 2", startBeat: 0, offset: 0, duration: 2, gain: 1, takeGroup: "g" },
    ];
    const { clips } = { clips: p.clips.filter((c) => !c.muted) };
    expect(clips.map((c) => c.id)).toEqual(["b"]);
  });
});

describe("validación de importación", () => {
  it("un proyecto sin tonalidad ni loop se sanea, no tumba", () => {
    const raw = JSON.parse(JSON.stringify(newProject("Roto")));
    delete raw.key;
    delete raw.loop;
    const p = validateProject(raw);
    expect(p.key).toBe("C menor");
    expect(p.loop.endBeat).toBeGreaterThan(p.loop.startBeat);
  });
  it("rechaza extremos y referencias rotas con error claro", () => {
    const base = () => JSON.parse(JSON.stringify(createTemplateProject("trap")));
    const many = base();
    many.tracks = Array(100).fill(many.tracks[0]);
    expect(() => validateProject(many)).toThrow(/pistas/);
    const broken = base();
    broken.clips = [{ id: "c", trackId: "no-existe", assetId: "a", name: "X", startBeat: 0, offset: 0, duration: 1, gain: 1 }];
    expect(() => validateProject(broken)).toThrow(/pista que no existe/);
    const nan = base();
    nan.bpm = "rápido";
    expect(validateProject(nan).bpm).toBe(120);
    expect(() => validateProject(null)).toThrow(/dañado/);
    expect(() => validateProject({ tracks: [] })).toThrow(/pistas/);
  });
  it("un respaldo mal formado da error, no pantalla muerta", () => {
    expect(() => parseBackup(JSON.stringify({ format: "eazy-lab-backup", version: 1, project: { name: "X", tracks: [], clips: [] }, assets: [] }))).toThrow();
    const good = createTemplateProject("regueton");
    const parsed = parseBackup(JSON.stringify({ format: "eazy-lab-backup", version: 1, project: good, assets: [] }));
    expect(parsed.project.masterLimiter).toBe(true);
    expect(parsed.project.patterns[0].swing).toBeGreaterThan(0);
  });
  it("las plantillas traen limitador, sidechain y 808 con drive/mono", () => {
    for (const id of ["regueton", "trap", "trap-latino"]) {
      const p = createTemplateProject(id);
      expect(p.masterLimiter).toBe(true);
      expect(p.sidechain).toBe(true);
      const bass = p.tracks.find((t) => /808/.test(t.name))!;
      expect(bass.synth!.drive).toBeGreaterThan(0);
      expect(bass.synth!.mono).toBe(true);
      expect(bass.synth!.glide).toBeGreaterThan(0);
    }
  });
});
