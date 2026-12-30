import { describe, expect, it } from "vitest";
import { engine } from "../lib/audio/engine";
import { formatFxValue } from "../lib/effects";

describe("formato de valores FX", () => {
  it("redondea el tiempo de delay calculado por BPM a los decimales del paso", () => {
    expect(formatFxValue(0.47368421052631576, 0.01)).toBe("0.47");
  });
  it("respeta pasos enteros, medios y milésimas", () => {
    expect(formatFxValue(440.4, 10)).toBe("440");
    expect(formatFxValue(-3, 0.5)).toBe("-3.0");
    expect(formatFxValue(0.003, 0.005)).toBe("0.003");
  });
});

describe("liberación de buffers al cambiar de proyecto", () => {
  it("suelta los buffers que el proyecto abierto no usa y conserva los suyos", () => {
    const fake = {} as AudioBuffer;
    engine.setBuffer("del-proyecto", fake);
    engine.setBuffer("de-otro-proyecto", fake);
    engine.releaseBuffersExcept(new Set(["del-proyecto"]));
    expect(engine.getBuffer("del-proyecto")).toBe(fake);
    expect(engine.getBuffer("de-otro-proyecto")).toBeUndefined();
  });
});
