"use client";
import { useEffect, useRef, useState } from "react";
import { exportBackup, importBackup, stop } from "@/lib/store/actions";
import { db, deleteProject, duplicateProject, listProjects, saveProject } from "@/lib/db/db";
import { useStore } from "@/lib/store/useProjectStore";
import { createTemplateProject, PROJECT_TEMPLATES } from "@/lib/presets";
import { newProject, Project } from "@/lib/types";
import { Button, Modal } from "./ui";

export default function ProjectManager({ onClose }: { onClose: () => void }) {
  const current = useStore((s) => s.project)!;
  const [items, setItems] = useState<Project[]>([]);
  const refresh = () => listProjects().then(setItems);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await stop();
      await useStore.getState().flush();
      await fn();
      await refresh();
    } catch (e) {
      useStore.getState().notify((e as Error).message, true);
    }
  };

  useEffect(() => {
    void useStore.getState().flush().then(refresh);
  }, []);

  const open = (p: Project) => useStore.getState().open(p);
  const backupInput = useRef<HTMLInputElement>(null);

  return (
    <Modal title="Proyectos" onClose={onClose}>
      <Button
        className="mb-3 w-full !bg-violet text-white"
        onClick={() =>
          run(async () => {
            const p = newProject();
            await saveProject(p);
            await open(p);
            onClose();
          })
        }
      >
        + Nuevo proyecto
      </Button>
      <div className="mb-3 flex flex-wrap gap-1">
        <Button onClick={() => void exportBackup()} title="Descargar el proyecto actual con sus audios en un archivo .eazylab">
          ⬇ Respaldo .eazylab
        </Button>
        <Button onClick={() => backupInput.current?.click()} title="Importar un respaldo .eazylab como proyecto nuevo">
          ⬆ Importar respaldo
        </Button>
        <input
          ref={backupInput}
          type="file"
          accept=".eazylab,application/json"
          className="hidden"
          aria-label="Archivo de respaldo .eazylab"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void run(async () => { await importBackup(file); onClose(); });
          }}
        />
      </div>
      <div className="mb-3">
        <div className="mb-1 text-xs text-mute">Plantillas trap / reguetón (batería, 808, melodía y voz, en loop)</div>
        <div className="flex flex-wrap gap-1">
          {PROJECT_TEMPLATES.map((t) => (
            <Button
              key={t.id}
              title={t.description}
              onClick={() =>
                run(async () => {
                  const p = createTemplateProject(t.id);
                  await saveProject(p);
                  await open(p);
                  onClose();
                })
              }
            >
              + {t.name}
            </Button>
          ))}
        </div>
      </div>
      <ul className="space-y-2">
        {items.map((p) => (
          <li key={p.id} data-testid="project-row" className={`rounded-lg border p-2 ${p.id === current.id ? "border-violet" : "border-line"}`}>
            <div className="truncate font-medium">{p.name}</div>
            <div className="mb-2 text-xs text-mute">
              {new Date(p.updatedAt).toLocaleString("es")} · {p.bpm} BPM · {p.tracks.length} pistas
            </div>
            <div className="flex flex-wrap gap-1">
              <Button onClick={() => run(async () => { await open((await db.projects.get(p.id))!); onClose(); })}>Abrir</Button>
              <Button
                onClick={() => {
                  const name = prompt("Nuevo nombre", p.name)?.trim();
                  if (!name) return;
                  if (p.id === current.id) {
                    useStore.getState().commit((q) => ({ ...q, name }));
                    void run(async () => {});
                  } else void run(() => db.projects.update(p.id, { name, updatedAt: Date.now() }));
                }}
              >
                Renombrar
              </Button>
              <Button onClick={() => run(() => duplicateProject(p.id))}>Duplicar</Button>
              <Button onClick={() => void exportBackup(p)} title="Descargar este proyecto con sus audios">Respaldo</Button>
              <Button
                className="text-red-400"
                onClick={() =>
                  confirm(`¿Eliminar "${p.name}"? Esta acción no se puede deshacer.`) &&
                  run(async () => {
                    await deleteProject(p.id);
                    if (p.id !== current.id) return;
                    let next = (await listProjects())[0];
                    if (!next) {
                      next = newProject();
                      await saveProject(next);
                    }
                    await open(next);
                  })
                }
              >
                Eliminar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
