// Comunidad EAZY LAB: proyectos compartidos vía Supabase REST (fetch, sin SDK).
// Cada publicación es el respaldo .eazylab completo (proyecto + audios en
// base64) guardado como jsonb. Al abrirlo se valida con el mismo validador
// del respaldo local y nace como proyecto nuevo: nunca pisa nada.
import { BackupFile, parseBackup } from "../audio/backup";
import { Project } from "../types";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

export const MAX_COMMUNITY_BYTES = 8 * 1024 * 1024; // 8 MB por proyecto publicado
export const MAX_TITLE_LENGTH = 80;
export const MAX_ARTIST_LENGTH = 40;
/** Tope en cliente: publicaciones por día desde este dispositivo. */
export const MAX_PUBLISH_PER_DAY = 5;
const PUBLISH_LOG = "eazy-lab:publish-log";

export function publishQuotaLeft(now = Date.now()): number {
  try {
    const log = JSON.parse(localStorage.getItem(PUBLISH_LOG) ?? "[]") as number[];
    const today = log.filter((t) => now - t < 24 * 60 * 60 * 1000);
    return Math.max(0, MAX_PUBLISH_PER_DAY - today.length);
  } catch {
    return MAX_PUBLISH_PER_DAY;
  }
}

function recordPublish(now = Date.now()) {
  try {
    const log = (JSON.parse(localStorage.getItem(PUBLISH_LOG) ?? "[]") as number[]).filter((t) => now - t < 24 * 60 * 60 * 1000);
    localStorage.setItem(PUBLISH_LOG, JSON.stringify([...log, now]));
  } catch {
    /* sin almacenamiento: el límite del servidor sigue protegiendo */
  }
}

export interface CommunityConfig {
  url: string;
  anonKey: string;
}

export const communityConfig = (): CommunityConfig => ({ url: SUPABASE_URL.trim(), anonKey: SUPABASE_ANON_KEY.trim() });

export function isCommunityConfigured(config: CommunityConfig = communityConfig()): boolean {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url.trim()) && config.anonKey.trim().length >= 20;
}

export interface CommunityProject {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  sizeBytes: number;
  createdAt: string;
}

export interface PublishRow {
  title: string;
  artist: string;
  bpm: number;
  musical_key: string;
  payload: BackupFile;
  size_bytes: number;
}

const clean = (v: string) => v.replace(/\s+/g, " ").trim();

export function validatePublishInput(title: string, artist: string): { title: string; artist: string } {
  const t = clean(title);
  const a = clean(artist);
  if (!t) throw new Error("El proyecto necesita un nombre para publicarse.");
  if (t.length > MAX_TITLE_LENGTH) throw new Error(`El nombre es demasiado largo (máx. ${MAX_TITLE_LENGTH} caracteres).`);
  if (!a) throw new Error("Escribe tu nombre de artista para publicar.");
  if (a.length > MAX_ARTIST_LENGTH) throw new Error(`El nombre de artista es demasiado largo (máx. ${MAX_ARTIST_LENGTH} caracteres).`);
  return { title: t, artist: a };
}

export const backupBytes = (backup: BackupFile): number => new TextEncoder().encode(JSON.stringify(backup)).length;

/** Arma la fila a insertar en Supabase, validando tamaño y metadatos. */
export function buildPublishRow(project: Project, artist: string, backup: BackupFile): PublishRow {
  const { title, artist: cleanArtist } = validatePublishInput(project.name, artist);
  // El respaldo debe corresponder al proyecto que se publica.
  if (backup.project?.id !== project.id) throw new Error("El respaldo no corresponde a este proyecto.");
  const size = backupBytes(backup);
  if (size > MAX_COMMUNITY_BYTES)
    throw new Error(
      `El proyecto pesa ${(size / 1024 / 1024).toFixed(1)} MB y el límite de la comunidad es ${MAX_COMMUNITY_BYTES / 1024 / 1024} MB. Borra audios largos o publícalo como respaldo local.`,
    );
  return {
    title,
    artist: cleanArtist,
    bpm: Math.round(Math.min(300, Math.max(40, project.bpm || 120))),
    musical_key: clean(project.key || "C menor").slice(0, 20),
    payload: backup,
    size_bytes: size,
  };
}

/** Mapea una fila cruda de Supabase; devuelve null si no es válida. */
export function mapCommunityRow(raw: unknown): CommunityProject | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.title !== "string" || typeof r.artist !== "string") return null;
  return {
    id: r.id,
    title: r.title.slice(0, MAX_TITLE_LENGTH),
    artist: r.artist.slice(0, MAX_ARTIST_LENGTH),
    bpm: typeof r.bpm === "number" ? r.bpm : 0,
    musicalKey: typeof r.musical_key === "string" ? r.musical_key : "",
    sizeBytes: typeof r.size_bytes === "number" ? r.size_bytes : 0,
    createdAt: typeof r.created_at === "string" ? r.created_at : "",
  };
}

/** Valida el payload descargado con el validador del respaldo .eazylab. */
export function parseCommunityPayload(payload: unknown): ReturnType<typeof parseBackup> {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload ?? null);
  if (new TextEncoder().encode(text).length > MAX_COMMUNITY_BYTES)
    throw new Error("Ese proyecto de la comunidad es demasiado grande para abrirlo aquí.");
  return parseBackup(text);
}

type FetchFn = typeof fetch;

const headers = (config: CommunityConfig) => ({
  apikey: config.anonKey,
  Authorization: `Bearer ${config.anonKey}`,
  "Content-Type": "application/json",
});

async function request(config: CommunityConfig, path: string, init: RequestInit, fetchFn: FetchFn): Promise<unknown> {
  if (!isCommunityConfigured(config)) throw new Error("La comunidad todavía no está conectada.");
  let res: Response;
  try {
    res = await fetchFn(`${config.url.replace(/\/$/, "")}/rest/v1/${path}`, { ...init, headers: { ...headers(config), ...(init.headers ?? {}) } });
  } catch {
    throw new Error("No se pudo conectar con la comunidad. Revisa tu conexión e inténtalo de nuevo.");
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      res.status === 413 || /payload|too large/i.test(detail)
        ? "El proyecto es demasiado grande para la comunidad."
        : `La comunidad respondió con un error (${res.status}). Inténtalo de nuevo en un rato.`,
    );
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

export async function listCommunityProjects(
  config: CommunityConfig = communityConfig(),
  fetchFn: FetchFn = fetch,
  limit = 50,
): Promise<CommunityProject[]> {
  const data = await request(
    config,
    `community_projects?select=id,title,artist,bpm,musical_key,size_bytes,created_at&order=created_at.desc&limit=${Math.min(100, Math.max(1, limit))}`,
    { method: "GET" },
    fetchFn,
  );
  return Array.isArray(data) ? data.map(mapCommunityRow).filter((p): p is CommunityProject => p !== null) : [];
}

export async function publishCommunityProject(
  row: PublishRow,
  config: CommunityConfig = communityConfig(),
  fetchFn: FetchFn = fetch,
): Promise<CommunityProject | null> {
  if (typeof localStorage !== "undefined" && publishQuotaLeft() <= 0)
    throw new Error(`Ya publicaste ${MAX_PUBLISH_PER_DAY} proyectos hoy desde este dispositivo. Vuelve mañana.`);
  const data = await request(config, "community_projects", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(row),
  }, fetchFn);
  if (typeof localStorage !== "undefined") recordPublish();
  return Array.isArray(data) ? mapCommunityRow(data[0]) : null;
}

export async function fetchCommunityPayload(
  id: string,
  config: CommunityConfig = communityConfig(),
  fetchFn: FetchFn = fetch,
): Promise<ReturnType<typeof parseBackup>> {
  const data = await request(config, `community_projects?id=eq.${encodeURIComponent(id)}&select=payload&limit=1`, { method: "GET" }, fetchFn);
  const payload = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined)?.payload : undefined;
  if (payload === undefined) throw new Error("Ese proyecto ya no está en la comunidad.");
  return parseCommunityPayload(payload);
}
