// «Analizar mi voz» (v0.7.2): análisis local de una grabación de referencia
// para ajustar «Mi Voz EAZY» a la voz del usuario. Todo corre en el
// navegador: el archivo no se sube a ningún servicio.
//
// Mide nivel (pico/RMS), balance por bandas (graves <250 Hz, medios
// 250 Hz–4 kHz, agudos 4–12 kHz), brillo (agudos vs medios) y dinámica
// aproximada (cresta pico/RMS y rango entre pasajes suaves y fuertes).
// Con eso propone corte de graves, EQ, compresión, puerta y de-esser.
import { MiVozTuning } from "../types";
import { MI_VOZ_DEFAULT } from "./index";

export interface VoiceAnalysis {
  durationSec: number;
  peakDb: number;
  rmsDb: number;
  /** Cresta: pico − RMS de los pasajes activos. Alta = voz muy dinámica. */
  crestDb: number;
  /** Rango dinámico aprox.: pasajes fuertes (p95) − suaves (p20), en dB. */
  dynamicRangeDb: number;
  /** Fracción de energía por banda (suman ~1). */
  lowRatio: number;
  midRatio: number;
  highRatio: number;
  /** Brillo: energía de agudos contra medios, en dB (más alto = más brillante). */
  brightnessDb: number;
  silent: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const toDb = (v: number) => 20 * Math.log10(Math.max(1e-9, v));

/** FFT radix-2 iterativa en sitio (re/im), tamaño potencia de 2. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cwr - im[i + k + len / 2] * cwi;
        const vi = re[i + k + len / 2] * cwi + im[i + k + len / 2] * cwr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const next = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr;
        cwr = next;
      }
    }
  }
}

/**
 * Analiza muestras mono. Pensado para voces: si la grabación trae beat,
 * el balance refleja la mezcla completa (se avisa en la interfaz).
 */
export function analyzeVoice(samples: ArrayLike<number>, sampleRate: number): VoiceAnalysis {
  const durationSec = samples.length / Math.max(1, sampleRate);
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
    sumSq += samples[i] * samples[i];
  }
  const rms = samples.length ? Math.sqrt(sumSq / samples.length) : 0;
  const silent = peak < 0.001 || rms < 0.0002;
  if (silent || samples.length < 256) {
    return {
      durationSec,
      peakDb: toDb(peak),
      rmsDb: toDb(rms),
      crestDb: 0,
      dynamicRangeDb: 0,
      lowRatio: 0,
      midRatio: 0,
      highRatio: 0,
      brightnessDb: -60,
      silent: true,
    };
  }

  // Dinámica: RMS por ventana de ~50 ms; activos = por encima de -50 dBFS.
  const frame = Math.max(256, Math.floor(sampleRate * 0.05));
  const frameDb: number[] = [];
  let activeSq = 0;
  let activeCount = 0;
  for (let start = 0; start + frame <= samples.length; start += frame) {
    let s = 0;
    for (let i = start; i < start + frame; i++) s += samples[i] * samples[i];
    const db = toDb(Math.sqrt(s / frame));
    if (db > -50) {
      frameDb.push(db);
      activeSq += s;
      activeCount += frame;
    }
  }
  const activeRms = activeCount ? Math.sqrt(activeSq / activeCount) : rms;
  frameDb.sort((a, b) => a - b);
  const pct = (p: number) => (frameDb.length ? frameDb[Math.min(frameDb.length - 1, Math.floor(p * frameDb.length))] : toDb(rms));
  const dynamicRangeDb = Math.max(0, pct(0.95) - pct(0.2));

  // Balance por bandas: FFT de 2048 con ventana Hann, salto de 1024,
  // solo ventanas con señal para que los silencios no pesen.
  const N = 2048;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let low = 0;
  let mid = 0;
  let high = 0;
  const binHz = sampleRate / N;
  for (let start = 0; start + N <= samples.length; start += N / 2) {
    let energy = 0;
    for (let i = 0; i < N; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
      re[i] = samples[start + i] * w;
      im[i] = 0;
      energy += samples[start + i] * samples[start + i];
    }
    if (energy / N < 1e-6) continue; // ventana casi muda
    fft(re, im);
    for (let bin = 1; bin < N / 2; bin++) {
      const freq = bin * binHz;
      if (freq > 12000) break;
      const power = re[bin] * re[bin] + im[bin] * im[bin];
      if (freq < 250) low += power;
      else if (freq < 4000) mid += power;
      else high += power;
    }
  }
  const total = low + mid + high;
  const lowRatio = total ? low / total : 0;
  const midRatio = total ? mid / total : 0;
  const highRatio = total ? high / total : 0;
  const brightnessDb = 10 * Math.log10(Math.max(1e-9, high) / Math.max(1e-9, mid));

  return {
    durationSec,
    peakDb: toDb(peak),
    rmsDb: toDb(activeRms),
    crestDb: Math.max(0, toDb(peak) - toDb(activeRms)),
    dynamicRangeDb,
    lowRatio,
    midRatio,
    highRatio,
    brightnessDb,
    silent: false,
  };
}

export interface MiVozResult {
  tuning: MiVozTuning;
  /** Qué se detectó, en español simple. */
  detected: string[];
  /** Qué se ajustó, en español simple. */
  adjusted: string[];
}

/**
 * Convierte el análisis en ajuste de «Mi Voz EAZY». Reglas simples y
 * acotadas: nunca valores extremos, aunque la referencia venga rara.
 */
export function tuneMiVoz(a: VoiceAnalysis, source?: string): MiVozResult {
  if (a.silent) {
    return {
      tuning: { ...MI_VOZ_DEFAULT, source, savedAt: Date.now() },
      detected: ["La grabación casi no trae señal (silencio o nivel muy bajo)."],
      adjusted: ["Dejé «Mi Voz EAZY» con el ajuste de fábrica. Prueba con una grabación donde se oiga la voz."],
    };
  }
  const detected: string[] = [];
  const adjusted: string[] = [];
  const t: MiVozTuning = { ...MI_VOZ_DEFAULT, source, savedAt: Date.now() };

  // Graves: mucha energía abajo = voz gruesa o micro pegado (efecto proximidad).
  if (a.lowRatio > 0.45) {
    t.filterFreq = 120;
    t.eqLow = -6;
    detected.push("Tu voz trae muchos graves, suena gruesa o grabada muy cerca del micro.");
    adjusted.push("Subí el corte de graves a 120 Hz y bajé los graves del EQ para que no tape el 808.");
  } else if (a.lowRatio > 0.3) {
    t.filterFreq = 100;
    t.eqLow = -4.5;
    detected.push("Tu voz trae graves con cuerpo, normal para trap/reguetón.");
    adjusted.push("Corte de graves en 100 Hz y graves del EQ un poco abajo.");
  } else if (a.lowRatio < 0.12) {
    t.filterFreq = 70;
    t.eqLow = -2;
    detected.push("Tu voz es ligera de graves, suena delgada.");
    adjusted.push("Corte de graves suave en 70 Hz para no adelgazarla más.");
  } else {
    detected.push("El balance de graves se oye sano.");
    adjusted.push("Corte de graves en 90 Hz, lo justo para limpiar ruido.");
  }

  // Brillo: agudos contra medios.
  if (a.brightnessDb > -10) {
    t.eqHigh = 0.5;
    t.deesser = 0.75;
    t.eqMid = 1;
    detected.push("Tu voz ya es brillante, con eses marcadas.");
    adjusted.push("Casi no añadí agudos y subí el de-esser para domar las eses.");
  } else if (a.brightnessDb > -16) {
    t.eqHigh = 2;
    t.deesser = 0.6;
    detected.push("Tu voz tiene brillo normal.");
    adjusted.push("Un toque de agudos (+2 dB) para que corte sobre el beat.");
  } else if (a.brightnessDb > -24) {
    t.eqHigh = 4;
    t.deesser = 0.5;
    t.eqMid = 2;
    detected.push("Tu voz suena un poco opaca, le falta aire arriba.");
    adjusted.push("Subí agudos a +4 dB y presencia en medios para abrirla.");
  } else {
    t.eqHigh = 5.5;
    t.deesser = 0.4;
    t.eqMid = 2.5;
    detected.push("Tu voz suena opaca, como grabada lejos o con micro sencillo.");
    adjusted.push("Brillo fuerte (+5.5 dB) y más presencia para que se entienda cada palabra.");
  }

  // Dinámica: cresta alta = picos que se escapan; baja = ya viene aplastada.
  if (a.crestDb > 15 || a.dynamicRangeDb > 18) {
    t.compThreshold = -22;
    t.compRatio = 4.5;
    detected.push("Grabas con mucha dinámica: partes suaves y gritos que se escapan.");
    adjusted.push("Compresión más firme (umbral -22 dB, ratio 4.5) para emparejar la voz.");
  } else if (a.crestDb < 8) {
    t.compThreshold = -14;
    t.compRatio = 2;
    detected.push("Tu voz ya viene pareja, casi sin picos.");
    adjusted.push("Compresión suave (umbral -14 dB, ratio 2) para no aplastarla.");
  } else {
    t.compThreshold = -19;
    t.compRatio = 3.5;
    detected.push("Tu dinámica es la típica de una toma vocal.");
    adjusted.push("Compresión de género (umbral -19 dB, ratio 3.5).");
  }

  // Nivel y puerta: grabación bajita = puerta más abierta; fuerte = más cerrada.
  if (a.rmsDb < -26) {
    t.gateThreshold = -52;
    t.compThreshold = clamp(t.compThreshold - 3, -30, -8);
    detected.push("La grabación viene bajita de nivel.");
    adjusted.push("Puerta más abierta para no cortar palabras suaves. Sube la ganancia al grabar si puedes.");
  } else if (a.rmsDb > -13) {
    t.gateThreshold = -36;
    detected.push("La grabación viene fuerte, con buen nivel.");
    adjusted.push("Puerta en -36 dB para limpiar respiros y ruido entre frases.");
  } else {
    t.gateThreshold = -44;
    detected.push("El nivel de grabación está en su punto.");
    adjusted.push("Puerta en -44 dB, limpia sin comerse las palabras.");
  }

  // Acotar todo a rangos seguros de la cadena.
  t.filterFreq = clamp(Math.round(t.filterFreq), 50, 160);
  t.eqLow = clamp(t.eqLow, -9, 3);
  t.eqMid = clamp(t.eqMid, -3, 6);
  t.eqHigh = clamp(t.eqHigh, -3, 8);
  t.compThreshold = clamp(t.compThreshold, -30, -8);
  t.compRatio = clamp(t.compRatio, 1.5, 6);
  t.gateThreshold = clamp(t.gateThreshold, -56, -30);
  t.deesser = clamp(t.deesser, 0.2, 0.9);
  return { tuning: t, detected, adjusted };
}

// --- Persistencia en el dispositivo (localStorage, fuera de los proyectos) ---

export const MI_VOZ_KEY = "eazy-lab:mi-voz";

export interface TuningStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultStorage = (): TuningStorage | null =>
  typeof localStorage !== "undefined" ? localStorage : null;

const num = (v: unknown, fallback: number, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;

/** Lee el ajuste guardado; cualquier dato raro cae al de fábrica. */
export function loadMiVozTuning(storage: TuningStorage | null = defaultStorage()): MiVozTuning | null {
  try {
    const raw = storage?.getItem(MI_VOZ_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<MiVozTuning>;
    return {
      filterFreq: num(p.filterFreq, MI_VOZ_DEFAULT.filterFreq, 50, 160),
      eqLow: num(p.eqLow, MI_VOZ_DEFAULT.eqLow, -9, 3),
      eqMid: num(p.eqMid, MI_VOZ_DEFAULT.eqMid, -3, 6),
      eqHigh: num(p.eqHigh, MI_VOZ_DEFAULT.eqHigh, -3, 8),
      compThreshold: num(p.compThreshold, MI_VOZ_DEFAULT.compThreshold, -30, -8),
      compRatio: num(p.compRatio, MI_VOZ_DEFAULT.compRatio, 1.5, 6),
      gateThreshold: num(p.gateThreshold, MI_VOZ_DEFAULT.gateThreshold, -56, -30),
      deesser: num(p.deesser, MI_VOZ_DEFAULT.deesser, 0.2, 0.9),
      source: typeof p.source === "string" ? p.source.slice(0, 120) : undefined,
      savedAt: typeof p.savedAt === "number" ? p.savedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveMiVozTuning(tuning: MiVozTuning, storage: TuningStorage | null = defaultStorage()) {
  try {
    storage?.setItem(MI_VOZ_KEY, JSON.stringify(tuning));
  } catch {
    // Sin almacenamiento (modo privado): el ajuste vive en la pista igual.
  }
}

export function clearMiVozTuning(storage: TuningStorage | null = defaultStorage()) {
  try {
    storage?.removeItem(MI_VOZ_KEY);
  } catch {
    // nada que limpiar
  }
}
