"use client";
import { Component, ReactNode, useEffect, useState } from "react";
import * as a from "@/lib/store/actions";
import { patchClip, patchNoteClip, useStore } from "@/lib/store/useProjectStore";
import Home from "./Home";
import InstrumentEditor from "./InstrumentEditor";
import Mixer from "./Mixer";
import EazyVoice from "./EazyVoice";
import ProjectManager from "./ProjectManager";
import Settings from "./Settings";
import Timeline from "./Timeline";
import TopBar from "./TopBar";
import Transport from "./Transport";
import { Button, Icon, Slider } from "./ui";
import { preloadMp3 } from "@/lib/audio/mp3";

function onKey(e: KeyboardEvent) {
  if (a.useUi.getState().screen !== "studio") return;
  const t = e.target as HTMLElement;
  if (t.closest("input:not([type=range]), select, textarea, [role=dialog]")) return;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const recording = !!a.useUi.getState().recording;
  let action: (() => unknown) | undefined;
  if (key === " ") action = a.togglePlay;
  else if (key === "enter" && !t.closest("button, summary")) action = a.stop;
  else if (mod && key === "z" && !recording) action = () => (e.shiftKey ? useStore.getState().redo() : useStore.getState().undo());
  else if (mod && key === "d") action = a.duplicateSelected;
  else if (mod) return;
  else if (key === "r") action = a.toggleRecord;
  else if (key === "s") action = a.splitSelected;
  else if (key === "l") action = a.toggleLoop;
  else if (key === "m") action = a.toggleMetronome;
  else if (key === "delete" || key === "backspace") {
    // Con una nota seleccionada en el Piano Roll, Supr borra la nota y no el clip.
    const { selectedNote, editorClip, editor } = a.useUi.getState();
    const clip = useStore.getState().project?.noteClips.find((c) => c.id === editorClip);
    if (editor && selectedNote && clip?.notes?.some((n) => n.id === selectedNote)) {
      action = () => {
        useStore.getState().commit(patchNoteClip(clip.id, { notes: clip.notes!.filter((n) => n.id !== selectedNote) }));
        a.useUi.setState({ selectedNote: null });
      };
    } else action = a.deleteSelected;
  }
  if (!action) return;
  e.preventDefault();
  action();
}

function ClipGain() {
  const clip = useStore((s) => s.project!.clips.find((c) => c.id === s.selectedClip));
  const clips = useStore((s) => s.project!.clips);
  const takes = clip?.takeGroup ? clips.filter((c) => c.takeGroup === clip.takeGroup) : [];
  if (!clip) return null;
  const patch = (p: Parameters<typeof patchClip>[1]) => useStore.getState().update(patchClip(clip.id, p));
  const maxFade = Math.min(4, clip.duration / 2);
  return (
    <div className="anim-fade flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-[linear-gradient(180deg,#1a121e,#130d16)] px-3 py-1.5 text-xs text-mute">
      <span className="flex max-w-44 items-center gap-1.5 truncate font-semibold text-white"><Icon name="wave" size={13} />{clip.name}</span>
      <label className="flex items-center gap-2">
        Ganancia
        <Slider aria-label="Ganancia del clip" className="w-28" min={0} max={2} step={0.01} value={clip.gain} onValue={(v) => patch({ gain: v })} />
        <span className="tabular-nums">{Math.round(clip.gain * 100)}%</span>
      </label>
      <label className="flex items-center gap-2">
        Fade in
        <Slider aria-label="Fundido de entrada del clip" className="w-20" min={0} max={maxFade} step={0.01} value={clip.fadeIn ?? 0} onValue={(v) => patch({ fadeIn: v })} />
        <span className="tabular-nums">{(clip.fadeIn ?? 0).toFixed(2)}s</span>
      </label>
      <label className="flex items-center gap-2">
        Fade out
        <Slider aria-label="Fundido de salida del clip" className="w-20" min={0} max={maxFade} step={0.01} value={clip.fadeOut ?? 0} onValue={(v) => patch({ fadeOut: v })} />
        <span className="tabular-nums">{(clip.fadeOut ?? 0).toFixed(2)}s</span>
      </label>
      {takes.length > 1 && (
        <span className="flex items-center gap-1" role="group" aria-label="Elegir toma">
          Tomas
          {takes.map((t, i) => (
            <Button key={t.id} active={!t.muted} aria-pressed={!t.muted} title={`${t.name}${t.muted ? "" : " (suena)"}`} onClick={() => a.chooseTake(t.id)}>
              {i + 1}
            </Button>
          ))}
        </span>
      )}
      <span className="flex items-center gap-1">
        Estirar a
        {[1, 2, 4].map((bars) => (
          <Button key={bars} className="mini" title={`Estirar sin cambiar el tono para ocupar ${bars} ${bars > 1 ? "compases" : "compás"} al BPM actual`} onClick={() => void a.stretchSelectedToBars(bars)}>
            {bars} {bars > 1 ? "compases" : "compás"}
          </Button>
        ))}
      </span>
    </div>
  );
}

/** Si algo revienta, pantalla de recuperación en vez de pantalla muerta. */
class Recovery extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <h2 className="text-xl font-black">Algo se trabó en el estudio</h2>
        <p className="max-w-sm text-sm text-mute">
          Tu proyecto está guardado en este dispositivo. Recarga para volver a entrar; si el problema sigue,
          exporta un respaldo .eazylab desde Proyectos.
        </p>
        <p className="max-w-sm text-xs text-mute/70">{this.state.error.message}</p>
        <Button className="!bg-violet px-5 text-white" onClick={() => location.reload()}>
          Recargar EAZY LAB
        </Button>
      </main>
    );
  }
}

function CountIn() {
  const countIn = a.useUi((s) => s.countIn);
  if (countIn === null) return null;
  return (
    <div aria-live="assertive" aria-label={`Grabando en ${countIn}`} className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-black/55">
      <span key={countIn} className="anim-modal text-[9rem] leading-none font-black text-white drop-shadow-[0_0_35px_rgba(255,46,230,0.8)]">
        {countIn}
      </span>
    </div>
  );
}

export default function Studio() {
  return (
    <Recovery>
      <StudioInner />
    </Recovery>
  );
}

function StudioInner() {
  const ready = useStore((s) => !!s.project);
  const notice = useStore((s) => s.notice);
  const { busy, mixerOpen, screen, pendingTool, voiceTrackId } = a.useUi();
  const voiceTrack = useStore((s) => s.project?.tracks.find((t) => t.id === voiceTrackId));
  const [panel, setPanel] = useState<"projects" | "settings" | null>(null);

  useEffect(() => {
    preloadMp3(); // el encoder queda en caché: MP3 también sin conexión
    void useStore.getState().boot();
    const flush = () => void useStore.getState().flush();
    const guard = (e: BeforeUnloadEvent) => {
      // Una grabación en curso o un guardado pendiente se perderían al cerrar.
      if (a.useUi.getState().recording || useStore.getState().saveStatus !== "saved") {
        flush();
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", guard);
    document.addEventListener("visibilitychange", flush);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") void navigator.serviceWorker.register(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sw.js`);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", guard);
      document.removeEventListener("visibilitychange", flush);
    };
  }, []);

  // Atajos de Herramientas desde Inicio: abrir el estudio en el lugar correcto.
  useEffect(() => {
    if (screen !== "studio" || !pendingTool || !ready) return;
    const project = useStore.getState().project!;
    a.useUi.setState({ pendingTool: null });
    if (pendingTool === "backup") return setPanel("projects");
    if (pendingTool === "voice") {
      const track = project.tracks.find((t) => /voz|vocal|voice/i.test(t.name)) ?? project.tracks.find((t) => a.isAudioTrack(t));
      if (track) {
        useStore.getState().select(null, track.id);
        a.useUi.setState({ mixerOpen: true });
        a.openEazyVoice(track.id);
      } else useStore.getState().notify("Crea una pista de audio para usar Voz EAZY.", true);
      return;
    }
    const kind = pendingTool === "synth" ? "synth" : "drum";
    const track = project.tracks.find((t) => t.kind === kind);
    if (track) a.openEditor(track.id);
    else useStore.getState().notify(kind === "synth" ? "Añade una pista Synth para abrir el banco de sonidos." : "Añade una pista Batería para usar el sampler.", true);
  }, [screen, pendingTool, ready]);

  const goHome = async () => {
    await a.stop();
    await useStore.getState().flush();
    a.useUi.setState({ screen: "home", fxTrackId: null, voiceTrackId: null });
  };

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      {ready && screen === "home" ? (
        <Home />
      ) : ready ? (
        <>
          <TopBar onHome={() => void goHome()} onProjects={() => setPanel("projects")} onSettings={() => setPanel("settings")} />
          <Transport />
          <Timeline />
          <ClipGain />
          <InstrumentEditor />
          {mixerOpen && <Mixer />}
          <nav aria-label="Navegación" className="safe-b flex shrink-0 items-stretch justify-around border-t border-line bg-[linear-gradient(180deg,#1a121e,#0f0a12)] px-2 pt-1 sm:hidden">
            {([
              ["home", "Inicio", () => void goHome(), false],
              ["folder", "Proyectos", () => setPanel("projects"), panel === "projects"],
              ["mixer", "Mixer", () => a.useUi.setState({ mixerOpen: !mixerOpen, editor: null }), mixerOpen],
              ["plus", "Pista", () => a.addTrack(), false],
              ["settings", "Ajustes", () => setPanel("settings"), panel === "settings"],
            ] as const).map(([icon, label, onClick, active]) => (
              <button
                key={label}
                type="button"
                aria-pressed={active}
                onClick={onClick}
                className={`flex min-w-14 flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[10px] font-semibold ${active ? "text-neon" : "text-mute"}`}
              >
                <Icon name={icon} size={20} />
                {label}
              </button>
            ))}
          </nav>
          {voiceTrack && <EazyVoice track={voiceTrack} />}
          {panel === "projects" && <ProjectManager onClose={() => setPanel(null)} />}
          {panel === "settings" && <Settings onClose={() => setPanel(null)} />}
        </>
      ) : (
        <div className="m-auto flex flex-col items-center gap-3 text-mute">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-512.png`}
            alt="Logo de EAZY LAB"
            className="h-44 w-44 animate-pulse rounded-[2rem] shadow-[0_0_50px_rgba(255,46,230,0.4)] ring-1 ring-violet/50"
          />
          <span className="font-bold tracking-[0.3em] uppercase">Cargando EAZY LAB…</span>
        </div>
      )}
      <CountIn />
      {(notice || busy) && (
        <div role="status" className={`anim-modal fixed bottom-20 left-1/2 z-[60] w-max max-w-[92vw] -translate-x-1/2 rounded-xl border px-4 py-2.5 text-sm shadow-[0_18px_40px_rgba(0,0,0,0.65)] sm:bottom-4 ${notice?.error ? "border-red-500 bg-red-950" : "border-violet bg-panel"}`}>
          {notice?.text ?? busy}
        </div>
      )}
    </main>
  );
}
