// Limitador «Pegada EAZY»: recorte suave con techo de -1 dBFS.
// La misma curva se usa en vivo (WaveShaper) y al normalizar la exportación.
export const LIMITER_CEILING = Math.pow(10, -1 / 20); // ≈ 0.891

/** Recorte suave: lineal hasta 0.7·techo y tangente hiperbólica después. */
export function softClip(x: number, ceiling = LIMITER_CEILING): number {
  const knee = ceiling * 0.7;
  const ax = Math.abs(x);
  if (ax <= knee) return x;
  const over = (ax - knee) / (ceiling - knee);
  return Math.sign(x) * (knee + (ceiling - knee) * Math.tanh(over));
}

export function softClipCurve(points = 1024, ceiling = LIMITER_CEILING): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    // El WaveShaper mapea [-1,1]; escalamos para que el techo sea el de salida.
    curve[i] = softClip(x * 1.4, ceiling);
  }
  return curve;
}

export const peakOf = (channels: Float32Array[]): number => {
  let peak = 0;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
  return peak;
};

/**
 * Normaliza al exportar: sube o baja la mezcla para que el pico quede
 * en el techo (-1 dBFS). Silencio o pico ya correcto: no toca nada.
 */
export function normalizeChannels(channels: Float32Array[], ceiling = LIMITER_CEILING): { channels: Float32Array[]; gain: number; peak: number } {
  const peak = peakOf(channels);
  if (peak <= 0.0001) return { channels, gain: 1, peak };
  const gain = ceiling / peak;
  if (Math.abs(gain - 1) < 0.001) return { channels, gain: 1, peak };
  return {
    channels: channels.map((ch) => {
      const out = new Float32Array(ch.length);
      for (let i = 0; i < ch.length; i++) out[i] = ch[i] * gain;
      return out;
    }),
    gain,
    peak: ceiling,
  };
}
