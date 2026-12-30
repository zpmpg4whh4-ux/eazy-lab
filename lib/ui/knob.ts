// Lógica pura de las perillas (knobs) de FX y synth: rango, paso y ángulo.
// Separada del componente para poder probarla sin DOM.

export const KNOB_SWEEP = 270; // grados de giro útil, como en un plugin
export const KNOB_START = -135; // ángulo del valor mínimo (0 = arriba)

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Ajusta al paso y recorta al rango, sin arrastrar errores de coma flotante. */
export function snapValue(value: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(value)) return min;
  const snapped = step > 0 ? min + Math.round((value - min) / step) * step : value;
  const decimals = Math.min(6, Math.max(0, -Math.floor(Math.log10(step || 1))));
  return clamp(Number(snapped.toFixed(decimals)), min, max);
}

/** 0..1 dentro del rango. */
export const valueRatio = (value: number, min: number, max: number) =>
  max <= min ? 0 : clamp((value - min) / (max - min), 0, 1);

/** Ángulo del indicador para un valor. */
export const valueAngle = (value: number, min: number, max: number) =>
  KNOB_START + valueRatio(value, min, max) * KNOB_SWEEP;

/**
 * Arrastre vertical: `pixels` hacia arriba suben el valor.
 * Un recorrido completo (min→max) son 160 px; con Shift, precisión fina (×10).
 */
export function dragValue(start: number, pixelsUp: number, min: number, max: number, step: number, fine = false): number {
  const range = max - min;
  const delta = (pixelsUp / (fine ? 1600 : 160)) * range;
  return snapValue(start + delta, min, max, step);
}

/** Teclado: flechas = un paso (×10 con Shift), RePág/AvPág = 10 pasos, Inicio/Fin = extremos. */
export function keyValue(key: string, value: number, min: number, max: number, step: number, shift = false): number | null {
  const unit = step > 0 ? step : (max - min) / 100;
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      return snapValue(value + unit * (shift ? 10 : 1), min, max, step);
    case "ArrowDown":
    case "ArrowLeft":
      return snapValue(value - unit * (shift ? 10 : 1), min, max, step);
    case "PageUp":
      return snapValue(value + unit * 10, min, max, step);
    case "PageDown":
      return snapValue(value - unit * 10, min, max, step);
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return null;
  }
}
