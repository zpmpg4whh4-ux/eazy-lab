// Fundidos (fades) de clip: envolvente de ganancia lineal.
// Puro y probado; lo usan igual la reproducción y la exportación.

/** Factor 0..1 del fundido en el segundo `t` dentro del clip. */
export function fadeFactor(duration: number, fadeIn: number, fadeOut: number, t: number): number {
  let f = 1;
  if (fadeIn > 0) f = Math.min(f, Math.max(0, t / fadeIn));
  if (fadeOut > 0) f = Math.min(f, Math.max(0, (duration - t) / fadeOut));
  return f;
}

export interface FadeClip {
  duration: number;
  gain: number;
  fadeIn?: number;
  fadeOut?: number;
}

/**
 * Programa la ganancia de un fragmento del clip que empieza en `at`
 * (tiempo del contexto), dura `duration` segundos y arranca `elapsed`
 * segundos dentro del clip (p. ej. al reproducir desde la mitad).
 */
export function applyClipGain(param: AudioParam, at: number, duration: number, clip: FadeClip, elapsed: number) {
  const fadeIn = Math.max(0, clip.fadeIn ?? 0);
  const fadeOut = Math.max(0, clip.fadeOut ?? 0);
  const end = at + duration;
  param.setValueAtTime(clip.gain * fadeFactor(clip.duration, fadeIn, fadeOut, elapsed), at);
  const points: [number, number][] = [];
  if (fadeIn > elapsed) points.push([at + (fadeIn - elapsed), clip.gain * fadeFactor(clip.duration, fadeIn, fadeOut, fadeIn)]);
  const outStart = clip.duration - fadeOut;
  if (fadeOut > 0 && outStart > elapsed) points.push([at + (outStart - elapsed), clip.gain * fadeFactor(clip.duration, fadeIn, fadeOut, outStart)]);
  points.push([end, clip.gain * fadeFactor(clip.duration, fadeIn, fadeOut, elapsed + duration)]);
  for (const [t, v] of points) if (t > at && t <= end + 1e-9) param.linearRampToValueAtTime(v, Math.min(t, end));
}
