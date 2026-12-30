import { describe, expect, it } from "vitest";
import { dragValue, keyValue, snapValue, valueAngle, valueRatio } from "../lib/ui/knob";

describe("perillas (knobs)", () => {
  it("ajusta al paso sin errores de coma flotante y recorta al rango", () => {
    expect(snapValue(0.473684, 0, 2, 0.01)).toBe(0.47);
    expect(snapValue(99, -1, 1, 0.05)).toBe(1);
    expect(snapValue(-99, -1, 1, 0.05)).toBe(-1);
    expect(snapValue(440.4, 60, 16000, 10)).toBe(440);
    expect(snapValue(Number.NaN, 0, 1, 0.01)).toBe(0);
  });

  it("el ángulo recorre 270° de mínimo a máximo", () => {
    expect(valueAngle(0, 0, 1)).toBe(-135);
    expect(valueAngle(0.5, 0, 1)).toBe(0);
    expect(valueAngle(1, 0, 1)).toBe(135);
    expect(valueRatio(5, 0, 10)).toBe(0.5);
  });

  it("el arrastre vertical sube y baja, y Shift afina", () => {
    expect(dragValue(0, 160, 0, 1, 0.01)).toBe(1);
    expect(dragValue(0.5, -80, 0, 1, 0.01)).toBe(0);
    expect(dragValue(0.5, 16, 0, 1, 0.01, true)).toBe(0.51);
    expect(dragValue(0, 16, -12, 12, 0.5)).toBe(2.5);
  });

  it("el teclado mueve por pasos y llega a los extremos", () => {
    expect(keyValue("ArrowUp", 0.5, 0, 1, 0.01)).toBe(0.51);
    expect(keyValue("ArrowDown", 0.5, 0, 1, 0.01, true)).toBe(0.4);
    expect(keyValue("PageUp", 0.5, 0, 1, 0.01)).toBe(0.6);
    expect(keyValue("Home", 0.5, 0, 1, 0.01)).toBe(0);
    expect(keyValue("End", 0.5, 0, 1, 0.01)).toBe(1);
    expect(keyValue("a", 0.5, 0, 1, 0.01)).toBeNull();
  });
});
