import { describe, expect, it } from "vitest";
import { correctionRatio, detectPitch, nearestScaleMidi, parseKey } from "../lib/effects/autotune";
import { vocalPreset } from "../lib/effects";
import { base64ToBytes, bytesToBase64, makeBackup, parseBackup } from "../lib/audio/backup";
import { fadeFactor } from "../lib/audio/fades";
import { timeStretch } from "../lib/audio/stretch";
import { encodeMp3 } from "../lib/audio/mp3";
import { Asset, migrate, newProject } from "../lib/types";

const sine = (freq: number, seconds: number, sr = 44100, amp = 0.8) =>
  Float32Array.from({ length: Math.floor(seconds * sr) }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / sr));

describe("autotune: escala y detección", () => {
  it("interpreta la tonalidad del proyecto", () => {
    expect(parseKey("F# menor")).toEqual({ root: 6, minor: true });
    expect(parseKey("C mayor")).toEqual({ root: 0, minor: false });
    expect(parseKey("???")).toEqual({ root: 0, minor: true });
  });
  it("pega la nota a la escala menor", () => {
    // 445 Hz está desafinado sobre A4 (440, en A menor): corrige hacia A.
    expect(nearestScaleMidi(445, 9, true)).toBe(69);
    const ratio = correctionRatio(445, 9, true, 1);
    expect(445 * ratio).toBeCloseTo(440, 0);
    expect(correctionRatio(445, 9, true, 0)).toBe(1);
  });
  it("detecta el tono de una senoidal y rechaza silencio", () => {
    expect(detectPitch(sine(220, 0.1), 44100)).toBeCloseTo(220, -1);
    expect(detectPitch(new Float32Array(4410), 44100)).toBe(0);
  });
  it("el preset Voz EAZY activa la cadena completa", () => {
    const fx = vocalPreset(95);
    expect(fx.autotune.on).toBe(true);
    expect(fx.eq.on && fx.compressor.on && fx.delay.on && fx.reverb.on).toBe(true);
    expect(fx.delay.time).toBeCloseTo((60 / 95) * 0.75, 3);
  });
});

describe("respaldo .eazylab", () => {
  const asset: Asset = {
    id: "a1",
    name: "voz",
    mime: "audio/wav",
    duration: 1,
    peaks: new Float32Array([0.5, 1]),
    createdAt: 1,
    data: new Uint8Array([1, 2, 3, 250]).buffer,
  };
  it("base64 ida y vuelta", () => {
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
  it("exporta e importa como proyecto nuevo remapeando assets y samples", () => {
    const p = newProject("Tema");
    p.clips = [{ id: "c1", trackId: p.tracks[0].id, assetId: "a1", name: "voz", startBeat: 0, offset: 0, duration: 1, gain: 1 }];
    p.tracks[0].kit = { kick: { volume: 0.8, mute: false, sampleAssetId: "a1", sampleName: "voz" } } as never;
    const text = JSON.stringify(makeBackup(p, [asset]));
    const { project, assets } = parseBackup(text);
    expect(project.id).not.toBe(p.id);
    expect(project.name).toBe("Tema");
    expect(assets).toHaveLength(1);
    expect(assets[0].id).not.toBe("a1");
    expect(new Uint8Array(assets[0].data)).toEqual(new Uint8Array([1, 2, 3, 250]));
    expect(project.clips[0].assetId).toBe(assets[0].id);
    expect(project.tracks[0].kit?.kick.sampleAssetId).toBe(assets[0].id);
  });
  it("rechaza archivos que no son respaldo", () => {
    expect(() => parseBackup("hola")).toThrow();
    expect(() => parseBackup(JSON.stringify({ format: "otro" }))).toThrow(/no es un respaldo/);
    expect(() => parseBackup(JSON.stringify({ format: "eazy-lab-backup", version: 99, project: {}, assets: [] }))).toThrow(
      /más nueva/,
    );
  });
});

describe("fades", () => {
  it("sube, se mantiene y baja", () => {
    expect(fadeFactor(4, 1, 1, 0)).toBe(0);
    expect(fadeFactor(4, 1, 1, 0.5)).toBeCloseTo(0.5);
    expect(fadeFactor(4, 1, 1, 2)).toBe(1);
    expect(fadeFactor(4, 1, 1, 3.5)).toBeCloseTo(0.5);
    expect(fadeFactor(4, 0, 0, 0)).toBe(1);
  });
});

describe("estirado WSOLA", () => {
  it("alarga y acorta conservando el tono aproximado", () => {
    const input = sine(220, 1);
    const longer = timeStretch([input], 2)[0];
    expect(longer.length).toBeCloseTo(input.length * 2, -3);
    expect(detectPitch(longer.slice(22050, 22050 + 4410), 44100)).toBeCloseTo(220, -1);
    const shorter = timeStretch([input], 0.5)[0];
    expect(shorter.length).toBeCloseTo(input.length / 2, -3);
    expect(detectPitch(shorter.slice(11025, 11025 + 4410), 44100)).toBeCloseTo(220, -1);
  });
});

describe("MP3", () => {
  it("codifica un MP3 con cabecera de frame válida", async () => {
    const blob = await encodeMp3([sine(440, 0.5), sine(440, 0.5)], 44100, 192);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(blob.type).toBe("audio/mpeg");
    expect(bytes.length).toBeGreaterThan(1000);
    // Sincronía de frame MP3: 11 bits a 1.
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xe0).toBe(0xe0);
  });
});

describe("migración v0.3 -> v0.4", () => {
  it("rellena autotune y fades sin perder lo demás", () => {
    const old = newProject("Viejo") as never as Record<string, unknown>;
    old.schema = 2;
    const tracks = old.tracks as Record<string, unknown>[];
    const fx = { ...(tracks[0].fx as Record<string, unknown>) };
    delete fx.autotune;
    tracks[0] = { ...tracks[0], fx };
    old.clips = [{ id: "c", trackId: "t", assetId: "a", name: "x", startBeat: 0, offset: 0, duration: 1, gain: 1 }];
    const p = migrate(old as never);
    expect(p.schema).toBe(4);
    expect(p.tracks[0].fx.autotune.on).toBe(false);
    expect(p.clips[0].fadeIn).toBe(0);
    expect(p.clips[0].fadeOut).toBe(0);
  });
});

import { SYNTH_PRESETS } from "../lib/instruments/synthPresets";

describe("banco de presets del synth", () => {
  it("trae un banco amplio con nombres únicos y parámetros válidos", () => {
    expect(SYNTH_PRESETS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(SYNTH_PRESETS.map((p) => p.id)).size).toBe(SYNTH_PRESETS.length);
    expect(new Set(SYNTH_PRESETS.map((p) => p.category)).size).toBeGreaterThanOrEqual(5);
    for (const p of SYNTH_PRESETS) {
      expect(p.settings.preset).toBe(p.name);
      expect(p.settings.volume).toBeGreaterThan(0);
      expect(p.settings.cutoff).toBeGreaterThanOrEqual(60);
      expect(p.settings.unison ?? 1).toBeLessThanOrEqual(5);
    }
    // Los sonidos que pidió la crew, en versión propia:
    for (const name of ["Campana Trap", "Pad Oscuro", "Pluck Neón", "Keys Suave", "Piano Eléctrico", "Cuerdas", "Bajo 808"])
      expect(SYNTH_PRESETS.some((p) => p.name === name)).toBe(true);
  });
});
