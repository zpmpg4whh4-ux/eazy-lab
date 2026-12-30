// Archivos de audio: se guardan sus bytes (no URLs temporales) en IndexedDB.
import { db } from "../db/db";
import { Asset, PEAKS_PER_SECOND, uid } from "../types";
import { encodeWav } from "./wav";
import { engine } from "./engine";

function computePeaks(buffer: AudioBuffer) {
  const size = Math.max(1, Math.floor(buffer.sampleRate / PEAKS_PER_SECOND));
  const peaks = new Float32Array(Math.ceil(buffer.length / size));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const w = (i / size) | 0;
      const v = Math.abs(d[i]);
      if (v > peaks[w]) peaks[w] = v;
    }
  }
  return peaks;
}

// Picos en memoria para dibujar sin consultar la base en cada render.
export const peaksCache = new Map<string, { peaks: Float32Array; duration: number }>();

/**
 * Libera de memoria los buffers y picos de los assets que el proyecto abierto
 * ya no usa. Los archivos siguen en IndexedDB y se vuelven a decodificar si
 * se reabre ese proyecto; esto solo evita acumular audio en RAM (clave en iPhone).
 */
export function releaseUnusedAssets(keepIds: string[]) {
  const keep = new Set(keepIds);
  engine.releaseBuffersExcept(keep);
  for (const id of peaksCache.keys()) if (!keep.has(id)) peaksCache.delete(id);
}

function register(asset: Asset, buffer: AudioBuffer) {
  engine.setBuffer(asset.id, buffer);
  peaksCache.set(asset.id, { peaks: asset.peaks, duration: asset.duration });
}

export async function createAsset(file: Blob, name: string): Promise<Asset> {
  const ctx = await engine.init();
  const data = await file.arrayBuffer();
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(data.slice(0)); // decode "consume" el ArrayBuffer
  } catch {
    throw new Error(`No se pudo leer "${name}". Este navegador no admite el formato o el archivo está dañado.`);
  }
  const asset: Asset = { id: uid(), name, data, mime: file.type, duration: buffer.duration, peaks: computePeaks(buffer), createdAt: Date.now() };
  await db.assets.add(asset);
  register(asset, buffer);
  return asset;
}

/** Decodifica los archivos que usa un proyecto. Devuelve cuántos no se pudieron recuperar. */
export async function loadAssets(assetIds: string[]): Promise<number> {
  const pending = [...new Set(assetIds)].filter((id) => !engine.getBuffer(id));
  if (!pending.length) return 0;
  // Un OfflineAudioContext decodifica sin necesitar un gesto del usuario.
  const decoder = new OfflineAudioContext(2, 1, 44100);
  let failed = 0;
  for (const id of pending) {
    try {
      const asset = await db.assets.get(id);
      if (!asset) throw new Error("missing");
      register(asset, await decoder.decodeAudioData(asset.data.slice(0)));
    } catch {
      failed++;
    }
  }
  return failed;
}

/** Guarda audio generado en la app (p. ej. un clip estirado) como asset WAV. */
export async function createAssetFromChannels(channels: Float32Array[], sampleRate: number, name: string): Promise<Asset> {
  const blob = new Blob([encodeWav(channels, sampleRate)], { type: "audio/wav" });
  return createAsset(blob, name);
}
