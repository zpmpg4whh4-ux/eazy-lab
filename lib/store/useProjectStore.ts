import { create } from "zustand";
import { loadAssets, releaseUnusedAssets } from "../audio/assets";
import { engine } from "../audio/engine";
import { db, listProjects, saveProject } from "../db/db";
import { Clip, newProject, NoteClip, Project, projectAssetIds, Track } from "../types";
import { validateProject } from "../audio/validate";

export type SaveStatus = "saved" | "saving" | "error";

interface State {
  project: Project | null;
  past: Project[];
  future: Project[];
  saveStatus: SaveStatus;
  selectedClip: string | null;
  selectedTrack: string | null;
  notice: { text: string; error: boolean } | null;
  boot(): Promise<void>;
  open(p: Project): Promise<void>;
  /** Guarda un punto de deshacer. Llamar una vez antes de un arrastre o ajuste continuo. */
  checkpoint(): void;
  update(fn: (p: Project) => Project): void;
  /** checkpoint + update, para acciones discretas. */
  commit(fn: (p: Project) => Project): void;
  undo(): void;
  redo(): void;
  flush(): Promise<void>;
  select(clipId: string | null, trackId?: string | null): void;
  notify(text: string, error?: boolean): void;
}

const LAST = "eazy-lab:last";
let timer: ReturnType<typeof setTimeout> | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();

export const useStore = create<State>((set, get) => {
  const write = (p: Project) => {
    // Cola: las escrituras nunca se adelantan entre sí.
    queue = queue.then(async () => {
      try {
        await saveProject(p);
        if (get().project === p) set({ saveStatus: "saved" });
      } catch (e) {
        set({ saveStatus: "error" });
        get().notify(`No se pudo guardar: ${(e as Error).message}. Libera espacio en el dispositivo.`, true);
      }
    });
    return queue;
  };
  const schedule = () => {
    set({ saveStatus: "saving" });
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      const p = get().project;
      if (p) void write(p);
    }, 500);
  };
  const apply = (project: Project, extra: Partial<State> = {}) => {
    set({ project: { ...project, updatedAt: Date.now() }, ...extra });
    engine.sync(get().project!);
    schedule();
  };

  return {
    project: null,
    past: [],
    future: [],
    saveStatus: "saved",
    selectedClip: null,
    selectedTrack: null,
    notice: null,

    async boot() {
      try {
        const all = await listProjects();
        const last = localStorage.getItem(LAST);
        // Si la sesión anterior no cerró limpia (cierre abrupto, iOS mató
        // la PWA…), se recupera el último proyecto y se avisa.
        const interrupted = localStorage.getItem("eazy-lab:session") === "open";
        localStorage.setItem("eazy-lab:session", "open");
        addEventListener("pagehide", () => localStorage.setItem("eazy-lab:session", "closed"));
        let p = all.find((x) => x.id === last) ?? all[0];
        if (!p) {
          p = newProject("Mi primer beat");
          await saveProject(p);
        }
        await get().open(p);
        if (interrupted) get().notify("Sesión recuperada: tu proyecto quedó como lo dejaste.");
        void navigator.storage?.persist?.(); // pide al navegador no borrar los datos
      } catch (e) {
        get().notify(`No se pudo abrir el almacenamiento local: ${(e as Error).message}`, true);
      }
    },

    async open(raw) {
      await get().flush();
      // Validación completa: un proyecto dañado no tumba el estudio.
      const p = validateProject(raw);
      const failed = await loadAssets(projectAssetIds(p));
      releaseUnusedAssets(projectAssetIds(p)); // el historial se reinicia al abrir: nada más los necesita
      engine.stop();
      engine.sync(p);
      localStorage.setItem(LAST, p.id);
      set({ project: p, past: [], future: [], saveStatus: "saved", selectedClip: null, selectedTrack: p.tracks[0]?.id ?? null });
      if (failed) get().notify(`${failed} archivo(s) de audio no se pudieron recuperar.`, true);
    },

    checkpoint() {
      const p = get().project;
      if (p) set({ past: [...get().past.slice(-99), p], future: [] });
    },
    update(fn) {
      const p = get().project;
      if (!p) return;
      const next = fn(p);
      if (next !== p) apply(next);
    },
    commit(fn) {
      const p = get().project;
      if (!p) return;
      const next = fn(p);
      if (next === p) return;
      get().checkpoint();
      apply(next);
    },
    undo() {
      const { past, future, project } = get();
      const prev = past[past.length - 1];
      if (!prev || !project) return;
      void loadAssets(projectAssetIds(prev));
      apply(prev, { past: past.slice(0, -1), future: [project, ...future], selectedClip: null });
    },
    redo() {
      const { past, future, project } = get();
      const next = future[0];
      if (!next || !project) return;
      apply(next, { past: [...past, project], future: future.slice(1), selectedClip: null });
    },
    async flush() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        const p = get().project;
        if (p) await write(p);
      }
      await queue;
    },
    select(clipId, trackId) {
      set({ selectedClip: clipId, ...(trackId !== undefined && { selectedTrack: trackId }) });
    },
    notify(text, error = false) {
      clearTimeout(noticeTimer);
      set({ notice: { text, error } });
      noticeTimer = setTimeout(() => set({ notice: null }), error ? 7000 : 4000);
    },
  };
});

export const patchTrack = (id: string, patch: Partial<Track>) => (p: Project): Project => ({
  ...p,
  tracks: p.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
});

export const patchClip = (id: string, patch: Partial<Clip>) => (p: Project): Project => ({
  ...p,
  clips: p.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
});

export const patchNoteClip = (id: string, patch: Partial<NoteClip>) => (p: Project): Project => ({
  ...p,
  noteClips: p.noteClips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
});

export { db };
