import { describe, expect, it, vi } from "vitest";
import { makeBackup } from "../lib/audio/backup";
import {
  buildPublishRow,
  fetchCommunityPayload,
  isCommunityConfigured,
  listCommunityProjects,
  mapCommunityRow,
  MAX_COMMUNITY_BYTES,
  parseCommunityPayload,
  publishCommunityProject,
  validatePublishInput,
} from "../lib/community/community";
import { newProject } from "../lib/types";

const config = { url: "https://abc123.supabase.co", anonKey: "anon-key-de-prueba-1234567890" };
const project = { ...newProject("Mi beat"), bpm: 95, key: "F menor" };
const backup = makeBackup(project, []);

describe("comunidad Supabase", () => {
  it("sin claves no está configurada y con claves válidas sí", () => {
    expect(isCommunityConfigured({ url: "", anonKey: "" })).toBe(false);
    expect(isCommunityConfigured({ url: "https://ejemplo.com", anonKey: config.anonKey })).toBe(false);
    expect(isCommunityConfigured(config)).toBe(true);
  });

  it("valida título y artista", () => {
    expect(validatePublishInput("  Mi   beat ", " eazy ")).toEqual({ title: "Mi beat", artist: "eazy" });
    expect(() => validatePublishInput("", "eazy")).toThrow(/nombre/);
    expect(() => validatePublishInput("Beat", "")).toThrow(/artista/);
    expect(() => validatePublishInput("x".repeat(81), "eazy")).toThrow(/largo/);
    expect(() => validatePublishInput("Beat", "x".repeat(41))).toThrow(/largo/);
  });

  it("arma la fila de publicación con metadatos y tamaño", () => {
    const row = buildPublishRow(project, "eazy", backup);
    expect(row).toMatchObject({ title: "Mi beat", artist: "eazy", bpm: 95, musical_key: "F menor" });
    expect(row.size_bytes).toBeGreaterThan(0);
    expect(row.payload.format).toBe("eazy-lab-backup");
    expect(() => buildPublishRow({ ...project, id: "otro" }, "eazy", backup)).toThrow(/no corresponde/);
  });

  it("rechaza proyectos que pasan el límite de la comunidad", () => {
    const big = { ...backup, assets: [{ id: "a", name: "x", mime: "audio/wav", duration: 1, peaks: [], createdAt: 0, data: "A".repeat(MAX_COMMUNITY_BYTES) }] };
    expect(() => buildPublishRow(project, "eazy", big as never)).toThrow(/límite/);
  });

  it("mapea filas y descarta las inválidas", () => {
    expect(mapCommunityRow({ id: "1", title: "Beat", artist: "eazy", bpm: 140, musical_key: "C# menor", size_bytes: 10, created_at: "2026-12-30T00:00:00Z" }))
      .toEqual({ id: "1", title: "Beat", artist: "eazy", bpm: 140, musicalKey: "C# menor", sizeBytes: 10, createdAt: "2026-12-30T00:00:00Z" });
    expect(mapCommunityRow({ id: 1 })).toBeNull();
    expect(mapCommunityRow(null)).toBeNull();
  });

  it("valida el payload descargado con el validador de respaldo", () => {
    const parsed = parseCommunityPayload(backup);
    expect(parsed.project.name).toBe("Mi beat");
    expect(parsed.project.id).not.toBe(project.id);
    expect(() => parseCommunityPayload({ format: "otro" })).toThrow(/respaldo/);
    expect(() => parseCommunityPayload(null)).toThrow();
  });

  it("lista, publica y descarga usando REST con la clave anon", async () => {
    const calls: [string, RequestInit][] = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      const body = url.includes("select=payload")
        ? [{ payload: backup }]
        : init.method === "POST"
          ? [{ id: "9", title: "Mi beat", artist: "eazy", bpm: 95, musical_key: "F menor", size_bytes: 1, created_at: "2026-12-30T00:00:00Z" }]
          : [{ id: "9", title: "Mi beat", artist: "eazy", bpm: 95, musical_key: "F menor", size_bytes: 1, created_at: "2026-12-30T00:00:00Z" }, { basura: true }];
      return { ok: true, status: 200, json: async () => body, text: async () => "" } as Response;
    }) as never;

    await expect(listCommunityProjects(config, fetchFn)).resolves.toHaveLength(1);
    await expect(publishCommunityProject(buildPublishRow(project, "eazy", backup), config, fetchFn)).resolves.toMatchObject({ id: "9" });
    await expect(fetchCommunityPayload("9", config, fetchFn)).resolves.toMatchObject({ project: { name: "Mi beat" } });
    expect(calls[0][0]).toContain("/rest/v1/community_projects?select=id,title,artist");
    expect((calls[1][1].headers as Record<string, string>).apikey).toBe(config.anonKey);
    expect(calls[1][1].method).toBe("POST");
  });

  it("sin configurar o con error de red da mensajes claros", async () => {
    await expect(listCommunityProjects({ url: "", anonKey: "" })).rejects.toThrow(/no está conectada/);
    const down = vi.fn(async () => { throw new Error("offline"); }) as never;
    await expect(listCommunityProjects(config, down)).rejects.toThrow(/conexión/);
  });
});
