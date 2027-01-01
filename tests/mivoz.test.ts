// v0.7.2 · «Mi Voz EAZY» + «Analizar mi voz»: análisis local con señales
// sintéticas y ajuste automático de la cadena personal.
import { describe, expect, it } from "vitest";
import { MI_VOZ_DEFAULT, VOCAL_FLAVORS, vocalPreset } from "../lib/effects";
import {
  analyzeVoice,
  clearMiVozTuning,
  loadMiVozTuning,
  saveMiVozTuning,
  tuneMiVoz,
  TuningStorage,
} from "../lib/effects/voiceAnalysis";

const SR = 44100;
const tone = (freq: number, seconds = 2, amp = 0.5) =>
  Float32Array.from({ length: SR * seconds }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR));
const mix = (...parts: Float32Array[]) => {
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] += p[i];
  return out;
};

describe("analizar mi voz", () => {
  it("un tono grave concentra la energía en graves", () => {
    const a = analyzeVoice(tone(100), SR);
    expect(a.silent).toBe(false);
    expect(a.lowRatio).toBeGreaterThan(0.8);
    expect(a.highRatio).toBeLessThan(0.05);
    const { tuning, detected } = tuneMiVoz(a);
    expect(tuning.filterFreq).toBe(120);
    expect(tuning.eqLow).toBeLessThanOrEqual(-6);
    expect(detected.join(" ")).toMatch(/graves/);
  });

  it("una voz brillante recibe menos agudos y más de-esser que una opaca", () => {
    // Brillante: fundamental + mucho contenido en 6 kHz (eses).
    const bright = analyzeVoice(mix(tone(300, 2, 0.4), tone(6000, 2, 0.35)), SR);
    // Opaca: solo medios-graves, sin aire arriba.
    const dull = analyzeVoice(mix(tone(300, 2, 0.4), tone(800, 2, 0.2)), SR);
    expect(bright.brightnessDb).toBeGreaterThan(dull.brightnessDb + 10);
    const brightTuning = tuneMiVoz(bright).tuning;
    const dullTuning = tuneMiVoz(dull).tuning;
    expect(brightTuning.eqHigh).toBeLessThan(dullTuning.eqHigh);
    expect(brightTuning.deesser).toBeGreaterThan(dullTuning.deesser);
  });

  it("el silencio no rompe nada y deja el ajuste de fábrica", () => {
    const a = analyzeVoice(new Float32Array(SR), SR);
    expect(a.silent).toBe(true);
    const { tuning, detected } = tuneMiVoz(a);
    expect(tuning.filterFreq).toBe(MI_VOZ_DEFAULT.filterFreq);
    expect(tuning.eqHigh).toBe(MI_VOZ_DEFAULT.eqHigh);
    expect(detected[0]).toMatch(/señal/);
  });

  it("una toma muy dinámica recibe compresión más firme que una pareja", () => {
    // Pareja: tono constante. Dinámica: ráfagas fuertes y suaves alternadas.
    const steady = analyzeVoice(tone(400, 2, 0.5), SR);
    const bursts = Float32Array.from({ length: SR * 2 }, (_, i) => {
      const loud = Math.floor(i / (SR / 4)) % 2 === 0;
      return (loud ? 0.9 : 0.03) * Math.sin((2 * Math.PI * 400 * i) / SR);
    });
    const dynamic = analyzeVoice(bursts, SR);
    expect(dynamic.dynamicRangeDb).toBeGreaterThan(steady.dynamicRangeDb + 10);
    expect(tuneMiVoz(dynamic).tuning.compRatio).toBeGreaterThan(tuneMiVoz(steady).tuning.compRatio);
  });

  it("una grabación bajita abre la puerta; una fuerte la cierra", () => {
    const quiet = tuneMiVoz(analyzeVoice(tone(400, 2, 0.02), SR)).tuning;
    const loud = tuneMiVoz(analyzeVoice(tone(400, 2, 0.9), SR)).tuning;
    expect(quiet.gateThreshold).toBeLessThan(loud.gateThreshold);
  });

  it("el ajuste siempre queda en rangos seguros", () => {
    for (const samples of [tone(60, 1, 0.99), tone(9000, 1, 0.99), tone(400, 1, 0.005)]) {
      const { tuning } = tuneMiVoz(analyzeVoice(samples, SR));
      expect(tuning.filterFreq).toBeGreaterThanOrEqual(50);
      expect(tuning.filterFreq).toBeLessThanOrEqual(160);
      expect(tuning.eqHigh).toBeLessThanOrEqual(8);
      expect(tuning.compRatio).toBeLessThanOrEqual(6);
      expect(tuning.deesser).toBeLessThanOrEqual(0.9);
      expect(tuning.gateThreshold).toBeGreaterThanOrEqual(-56);
    }
  });
});

describe("preset Mi Voz EAZY", () => {
  it("aparece junto a los demás sabores con la cadena completa encendida", () => {
    expect(VOCAL_FLAVORS.map((f) => f.name)).toContain("Mi Voz EAZY");
    const fx = vocalPreset(95, "mivoz");
    expect(fx.gate.on).toBe(true);
    expect(fx.filter.on).toBe(true);
    expect(fx.filter.type).toBe(1); // paso alto: corte de graves
    expect(fx.eq.on).toBe(true);
    expect(fx.deesser.on).toBe(true);
    expect(fx.compressor.on).toBe(true);
    expect(fx.autotune.on).toBe(true);
    expect(fx.delay.on).toBe(true);
    expect(fx.delay.division).toBe(0.75); // a tempo
    expect(fx.reverb.on).toBe(true);
  });

  it("aplica el ajuste personal guardado sobre el de fábrica", () => {
    const tuning = { ...MI_VOZ_DEFAULT, filterFreq: 120, eqHigh: 5.5, compRatio: 4.5, gateThreshold: -36 };
    const fx = vocalPreset(140, "mivoz", tuning);
    expect(fx.filter.freq).toBe(120);
    expect(fx.eq.high).toBe(5.5);
    expect(fx.compressor.ratio).toBe(4.5);
    expect(fx.gate.threshold).toBe(-36);
    // Sin ajuste guardado usa el de fábrica.
    expect(vocalPreset(140, "mivoz").filter.freq).toBe(MI_VOZ_DEFAULT.filterFreq);
  });
});

describe("persistencia del ajuste personal", () => {
  const memoryStorage = (): TuningStorage & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    };
  };

  it("guarda, lee y restablece", () => {
    const storage = memoryStorage();
    expect(loadMiVozTuning(storage)).toBeNull();
    const tuning = { ...MI_VOZ_DEFAULT, eqHigh: 4, source: "mi-voz.wav", savedAt: 123 };
    saveMiVozTuning(tuning, storage);
    expect(loadMiVozTuning(storage)).toEqual(tuning);
    clearMiVozTuning(storage);
    expect(loadMiVozTuning(storage)).toBeNull();
  });

  it("datos corruptos o extremos caen a valores seguros", () => {
    const storage = memoryStorage();
    storage.setItem("eazy-lab:mi-voz", "{no es json");
    expect(loadMiVozTuning(storage)).toBeNull();
    storage.setItem("eazy-lab:mi-voz", JSON.stringify({ eqHigh: 999, filterFreq: "alto" }));
    const loaded = loadMiVozTuning(storage)!;
    expect(loaded.eqHigh).toBe(8);
    expect(loaded.filterFreq).toBe(MI_VOZ_DEFAULT.filterFreq);
  });
});
