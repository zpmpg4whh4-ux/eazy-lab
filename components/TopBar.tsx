"use client";
import { useEffect, useState } from "react";
import { exportMp3, exportWav, useUi } from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import { KEYS } from "@/lib/types";
import { Button, Icon } from "./ui";

/** Campo que confirma al salir o con Enter, para no guardar valores a medio escribir. */
function Field({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value">) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        onCommit(draft);
        setDraft(value);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export default function TopBar({ onHome, onProjects, onSettings }: { onHome: () => void; onProjects: () => void; onSettings: () => void }) {
  const project = useStore((s) => s.project)!;
  const status = useStore((s) => s.saveStatus);
  const commit = useStore((s) => s.commit);
  const busy = useUi((s) => s.busy);
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line bg-[linear-gradient(180deg,#1c1320,#140d17)] px-3 py-2">
      <button type="button" onClick={onHome} title="Volver a Inicio" aria-label="Volver a Inicio" className="flex items-center gap-2 font-black tracking-widest">
        {/* Logo oficial de EAZY LAB */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-192.png`}
          alt="Logo de EAZY LAB"
          className="h-10 w-10 rounded-xl shadow-[0_0_16px_rgba(255,46,230,0.35)] ring-1 ring-violet/50"
        />
        <span className="leading-none">
          EAZY<span className="text-neon drop-shadow-[0_0_8px_rgba(255,46,230,0.8)]"> LAB</span>
          <span className="mt-0.5 hidden text-[8px] font-bold tracking-[0.28em] text-mute min-[420px]:block">EAZY MONEY RECORDS</span>
        </span>
      </button>
      <Field
        aria-label="Nombre del proyecto"
        className="field min-w-0 flex-1 sm:max-w-64"
        value={project.name}
        maxLength={80}
        onCommit={(v) => v.trim() && v.trim() !== project.name && commit((p) => ({ ...p, name: v.trim() }))}
      />
      <span data-testid="save-status" className={`flex items-center gap-1.5 text-xs ${status === "error" ? "text-red-400" : "text-mute"}`}>
        <span aria-hidden className={`h-2 w-2 rounded-full ${status === "saved" ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" : status === "saving" ? "animate-pulse bg-amber-400" : "bg-red-500"}`} />
        <span className="hidden min-[420px]:inline">{status === "saved" ? "Guardado" : status === "saving" ? "Guardando…" : "Error al guardar"}</span>
      </span>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <label className="flex items-center gap-1 text-xs text-mute">
          BPM
          <Field
            aria-label="BPM"
            className="field w-16"
            inputMode="numeric"
            value={String(project.bpm)}
            onCommit={(v) => {
              const bpm = Math.round(Math.min(300, Math.max(40, Number(v))));
              if (Number.isFinite(bpm) && bpm !== project.bpm) commit((p) => ({ ...p, bpm }));
            }}
          />
        </label>
        <select aria-label="Tonalidad" className="field max-w-28" value={project.key} onChange={(e) => commit((p) => ({ ...p, key: e.target.value }))}>
          {KEYS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <Button className="hidden sm:inline-flex" onClick={onProjects} aria-label="Proyectos" title="Proyectos">
          <Icon name="folder" />
        </Button>
        <Button className="hidden sm:inline-flex" onClick={onSettings} aria-label="Configuración" title="Configuración">
          <Icon name="settings" />
        </Button>
        <Button className="!border-violet-soft/60 !bg-[linear-gradient(160deg,#ff2ee6,#b800a8)] font-bold text-white shadow-[0_0_14px_rgba(255,46,230,0.35)]" onClick={exportWav} disabled={!!busy} title="Exportar mezcla en WAV">
          <Icon name="export" /> WAV
        </Button>
        <Button className="!border-violet-soft/60 !bg-[linear-gradient(160deg,#ff2ee6,#b800a8)] font-bold text-white shadow-[0_0_14px_rgba(255,46,230,0.35)]" onClick={exportMp3} disabled={!!busy} title="Exportar mezcla en MP3 (192 kbps)">
          <Icon name="export" /> MP3
        </Button>
      </div>
    </header>
  );
}
