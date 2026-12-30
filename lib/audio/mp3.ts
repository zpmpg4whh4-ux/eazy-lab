// Exportación MP3 con lamejs (LGPL-3.0, dependencia local: funciona
// sin conexión y no carga nada de CDN). Se importa bajo demanda para no
// engordar la carga inicial de la PWA.

const toInt16 = (samples: Float32Array) => {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
};

let encoderModule: Promise<typeof import("@breezystack/lamejs")> | null = null;
const loadEncoder = () => (encoderModule ??= import("@breezystack/lamejs"));

/** Precarga el encoder (al abrir la app) para que el MP3 funcione sin conexión. */
export function preloadMp3(): void {
  loadEncoder().catch(() => {
    encoderModule = null;
  });
}

/** Codifica canales float a MP3 (192 kbps por defecto). */
export async function encodeMp3(channels: Float32Array[], sampleRate: number, kbps = 192): Promise<Blob> {
  let Mp3Encoder: typeof import("@breezystack/lamejs").Mp3Encoder;
  try {
    ({ Mp3Encoder } = await loadEncoder());
  } catch {
    encoderModule = null;
    throw new Error("No se pudo cargar el codificador MP3 (¿sin conexión en la primera visita?). Conéctate una vez, recarga la app y vuelve a exportar; el WAV sí funciona.");
  }
  const left = toInt16(channels[0]);
  const right = toInt16(channels[1] ?? channels[0]);
  const encoder = new Mp3Encoder(2, sampleRate, kbps);
  const parts: Uint8Array[] = [];
  const BLOCK = 1152; // muestras por frame MP3
  for (let i = 0; i < left.length; i += BLOCK) {
    const data = encoder.encodeBuffer(left.subarray(i, i + BLOCK), right.subarray(i, i + BLOCK));
    if (data.length) parts.push(data);
  }
  const end = encoder.flush();
  if (end.length) parts.push(end);
  return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
}
