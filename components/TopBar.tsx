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

export default function TopBar({ onProjects, onSettings }: { onProjects: () => void; onSettings: () => void }) {
  const project = useStore((s) => s.project)!;
  const status = useStore((s) => s.saveStatus);
  const commit = useStore((s) => s.commit);
  const busy = useUi((s) => s.busy);
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2">
      <div className="flex items-center gap-2 font-black tracking-widest">
        {/* Logo oficial de EAZY LAB */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-192.png`}
          alt="Logo de EAZY LAB"
          className="h-9 w-9 rounded-lg"
        />
        <span>
          EAZY<span className="text-neon"> LAB</span>
        </span>
      </div>
      <Field
        aria-label="Nombre del proyecto"
        className="field min-w-0 flex-1 sm:max-w-64"
        value={project.name}
        maxLength={80}
        onCommit={(v) => v.trim() && v.trim() !== project.name && commit((p) => ({ ...p, name: v.trim() }))}
      />
      <span data-testid="save-status" className={`text-xs ${status === "error" ? "text-red-400" : "text-mute"}`}>
        {status === "saved" ? "Guardado" : status === "saving" ? "Guardando…" : "Error al guardar"}
      </span>
      <div className="ml-auto flex items-center gap-2">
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
        <select aria-label="Tonalidad" className="field" value={project.key} onChange={(e) => commit((p) => ({ ...p, key: e.target.value }))}>
          {KEYS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <Button onClick={onProjects} aria-label="Proyectos" title="Proyectos">
          <Icon name="folder" />
        </Button>
        <Button onClick={onSettings} aria-label="Configuración" title="Configuración">
          <Icon name="settings" />
        </Button>
        <Button className="!bg-violet text-white" onClick={exportWav} disabled={!!busy} title="Exportar mezcla en WAV">
          <Icon name="export" /> WAV
        </Button>
        <Button className="!bg-violet text-white" onClick={exportMp3} disabled={!!busy} title="Exportar mezcla en MP3 (192 kbps)">
          <Icon name="export" /> MP3
        </Button>
      </div>
    </header>
  );
}
