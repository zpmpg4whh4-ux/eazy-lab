"use client";
import { deleteTrack, duplicateTrack, isAudioTrack, openEazyVoice, openEditor } from "@/lib/store/actions";
import { isEazyVoiceActive } from "@/lib/effects/eazyVoice";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { COLORS, Track } from "@/lib/types";
import { Button, Icon, LevelMeter, Slider, trackIcon } from "./ui";

export default function TrackHeader({ track, height }: { track: Track; height: number }) {
  const selected = useStore((s) => s.selectedTrack === track.id);
  const { commit, update, select } = useStore.getState();
  const patch = (x: Partial<Track>) => commit(patchTrack(track.id, x));
  return (
    <div
      data-testid="track-header"
      onPointerDown={() => select(useStore.getState().selectedClip, track.id)}
      className={`sticky left-0 z-20 flex w-[var(--head)] shrink-0 flex-col justify-center gap-1.5 border-b border-r border-line px-2.5 py-1.5 ${
        selected ? "bg-[linear-gradient(90deg,#33102c,#1e1220)] shadow-[inset_0_0_0_1px_rgba(255,46,230,0.25)]" : "bg-panel"
      }`}
      style={{ height, borderLeft: `4px solid ${track.color}` }}
    >
      <div className="flex items-center gap-1.5">
        <span
          aria-hidden
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border"
          style={{ color: track.color, borderColor: `${track.color}66`, background: `${track.color}1a` }}
        >
          <Icon name={trackIcon(track)} size={15} />
        </span>
        <input
          key={track.name}
          aria-label="Nombre de la pista"
          className="min-w-0 flex-1 bg-transparent text-sm font-semibold tracking-wide outline-none focus:text-violet-soft"
          defaultValue={track.name}
          maxLength={40}
          onBlur={(e) => e.target.value.trim() && e.target.value !== track.name && patch({ name: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        <details className="relative">
          <summary className="cursor-pointer list-none rounded px-1 text-mute hover:text-white" aria-label="Opciones de pista">⋯</summary>
          <div className="anim-fade absolute left-0 top-6 z-30 w-44 rounded-xl border border-line bg-ink p-2 shadow-[0_18px_40px_rgba(0,0,0,0.7)]">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  className={`h-6 w-6 rounded-full border-2 transition ${track.color === c ? "border-white" : "border-transparent hover:scale-110"}`}
                  style={{ background: c }}
                  onClick={() => patch({ color: c })}
                />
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
      <div className="flex items-center gap-1">
        {!isAudioTrack(track) && (
          <Button className="mini compact !bg-violet font-bold text-white" onClick={() => openEditor(track.id)} aria-label={`Editar ${track.name}`}>
            {track.kind === "drum" ? "Pads" : "Keys"}
          </Button>
        )}
        <Button
          className={`mini compact ${track.mute ? "btn-ms-mute" : ""}`}
          aria-pressed={track.mute}
          onClick={() => patch({ mute: !track.mute })}
          aria-label="Silenciar"
          title="Mute"
        >
          M
        </Button>
        <Button
          className={`mini compact ${track.solo ? "btn-ms-solo" : ""}`}
          aria-pressed={track.solo}
          onClick={() => patch({ solo: !track.solo })}
          aria-label="Solo"
          title="Solo"
        >
          S
        </Button>
        <Button className="mini compact" active={track.locked} onClick={() => patch({ locked: !track.locked })} aria-label="Bloquear edición" title="Bloquear edición">
          <Icon name="lock" size={12} />
        </Button>
        {isAudioTrack(track) && (
          <Button
            className="mini compact font-black tracking-wide"
            active={isEazyVoiceActive(track)}
            onClick={() => openEazyVoice(track.id)}
            aria-label={`Abrir EAZY VOICE en ${track.name}`}
            title="Plugin vocal EAZY VOICE"
          >
            ♥ VOICE
          </Button>
        )}
        <span className="ml-auto hidden text-[10px] font-medium tracking-wider text-mute uppercase min-[420px]:block">
          {track.kind === "drum" ? "Batería" : track.kind === "synth" ? "Synth" : "Audio"}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Slider aria-label="Volumen de pista" className="compact min-w-0 flex-1" min={0} max={1.5} step={0.01} value={track.volume} onValue={(v) => update(patchTrack(track.id, { volume: v }))} />
      </div>
      <LevelMeter trackId={track.id} horizontal />
    </div>
  );
}
