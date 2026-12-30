import { describe, expect, it } from "vitest";
import { noteEventsInRange } from "../lib/audio/scheduler";
import { createTemplateProject, DRUM_PRESETS, patternFromPreset, presetById, PROJECT_TEMPLATES } from "../lib/presets";
import { DrumSound } from "../lib/types";

/** Pasos activos (1..16) de un sonido en un preset. */
const activeSteps = (presetId: string, sound: DrumSound) =>
  patternFromPreset(presetById(presetId)!)
    .steps[sound].map((on, i) => (on ? i + 1 : 0))
    .filter(Boolean);

describe("presets trap/reguetón", () => {
  it("dembow clásico: kick en los tiempos y snare sincopado 4, 7, 12, 15", () => {
    expect(activeSteps("dembow-clasico", "kick")).toEqual([1, 5, 9, 13]);
    expect(activeSteps("dembow-clasico", "snare")).toEqual([4, 7, 12, 15]);
    expect(activeSteps("dembow-clasico", "hat")).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
    expect(presetById("dembow-clasico")!.bpm).toBe(95);
  });

  it("dembow perreo: clap en el sitio del snare y hats en semicorcheas", () => {
    expect(activeSteps("dembow-perreo", "clap")).toEqual([4, 7, 12, 15]);
    expect(activeSteps("dembow-perreo", "snare")).toEqual([]);
    expect(activeSteps("dembow-perreo", "hat")).toHaveLength(16);
    expect(activeSteps("dembow-perreo", "openhat")).toEqual([16]);
    expect(activeSteps("dembow-perreo", "rim")).toEqual([11]);
  });

  it("trap half-time: snare/clap solo en el paso 9 y redoble de hats al final", () => {
    expect(activeSteps("trap", "snare")).toEqual([9]);
    expect(activeSteps("trap", "clap")).toEqual([9]);
    expect(activeSteps("trap", "kick")).toEqual([1, 8, 11]);
    expect(activeSteps("trap", "hat")).toEqual(expect.arrayContaining([13, 14, 15, 16]));
    expect(presetById("trap")!.bpm).toBe(140);
  });

  it("trap latino: base dembow con hats tipo trap", () => {
    expect(activeSteps("trap-latino", "kick")).toEqual([1, 5, 9, 13]);
    expect(activeSteps("trap-latino", "snare")).toEqual([4, 7, 12, 15]);
    expect(activeSteps("trap-latino", "hat")).toEqual(expect.arrayContaining([14, 16]));
    expect(presetById("trap-latino")!.bpm).toBe(98);
  });

  it("cada preset genera un patrón nuevo con rejilla completa de 16 pasos", () => {
    for (const preset of DRUM_PRESETS) {
      const a = patternFromPreset(preset);
      const b = patternFromPreset(preset);
      expect(a.id).not.toBe(b.id);
      expect(a.name).toBe(preset.name);
      for (const steps of Object.values(a.steps)) expect(steps).toHaveLength(16);
    }
  });
});

describe("plantillas de proyecto", () => {
  it.each(PROJECT_TEMPLATES.map((t) => [t.id, t] as const))("%s: BPM, tonalidad menor y loop de 4 compases", (_id, t) => {
    const p = createTemplateProject(t.id);
    expect(p.name).toBe(t.projectName);
    expect(p.bpm).toBe(t.bpm);
    expect(p.key).toBe(t.key);
    expect(p.key.endsWith("menor")).toBe(true);
    expect(p.loop).toEqual({ on: true, startBeat: 0, endBeat: 16 });
  });

  it.each(PROJECT_TEMPLATES.map((t) => t.id))("%s: pistas batería/808/melodía/voz y referencias válidas", (id) => {
    const p = createTemplateProject(id);
    expect(p.tracks.map((t) => t.name)).toEqual(["Batería", "808 / Bajo", id === "regueton" ? "Piano" : "Melodía", "Voz"]);
    expect(p.tracks.map((t) => t.kind)).toEqual(["drum", "synth", "synth", "audio"]);
    // 808 grave tipo sub: senoidal, filtro bajo y decay largo.
    const bass = p.tracks[1];
    expect(bass.synth).toMatchObject({ wave1: "sine", mix: 0 });
    // v0.7: drive/mono/glide para oírse en bocina de celular (cutoff más abierto).
    expect(bass.synth!.drive).toBeGreaterThan(0);
    expect(bass.synth!.mono).toBe(true);
    expect(bass.synth!.decay).toBeGreaterThanOrEqual(0.8);

    const trackIds = new Set(p.tracks.map((t) => t.id));
    const patternIds = new Set(p.patterns.map((x) => x.id));
    expect(p.noteClips).toHaveLength(3);
    for (const clip of p.noteClips) {
      expect(trackIds.has(clip.trackId)).toBe(true);
      expect(clip.startBeat).toBe(0);
      expect(clip.length).toBe(16);
      if (clip.patternId) expect(patternIds.has(clip.patternId)).toBe(true);
      for (const n of clip.notes ?? []) {
        expect(n.start).toBeGreaterThanOrEqual(0);
        expect(n.start + n.length).toBeLessThanOrEqual(clip.length);
        expect(n.velocity).toBeGreaterThan(0);
        expect(n.velocity).toBeLessThanOrEqual(1);
      }
    }
    // Ids únicos en todo el proyecto.
    const ids = [...p.tracks, ...p.patterns, ...p.noteClips].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("reguetón: el 808 cae con cada kick del dembow sobre la raíz", () => {
    const p = createTemplateProject("regueton");
    const bass = p.noteClips.find((c) => c.trackId === p.tracks[1].id)!;
    expect(bass.notes).toHaveLength(16); // 4 kicks × 4 compases
    expect(bass.notes!.slice(0, 4).map((n) => n.start)).toEqual([0, 1, 2, 3]);
    expect(bass.notes!.slice(0, 15).every((n) => n.pitch === 41)).toBe(true); // F2
  });

  it("trap: el 808 sigue al kick sincopado y el snare suena una vez por compás", () => {
    const p = createTemplateProject("trap");
    const bass = p.noteClips.find((c) => c.trackId === p.tracks[1].id)!;
    expect(bass.notes!.slice(0, 3).map((n) => n.start)).toEqual([0, 1.75, 2.5]);
    const snares = noteEventsInRange(p, 0, 16).filter((e) => e.sound === "snare");
    expect(snares.map((e) => e.beat)).toEqual([2, 6, 10, 14]); // paso 9 = tercer tiempo
  });

  it("crear dos veces la misma plantilla no comparte ids ni objetos", () => {
    const a = createTemplateProject("trap-latino");
    const b = createTemplateProject("trap-latino");
    expect(a.id).not.toBe(b.id);
    expect(a.patterns[0].id).not.toBe(b.patterns[0].id);
    a.patterns[0].steps.kick[0] = false;
    expect(b.patterns[0].steps.kick[0]).toBe(true);
  });
});
