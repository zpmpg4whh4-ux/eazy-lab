// v0.8.0 · EAZY VOICE dentro de EAZY LAB: presets, parámetros, Mi Voz con
// ajuste guardado, derivación desde FX viejos, bypass, migración y escala.
import { describe, expect, it } from "vitest";
import { correctionRatio } from "../lib/effects/autotune";
import {
  clampEazyVoiceParams,
  deriveEazyVoice,
  EAZY_VOICE_PRESETS,
  EAZY_VOICE_RANGES,
  eazyVoicePreset,
  eazyVoiceTail,
  isEazyVoiceActive,
  miVozParams,
  sanitizeEazyVoice,
  tuneKey,
  verbDecay,
} from "../lib/effects/eazyVoice";
import { vocalPreset } from "../lib/effects";
import { defaultEffects, migrate, MiVozTuning, newProject } from "../lib/types";
import { validateProject } from "../lib/audio/validate";

describe("EAZY VOICE presets", () => {
  it("trae Melódico, Agresivo, Ad-lib y Mi Voz, encendidos y sin bypass", () => {
    expect(EAZY_VOICE_PRESETS.map((p) => p.name)).toEqual(["Melódico", "Agresivo", "Ad-lib", "Mi Voz"]);
    for (const { id, name } of EAZY_VOICE_PRESETS) {
      const state = eazyVoicePreset(id);
      expect(state.enabled).toBe(true);
      expect(state.bypass).toBe(false);
      expect(state.preset).toBe(name);
      expect(isEazyVoiceActive({ eazyVoice: state })).toBe(true);
    }
  });

  it("cada preset cae dentro de los rangos de las perillas y con división válida", () => {
    for (const { id } of EAZY_VOICE_PRESETS) {
      const { params } = eazyVoicePreset(id);
      for (const [key, [min, max]] of Object.entries(EAZY_VOICE_RANGES)) {
        const v = params[key as keyof typeof EAZY_VOICE_RANGES];
        expect(v).toBeGreaterThanOrEqual(min);
        expect(v).toBeLessThanOrEqual(max);
      }
      expect([1, 0.75, 0.5, 0.25]).toContain(params.delayDivision);
      expect(params.scale).toBe("project");
    }
  });

  it("Agresivo comprime y satura más que Melódico; Ad-lib tiene más eco y espacio", () => {
    const mel = eazyVoicePreset("melodico").params;
    const agr = eazyVoicePreset("agresivo").params;
    const adl = eazyVoicePreset("adlib").params;
    expect(agr.compRatio).toBeGreaterThan(mel.compRatio);
    expect(agr.drive).toBeGreaterThan(mel.drive);
    expect(adl.delayMix).toBeGreaterThan(mel.delayMix);
    expect(adl.verbMix).toBeGreaterThan(mel.verbMix);
    expect(mel.tune).toBeGreaterThan(agr.tune);
  });

  it("Mi Voz usa el ajuste guardado de «Analizar mi voz» si existe", () => {
    const tuning: MiVozTuning = {
      filterFreq: 120, eqLow: -6, eqMid: 3, eqHigh: 5,
      compThreshold: -24, compRatio: 4.5, gateThreshold: -38, deesser: 0.7,
    };
    const p = miVozParams(tuning);
    expect(p.hpf).toBe(120);
    expect(p.low).toBe(-6);
    expect(p.presence).toBe(3);
    expect(p.air).toBe(5);
    expect(p.compThreshold).toBe(-24);
    expect(p.compRatio).toBe(4.5);
    expect(p.gate).toBe(-38);
    expect(p.deess).toBe(0.7);
    // Sin ajuste guardado: preset suave de fábrica.
    const base = miVozParams(null);
    expect(base.hpf).toBe(70);
    expect(base.tune).toBe(0.25);
    expect(eazyVoicePreset("mivoz", tuning).params.hpf).toBe(120);
  });
});

describe("EAZY VOICE parámetros y bypass", () => {
  it("clamp recorta fuera de rango, NaN y divisiones raras", () => {
    const p = clampEazyVoiceParams({
      gate: -999, tune: 5, drive: Number.NaN, delayDivision: 0.33,
      scale: "inventada" as never, output: 99,
    });
    expect(p.gate).toBe(-60);
    expect(p.tune).toBe(1);
    expect(p.drive).toBeGreaterThanOrEqual(0);
    expect(p.delayDivision).toBe(0.75);
    expect(p.scale).toBe("project");
    expect(p.output).toBe(12);
  });

  it("bypass o apagado = no procesa; sin plugin tampoco", () => {
    const on = eazyVoicePreset("melodico");
    expect(isEazyVoiceActive({ eazyVoice: on })).toBe(true);
    expect(isEazyVoiceActive({ eazyVoice: { ...on, bypass: true } })).toBe(false);
    expect(isEazyVoiceActive({ eazyVoice: { ...on, enabled: false } })).toBe(false);
    expect(isEazyVoiceActive({})).toBe(false);
  });

  it("la cola de exportación cubre delay a tempo y reverb", () => {
    const state = eazyVoicePreset("adlib");
    expect(eazyVoiceTail(state, 95)).toBeGreaterThan(verbDecay(state.params.verbSize));
    const dry = eazyVoicePreset("melodico");
    dry.params.delayMix = 0;
    dry.params.verbMix = 0;
    expect(eazyVoiceTail(dry, 95)).toBe(0);
  });

  it("escala: proyecto, mayor/menor sobre la raíz y cromática", () => {
    expect(tuneKey("F menor", "project")).toEqual({ key: "F menor", chromatic: 0 });
    expect(tuneKey("F menor", "major")).toEqual({ key: "F mayor", chromatic: 0 });
    expect(tuneKey("F# mayor", "minor")).toEqual({ key: "F# menor", chromatic: 0 });
    expect(tuneKey("F menor", "chromatic").chromatic).toBe(1);
    // Cromática pega a la nota más cercana aunque no esté en la escala:
    // F#4 (370 Hz) en F menor se corregiría a F o G; cromática lo deja en F#.
    const ratio = correctionRatio(368, 5, true, 1, true);
    expect(Math.abs(368 * ratio - 369.99)).toBeLessThan(1);
  });
});

describe("EAZY VOICE migración y proyectos guardados", () => {
  it("sin FX encendidos inserta Melódico; con FX vocales deriva las perillas", () => {
    expect(deriveEazyVoice(defaultEffects()).preset).toBe("Melódico");
    const derived = deriveEazyVoice(vocalPreset(95, "agresivo"));
    expect(derived.preset).toBe("Personalizado");
    expect(derived.enabled).toBe(true);
    expect(derived.params.tune).toBe(1);
    expect(derived.params.hpf).toBe(80);
    expect(derived.params.compThreshold).toBe(-22);
    expect(derived.params.delayDivision).toBe(0.5);
    expect(derived.params.drive).toBeCloseTo(0.18);
  });

  it("migrate deja intactos los proyectos sin plugin y rellena los que lo traen", () => {
    const old = newProject("viejo");
    const migratedOld = migrate(old);
    expect(migratedOld.tracks[0].eazyVoice).toBeUndefined();
    expect(migratedOld.tracks[0].fx).toEqual(old.tracks[0].fx);

    const withVoice = newProject("nuevo");
    withVoice.tracks[0].eazyVoice = {
      enabled: true, bypass: false, preset: "Agresivo",
      params: { ...eazyVoicePreset("agresivo").params },
    };
    const migrated = migrate(withVoice);
    expect(migrated.tracks[0].eazyVoice?.preset).toBe("Agresivo");
    expect(migrated.tracks[0].eazyVoice?.params.drive).toBe(0.4);
  });

  it("validateProject conserva el plugin saneado y descarta basura", () => {
    const p = newProject("comunidad");
    p.tracks[0].eazyVoice = eazyVoicePreset("adlib");
    const valid = validateProject(JSON.parse(JSON.stringify(p)));
    expect(valid.tracks[0].eazyVoice?.preset).toBe("Ad-lib");
    expect(valid.tracks[0].eazyVoice?.params.delayFeedback).toBe(0.45);

    const raw = JSON.parse(JSON.stringify(p)) as { tracks: Record<string, unknown>[] };
    raw.tracks[0].eazyVoice = { enabled: "sí", params: { tune: 99, gate: "x" } };
    const cleaned = validateProject(raw);
    expect(cleaned.tracks[0].eazyVoice?.enabled).toBe(false);
    expect(cleaned.tracks[0].eazyVoice?.params.tune).toBe(1);

    expect(sanitizeEazyVoice(null)).toBeUndefined();
    expect(sanitizeEazyVoice("plugin")).toBeUndefined();
  });
});
