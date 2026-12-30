// Respaldo de proyecto en un solo archivo .eazylab (JSON):
// el proyecto completo + sus archivos de audio en base64.
// Al importar siempre nace un proyecto nuevo: nunca pisa el actual.
import { Asset, Project, SCHEMA_VERSION, uid } from "../types";
import { LIMITS, validateProject } from "./validate";

export const BACKUP_FORMAT = "eazy-lab-backup";
export const BACKUP_VERSION = 1;

interface BackupAsset {
  id: string;
  name: string;
  mime: string;
  duration: number;
  peaks: number[];
  createdAt: number;
  data: string; // base64
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  project: Project;
  assets: BackupAsset[];
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function makeBackup(project: Project, assets: Asset[]): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    project,
    assets: assets.map((a) => ({
      id: a.id,
      name: a.name,
      mime: a.mime,
      duration: a.duration,
      peaks: [...a.peaks],
      createdAt: a.createdAt,
      data: bytesToBase64(new Uint8Array(a.data)),
    })),
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Valida y prepara un respaldo importado: proyecto con id nuevo y assets
 * con ids nuevos (remapeados en clips y samples), listo para guardar.
 * Lanza Error con mensaje claro si el archivo no es un respaldo válido.
 */
export function parseBackup(text: string): { project: Project; assets: Asset[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("El archivo no es un respaldo .eazylab válido (no es JSON).");
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) throw new Error("El archivo no es un respaldo de EAZY LAB.");
  if (typeof raw.version !== "number" || raw.version > BACKUP_VERSION)
    throw new Error("Este respaldo es de una versión más nueva de EAZY LAB.");
  const p = raw.project;
  if (!isRecord(p) || typeof p.name !== "string" || !Array.isArray(p.tracks) || !Array.isArray(p.clips))
    throw new Error("El respaldo está dañado: falta el proyecto.");
  if (typeof p.schema === "number" && p.schema > SCHEMA_VERSION)
    throw new Error("Este proyecto es de una versión más nueva de EAZY LAB.");
  if (!Array.isArray(raw.assets)) throw new Error("El respaldo está dañado: faltan los audios.");
  if (raw.assets.length > LIMITS.assets) throw new Error(`El respaldo trae más de ${LIMITS.assets} audios.`);

  const idMap = new Map<string, string>();
  const assets: Asset[] = [];
  for (const entry of raw.assets as unknown[]) {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.data !== "string" || typeof entry.name !== "string")
      throw new Error("El respaldo está dañado: un audio no es válido.");
    if (entry.data.length > 64 * 1024 * 1024)
      throw new Error("El respaldo está dañado: un audio es demasiado grande.");
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(entry.data);
    } catch {
      throw new Error(`El respaldo está dañado: el audio "${entry.name}" no se pudo leer.`);
    }
    const id = uid();
    idMap.set(entry.id, id);
    assets.push({
      id,
      name: entry.name,
      mime: typeof entry.mime === "string" ? entry.mime : "audio/wav",
      duration: typeof entry.duration === "number" && Number.isFinite(entry.duration) ? Math.max(0, Math.min(LIMITS.durationSec, entry.duration)) : 0,
      peaks: Float32Array.from(
        Array.isArray(entry.peaks)
          ? (entry.peaks as unknown[]).slice(0, 100000).map((v) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0))
          : [],
      ),
      createdAt: typeof entry.createdAt === "number" ? entry.createdAt : Date.now(),
      data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    });
  }

  const remap = (id: string) => idMap.get(id) ?? id;
  // Validación completa: un respaldo mal formado (sin tonalidad, sin loop,
  // parámetros imposibles…) se sanea o da error claro; nunca tumba el estudio.
  const project = validateProject({
    ...(p as unknown as Project),
    id: uid(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    clips: (p.clips as Project["clips"]).map((c) => ({ ...c, assetId: remap(c.assetId) })),
    tracks: (p.tracks as Project["tracks"]).map((t) => ({
      ...t,
      kit: t.kit
        ? Object.fromEntries(
            Object.entries(t.kit).map(([sound, pad]) => [
              sound,
              pad.sampleAssetId ? { ...pad, sampleAssetId: remap(pad.sampleAssetId) } : pad,
            ]),
          )
        : t.kit,
    })) as Project["tracks"],
  });
  return { project, assets };
}
