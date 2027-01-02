"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CommunityProject,
  exportBackup,
  HomeTool,
  importBackup,
  importFiles,
  isCommunityConfigured,
  listCommunityProjects,
  openCommunityProject,
  stop,
  toggleRecord,
  useUi,
} from "@/lib/store/actions";
import { listProjects, saveProject } from "@/lib/db/db";
import { useStore } from "@/lib/store/useProjectStore";
import { createTemplateProject, PROJECT_TEMPLATES } from "@/lib/presets";
import { newProject, Project } from "@/lib/types";
import PublishDialog from "./PublishDialog";
import { Button, Icon, IconName } from "./ui";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Portada generada: degradado determinista por nombre + corazón del logo. */
export function Cover({ title, subtitle, className = "" }: { title: string; subtitle?: string; className?: string }) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  const hue = hash; // todo el círculo: cada proyecto con su color propio
  return (
    <div
      aria-hidden
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl ring-1 ring-white/10 ${className}`}
      style={{ background: `linear-gradient(145deg, hsl(${hue} 85% 32%), hsl(${(hue + 45) % 360} 80% 12%) 65%, #0a060c)` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${base}/icons/icon-192.png`} alt="Logo de EAZY LAB" className="h-[72%] w-[72%] rounded-2xl opacity-90 shadow-[0_0_24px_rgba(255,46,230,0.45)]" />
      <span className="absolute right-1.5 bottom-1 left-1.5 truncate text-center text-[9px] font-bold tracking-wider text-white/85 uppercase">{subtitle ?? title}</span>
    </div>
  );
}

const dateLabel = (ts: number | string) => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

function SectionTitle({ icon, children, action }: { icon: IconName; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center gap-2">
      <span className="text-neon"><Icon name={icon} size={17} /></span>
      <h2 className="text-base font-bold tracking-wide">{children}</h2>
      <span className="ml-auto">{action}</span>
    </div>
  );
}

export default function Home() {
  const current = useStore((s) => s.project)!;
  const busy = useUi((s) => s.busy);
  const [items, setItems] = useState<Project[]>([]);
  const [publish, setPublish] = useState<Project | null>(null);
  const [community, setCommunity] = useState<CommunityProject[] | null>(null);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const configured = isCommunityConfigured();

  const refresh = useCallback(() => listProjects().then(setItems).catch(() => setItems([])), []);
  const refreshCommunity = useCallback(() => {
    if (!configured) return;
    setCommunityError(null);
    listCommunityProjects()
      .then(setCommunity)
      .catch((e: Error) => setCommunityError(e.message));
  }, [configured]);

  useEffect(() => {
    void useStore.getState().flush().then(refresh);
    refreshCommunity();
  }, [refresh, refreshCommunity]);

  const enterStudio = (tool?: HomeTool) => useUi.setState({ screen: "studio", pendingTool: tool ?? null });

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

  const create = (project: Project) =>
    run(async () => {
      await saveProject(project);
      await useStore.getState().open(project);
      enterStudio();
    });

  const openLocal = (p: Project) =>
    run(async () => {
      if (p.id !== useStore.getState().project?.id) await useStore.getState().open(p);
      enterStudio();
    });

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const nav: [IconName, string, () => void, boolean][] = [
    ["home", "Inicio", () => scrollTo("inicio-top"), true],
    ["plus", "Crear", () => scrollTo("inicio-crear"), false],
    ["grid", "Estudio", () => enterStudio(), false],
    ["folder", "Proyectos", () => scrollTo("inicio-proyectos"), false],
  ];

  const tools: { icon: IconName; title: string; text: string; tool: HomeTool }[] = [
    { icon: "mic", title: "EAZY VOICE ♥", text: "Plugin vocal: afinación, EQ, delay y reverb con perillas", tool: "voice" },
    { icon: "keys", title: "Banco de synths", text: "22 sonidos: campanas, pads, plucks…", tool: "synth" },
    { icon: "drum", title: "Sampler", text: "Tus sonidos en los pads de batería", tool: "sampler" },
    { icon: "export", title: "Respaldo", text: "Descarga o importa tu .eazylab", tool: "backup" },
  ];

  return (
    <div className="anim-fade flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-[linear-gradient(180deg,#1c1320,#140d17)] px-4 py-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${base}/icons/icon-192.png`} alt="Logo de EAZY LAB" className="h-11 w-11 rounded-xl shadow-[0_0_18px_rgba(255,46,230,0.4)] ring-1 ring-violet/50" />
        <div className="leading-tight">
          <div className="font-black tracking-widest">EAZY<span className="text-neon drop-shadow-[0_0_8px_rgba(255,46,230,0.8)]"> LAB</span> <span className="align-middle text-[10px] font-bold tracking-normal text-mute">v0.8.4</span></div>
          <div className="text-[9px] font-bold tracking-[0.28em] text-mute">EAZY MONEY RECORDS</div>
        </div>
        <nav aria-label="Navegación principal" className="ml-auto hidden items-center gap-1 sm:flex">
          {nav.map(([icon, label, onClick, active]) => (
            <Button key={label} active={active} onClick={onClick}>
              <Icon name={icon} size={16} /> {label}
            </Button>
          ))}
        </nav>
        <Button className="ml-auto !border-violet-soft/60 !bg-[linear-gradient(160deg,#ff2ee6,#b800a8)] font-bold text-white sm:ml-2" onClick={() => enterStudio()}>
          <Icon name="grid" size={16} /> Estudio
        </Button>
      </header>

      <div id="inicio-top" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 pt-5 pb-8">
          <p className="text-sm text-mute">¿Qué vamos a crear hoy?</p>
          <h2 className="mb-5 text-3xl font-black tracking-tight">Crear</h2>

          <section id="inicio-crear" aria-label="Crear proyecto" className="scroll-mt-4">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void create(newProject())}
              className="w-full rounded-2xl bg-[linear-gradient(160deg,#ffffff,#ffd7fa)] px-4 py-5 text-center text-black shadow-[0_10px_36px_rgba(255,46,230,0.35)] transition hover:brightness-105 disabled:opacity-50"
            >
              <span className="mb-1 flex justify-center text-violet"><Icon name="grid" size={30} /></span>
              <span className="block text-lg font-black">Iniciar nuevo proyecto</span>
              <span className="block text-xs font-medium text-black/60">En blanco, listo para tu idea</span>
            </button>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {PROJECT_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={!!busy}
                  title={t.description}
                  onClick={() => void create(createTemplateProject(t.id))}
                  className="card flex min-w-0 items-center justify-between gap-3 px-4 py-4 text-left transition hover:!border-violet disabled:opacity-50 sm:flex-col sm:justify-center sm:px-3 sm:text-center"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-base leading-snug font-bold text-violet-soft sm:justify-center">
                      <span aria-hidden>+</span>
                      {t.name}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-mute">{t.description}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs leading-relaxed font-semibold whitespace-nowrap text-mute sm:mt-2 sm:text-center">
                    <span className="block">{t.bpm} BPM</span>
                    <span className="block">{t.key}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => audioInput.current?.click()}
                className="card flex flex-col items-center gap-1.5 px-3 py-4 transition hover:!border-violet disabled:opacity-50"
              >
                <span className="text-neon"><Icon name="music" size={26} /></span>
                <span className="font-bold">Importar archivo</span>
                <span className="text-[11px] text-mute">Beat, loop o voz a tu proyecto</span>
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => {
                  enterStudio();
                  void toggleRecord();
                }}
                className="card flex flex-col items-center gap-1.5 px-3 py-4 transition hover:!border-violet disabled:opacity-50"
              >
                <span className="text-red-400"><Icon name="mic" size={26} /></span>
                <span className="font-bold">Grabar voz</span>
                <span className="text-[11px] text-mute">Directo en «{current.name}»</span>
              </button>
            </div>
            <input
              ref={audioInput}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              aria-label="Importar audio"
              onChange={(e) => {
                const files = e.target.files ? [...e.target.files] : [];
                e.target.value = "";
                if (files.length) {
                  enterStudio();
                  void importFiles(files);
                }
              }}
            />
          </section>

          <section id="inicio-proyectos" aria-label="Proyectos recientes" className="mt-7 scroll-mt-4">
            <SectionTitle icon="folder">Proyectos recientes</SectionTitle>
            {items.length === 0 ? (
              <p className="card p-4 text-sm text-mute">Todavía no hay proyectos en este dispositivo. Crea el primero arriba. 🎧</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {items.slice(0, 8).map((p) => (
                  <li key={p.id} data-testid="home-project" className={`card flex gap-3 p-3 ${p.id === current.id ? "!border-violet shadow-[0_0_16px_rgba(255,46,230,0.2)]" : ""}`}>
                    <Cover title={p.name} subtitle={`${p.bpm} BPM`} className="h-20 w-20" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-bold">{p.name}</span>
                        {p.id === current.id && <span className="shrink-0 rounded-full bg-violet/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-violet-soft uppercase">Actual</span>}
                      </div>
                      <div className="mb-2 text-xs text-mute">{dateLabel(p.updatedAt)} · {p.bpm} BPM · {p.key} · {p.tracks.length} pista{p.tracks.length === 1 ? "" : "s"}</div>
                      <div className="flex flex-wrap gap-1">
                        <Button className="mini !bg-violet font-bold text-white" onClick={() => void openLocal(p)}>Abrir</Button>
                        <Button className="mini" onClick={() => setPublish(p)} title="Publicar en la comunidad para que cualquiera lo abra">
                          <Icon name="cloud" size={13} /> Publicar
                        </Button>
                        <Button className="mini" onClick={() => void exportBackup(p)} title="Descargar respaldo .eazylab">Respaldo</Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Comunidad" className="mt-7">
            <SectionTitle
              icon="cloud"
              action={configured ? <Button className="mini" onClick={refreshCommunity}>Actualizar</Button> : undefined}
            >
              Comunidad
            </SectionTitle>
            {!configured ? (
              <div className="card p-4">
                <p className="font-bold">Comunidad por conectar</p>
                <p className="mt-1 text-sm text-mute">
                  Aquí van a aparecer los proyectos que publiquen tú y tu crew, para abrirlos desde cualquier teléfono. Falta crear la nube gratis de
                  Supabase y conectar sus claves; mientras tanto tus proyectos se guardan en este dispositivo y puedes compartirlos con «Respaldo».
                </p>
              </div>
            ) : communityError ? (
              <div className="card p-4 text-sm">
                <p className="mb-2 text-red-300">{communityError}</p>
                <Button onClick={refreshCommunity}>Reintentar</Button>
              </div>
            ) : community === null ? (
              <p className="card p-4 text-sm text-mute">Cargando proyectos de la comunidad…</p>
            ) : community.length === 0 ? (
              <p className="card p-4 text-sm text-mute">Todavía nadie publica. Sé el primero: toca «Publicar» en uno de tus proyectos.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {community.map((item) => (
                  <li key={item.id} data-testid="community-project" className="card flex gap-3 p-3">
                    <Cover title={item.title} subtitle={item.artist} className="h-20 w-20" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{item.title}</div>
                      <div className="mb-2 text-xs text-mute">
                        {item.artist} · {item.bpm} BPM{item.musicalKey ? ` · ${item.musicalKey}` : ""} · {dateLabel(item.createdAt)}
                      </div>
                      <Button className="mini !bg-violet font-bold text-white" disabled={!!busy} onClick={() => void openCommunityProject(item)}>
                        Abrir
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Herramientas" className="mt-7">
            <SectionTitle icon="settings">Herramientas</SectionTitle>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {tools.map(({ icon, title, text, tool }) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => enterStudio(tool)}
                  className="card flex flex-col items-center gap-1 px-3 py-4 text-center transition hover:!border-violet"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet/15 text-neon ring-1 ring-violet/40">
                    <Icon name={icon} size={24} />
                  </span>
                  <span className="font-bold">{title}</span>
                  <span className="text-[11px] text-mute">{text}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => backupInput.current?.click()}>
                <Icon name="import" size={15} /> Importar respaldo .eazylab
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
                  if (file) void importBackup(file).then(refresh);
                }}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Barra en el flujo del layout (no flotante): reserva su espacio y nunca tapa contenido. */}
      <nav aria-label="Navegación" className="safe-b mx-3 mt-2 mb-3 flex shrink-0 items-stretch justify-around rounded-full border border-line bg-[rgba(22,17,24,0.92)] px-2 pt-1 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur sm:hidden">
        {nav.map(([icon, label, onClick, active]) => (
          <button
            key={label}
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`flex min-w-14 flex-col items-center gap-0.5 rounded-full px-2 py-1.5 text-[10px] font-semibold ${active ? "bg-violet/25 text-neon" : "text-mute"}`}
          >
            <Icon name={icon} size={20} />
            {label}
          </button>
        ))}
      </nav>

      {publish && <PublishDialog project={publish} onClose={() => setPublish(null)} onPublished={() => { refreshCommunity(); setTimeout(refreshCommunity, 1200); }} />}
    </div>
  );
}
