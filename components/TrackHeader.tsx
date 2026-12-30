"use client";
import { deleteTrack, duplicateTrack, isAudioTrack, openEditor } from "@/lib/store/actions";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { COLORS, Track } from "@/lib/types";
import { Button, Icon, Slider } from "./ui";

export default function TrackHeader({ track, height }: { track: Track; height: number }) {
  const selected = useStore((s) => s.selectedTrack === track.id);
  const { commit, update, select } = useStore.getState();
  const patch = (x: Partial<Track>) => commit(patchTrack(track.id, x));
  return (
    <div
      data-testid="track-header"
      onPointerDown={() => select(useStore.getState().selectedClip, track.id)}
      className={`sticky left-0 z-20 flex w-[var(--head)] shrink-0 flex-col justify-center gap-1 border-b border-r border-line px-2 ${selected ? "bg-[#221a33]" : "bg-panel"}`}
      style={{ height, borderLeft: `3px solid ${track.color}` }}
    >
      <div className="flex items-center gap-1">
        <input
          key={track.name}
          aria-label="Nombre de la pista"
          className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none focus:text-violet-soft"
          defaultValue={track.name}
          maxLength={40}
          onBlur={(e) => e.target.value.trim() && e.target.value !== track.name && patch({ name: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <details className="relative">
          <summary className="cursor-pointer list-none px-1 text-mute" aria-label="Opciones de pista">⋯</summary>
          <div className="absolute left-0 top-5 z-30 w-40 rounded-lg border border-line bg-ink p-2 shadow-xl">
            <div className="mb-2 flex flex-wrap gap-1">
              {COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Color ${c}`} className="h-5 w-5 rounded-full" style={{ background: c }} onClick={() => patch({ color: c })} />
              ))}
            </div>
            <Button className="w-full" onClick={() => duplicateTrack(track.id)}>
              <Icon name="copy" size={14} /> Duplicar
            </Button>
            <Button className="mt-1 w-full text-red-400" onClick={() => deleteTrack(track.id)}>
              <Icon name="trash" size={14} /> Eliminar
            </Button>
          </div>
        </details>
      </div>
      <div className="flex gap-1">
        {!isAudioTrack(track) && (
          <Button className="mini !bg-violet text-white" onClick={() => openEditor(track.id)} aria-label={`Editar ${track.name}`}>
            {track.kind === "drum" ? "Pads" : "Keys"}
          </Button>
        )}
        <Button className="mini" active={track.mute} onClick={() => patch({ mute: !track.mute })} aria-label="Silenciar">M</Button>
        <Button className="mini" active={track.solo} onClick={() => patch({ solo: !track.solo })} aria-label="Solo">S</Button>
        <Button className="mini" active={track.locked} onClick={() => patch({ locked: !track.locked })} aria-label="Bloquear edición">
          <Icon name="lock" size={12} />
        </Button>
      </div>
      <Slider aria-label="Volumen de pista" min={0} max={1.5} step={0.01} value={track.volume} onValue={(v) => update(patchTrack(track.id, { volume: v }))} />
    </div>
  );
}
