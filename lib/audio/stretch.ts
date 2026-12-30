// Estirado de audio sin cambiar el tono (WSOLA simplificado):
// se copian granos con ventana Hann buscando, en cada salto, el punto de
// la señal original que mejor empata con lo ya escrito (correlación).
// Puro (sin Web Audio): se prueba con señales sintéticas.

export interface StretchOptions {
  windowSize?: number; // muestras por grano (def. 2048 ≈ 46 ms a 44.1 kHz)
  tolerance?: number; // búsqueda de empalme ± muestras (def. windowSize/2)
}

/**
 * Estira `channels` por `ratio` (>1 = más largo/lento, <1 = más corto).
 * Devuelve canales nuevos de longitud ≈ entrada × ratio.
 */
export function timeStretch(channels: Float32Array[], ratio: number, options: StretchOptions = {}): Float32Array[] {
  if (!channels.length || !(ratio > 0)) return channels.map((c) => c.slice());
  const W = options.windowSize ?? 2048;
  const tol = options.tolerance ?? Math.floor(W / 2);
  const hopOut = Math.floor(W / 4);
  const inLen = channels[0].length;
  const outLen = Math.max(1, Math.round(inLen * ratio));
  const out = channels.map(() => new Float32Array(outLen + W));
  const norm = new Float32Array(outLen + W);
  const hann = new Float32Array(W);
  for (let i = 0; i < W; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (W - 1));

  // Mono de referencia para buscar empalmes.
  const ref = channels[0];

  let outPos = 0;
  let inPos = 0;
  while (outPos < outLen) {
    let start = Math.round(inPos);
    if (outPos > 0 && tol > 0) {
      // Busca el desplazamiento que mejor continúa la señal ya escrita:
      // compara el solape (últimos W-hopOut de salida) con candidatos.
      const overlap = W - hopOut;
      const compare = Math.min(overlap, 512);
      let best = -Infinity;
      let bestDelta = 0;
      for (let delta = -tol; delta <= tol; delta += 4) {
        const cand = start + delta;
        if (cand < 0 || cand + compare > inLen) continue;
        let corr = 0;
        for (let i = 0; i < compare; i++) {
          const written = norm[outPos + i] > 0 ? out[0][outPos + i] / norm[outPos + i] : 0;
          corr += written * ref[cand + i];
        }
        if (corr > best) {
          best = corr;
          bestDelta = delta;
        }
      }
      start += bestDelta;
    }
    start = Math.max(0, Math.min(inLen - 1, start));
    for (let c = 0; c < channels.length; c++) {
      const src = channels[c];
      const dst = out[c];
      const limit = Math.min(W, inLen - start, dst.length - outPos);
      for (let i = 0; i < limit; i++) dst[outPos + i] += src[start + i] * hann[i];
    }
    const limit = Math.min(W, inLen - start, norm.length - outPos);
    for (let i = 0; i < limit; i++) norm[outPos + i] += hann[i];
    outPos += hopOut;
    inPos += hopOut / ratio;
    if (inPos >= inLen) break;
  }

  return out.map((dst) => {
    const result = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) result[i] = norm[i] > 1e-6 ? dst[i] / norm[i] : 0;
    return result;
  });
}
