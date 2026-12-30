"use client";
import { useEffect, useRef } from "react";
import { secToBeats, snapBeat, trimEnd, trimStart } from "@/lib/audio/edit";
import { peaksCache, useUi } from "@/lib/store/actions";
import { patchClip, useStore } from "@/lib/store/useProjectStore";
import { Clip, PEAKS_PER_SECOND, Track } from "@/lib/types";
import { drawWaveform } from "./waveform";

function Waveform({ clip, width, height, color }: { clip: Clip; width: number; height: number; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const data = peaksCache.get(clip.assetId);
    if (!data) {
      canvas.width = 1;
      canvas.height = 1;
      return;
    }
    const from = clip.offset * PEAKS_PER_SECOND;
    const span = clip.duration * PEAKS_PER_SECOND;
    drawWaveform(
      canvas,
      width,
      height,
      (fraction) => {
        const i = Math.floor(from + fraction * span);
        return (data.peaks[i] ?? 0) * clip.gain;
      },
      color,
    );
  }, [clip.assetId, clip.offset, clip.duration, clip.gain, width, height, color]);
  return <canvas ref={ref} className="pointer-events-none h-full w-full" />;
}

export default function AudioClip({ clip, track, bpm, laneHeight }: { clip: Clip; track: Track; bpm: number; laneHeight: number }) {
  const pxPerBeat = useUi((s) => s.pxPerBeat);
  const selected = useStore((s) => s.selectedClip === clip.id);
  const width = secToBeats(clip.duration, bpm) * pxPerBeat;
  const missing = !peaksCache.has(clip.assetId);

  const drag = (mode: "move" | "start" | "end") => (e: React.PointerEvent) => {
    e.stopPropagation();
    const s = useStore.getState();
    // En pantallas táctiles el primer toque solo selecciona, para poder desplazar el timeline.
    const wasSelected = s.selectedClip === clip.id;
    s.select(clip.id, track.id);
    if (track.locked || e.button > 0 || (e.pointerType === "touch" && !wasSelected)) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const orig = clip;
    const endBeat = orig.startBeat + secToBeats(orig.duration, bpm);
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4 && Math.abs(ev.clientY - e.clientY) < 8) return;
      if (!moved) s.checkpoint();
      moved = true;
      const delta = (ev.clientX - x0) / pxPerBeat;
      const snap = useUi.getState().snap;
      let patch: Partial<Clip>;
      if (mode === "move") {
        const lane = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n instanceof HTMLElement && n.dataset.lane) as HTMLElement | undefined;
        const target = useStore.getState().project!.tracks.find((t) => t.id === lane?.dataset.lane && !t.locked && (!t.kind || t.kind === "audio"));
        patch = { startBeat: Math.max(0, snapBeat(orig.startBeat + delta, snap)), ...(target && { trackId: target.id }) };
      } else if (mode === "start") {
        patch = trimStart(orig, snapBeat(orig.startBeat + delta, snap), bpm);
      } else {
        patch = trimEnd(orig, snapBeat(endBeat + delta, snap), bpm, peaksCache.get(orig.assetId)?.duration ?? orig.offset + orig.duration);
      }
      useStore.getState().update(patchClip(orig.id, patch));
    };
    // Se escucha en window porque el clip puede cambiar de pista (y de nodo) durante el arrastre.
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <div
      data-testid="clip"
      data-name={clip.name}
      onPointerDown={drag("move")}
      className={`absolute top-1 overflow-hidden rounded-md border ${selected ? "z-10 border-neon shadow-[0_0_14px_rgba(255,46,230,0.55)]" : "border-black/40"} ${track.locked ? "cursor-default" : "cursor-grab"}`}
      style={{
        left: clip.startBeat * pxPerBeat,
        width,
        height: laneHeight - 8,
        background: `linear-gradient(180deg, ${track.color}59, rgba(5,5,5,0.72) 55%, ${track.color}40)`,
        touchAction: selected && !track.locked ? "none" : "pan-x pan-y",
      }}
    >
      <div className="pointer-events-none absolute left-1.5 top-1 z-10 max-w-[calc(100%-0.75rem)] truncate rounded bg-black/45 px-1.5 py-px text-[10px] font-medium">{missing ? "⚠ Audio faltante" : clip.name}</div>
      <Waveform clip={clip} width={width} height={laneHeight - 8} color={track.color} />
      {!track.locked && selected && width > 24 && (
        <>
          <div data-testid="trim-start" onPointerDown={drag("start")} className="absolute inset-y-0 left-0 w-3 cursor-ew-resize touch-none bg-white/60" />
          <div data-testid="trim-end" onPointerDown={drag("end")} className="absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none bg-white/60" />
        </>
      )}
    </div>
  );
}
