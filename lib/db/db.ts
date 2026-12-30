import Dexie, { Table } from "dexie";
import { Asset, Pattern, Project, projectAssetIds, uid } from "../types";

class EazyDB extends Dexie {
  projects!: Table<Project, string>;
  assets!: Table<Asset, string>;
  patterns!: Table<Pattern, string>; // biblioteca de patrones, compartida entre proyectos
  constructor() {
    super("eazy-lab");
    this.version(1).stores({ projects: "id, updatedAt", assets: "id" });
    this.version(2).stores({ patterns: "id, name" }); // las tablas anteriores no cambian
  }
}

export const db = new EazyDB();

export const listProjects = () => db.projects.orderBy("updatedAt").reverse().toArray();
export const saveProject = (p: Project) => db.projects.put(p);

export async function duplicateProject(id: string) {
  const p = await db.projects.get(id);
  if (!p) throw new Error("El proyecto ya no existe.");
  // Los archivos de audio son inmutables, así que la copia los comparte.
  const copy = { ...p, id: uid(), name: `${p.name} (copia)`, createdAt: Date.now(), updatedAt: Date.now() };
  await db.projects.add(copy);
  return copy;
}

export async function deleteProject(id: string) {
  await db.transaction("rw", db.projects, db.assets, async () => {
    await db.projects.delete(id);
    const used = new Set((await db.projects.toArray()).flatMap((p) => projectAssetIds(p)));
    const orphans = (await db.assets.toCollection().primaryKeys()).filter((k) => !used.has(k));
    await db.assets.bulkDelete(orphans);
  });
}
