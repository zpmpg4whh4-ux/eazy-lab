"use client";
import { snapBeat, trimNoteEnd, trimNoteStart } from "@/lib/audio/edit";
import { openEditor, useUi } from "@/lib/store/actions";
import { patchNoteClip, useStore } from "@/lib/store/useProjectStore";
import { DRUM_SOUNDS, NoteClip, PATTERN_BEATS, Track } from "@/lib/types";

/** Miniatura del contenido: golpes del patrón o notas. */
function Preview({ clip }: { clip: NoteClip }) {
  const pattern = useStore((s) => s.project!.patterns.find((p) => p.id === clip.patternId));
  const marks: { x: number; y: number; w: number }[] = [];
  if (pattern) {
    for (let i = Math.ceil(clip.offset * 4); i < (clip.offset + clip.length) * 4; i++) {
      DRUM_SOUNDS.forEach((s, row) => {
        if (pattern.steps[s.id][i % (PATTERN_BEATS * 4)]) marks.push({ x: i / 4 - clip.offset, y: row / DRUM_SOUNDS.length, w: 0.18 });
      });
    }
  } else {
    const notes = clip.notes ?? [];
    const low = Math.min(...notes.map((n) => n.pitch));
    const range = Math.max(12, Math.max(...notes.map((n) => n.pitch)) - low + 1);
    for (const n of notes) {
      const x = n.start - clip.offset;
      if (x >= 0 && x < clip.length) marks.push({ x, y: 1 - (n.pitch - low + 1) / range, w: Math.min(n.length, clip.length - x) });
    }
  }
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-1 top-4 h-[calc(100%-1.25rem)] w-full" viewBox={`0 0 ${clip.length} 1`} preserveAspectRatio="none">
      {marks.map((m, i) => (
        <rect key={i} x={m.x} y={m.y * 0.9} width={m.w} height={0.09} fill="white" />
      ))}
    </svg>
  );
}

export default function NoteClipView({ clip, track, laneHeight }: { clip: NoteClip; track: Track; laneHeight: number }) {
  const pxPerBeat = useUi((s) => s.pxPerBeat);
  const selected = useStore((s) => s.selectedClip === clip.id);
  const width = clip.length * pxPerBeat;

  const drag = (mode: "move" | "start" | "end") => (e: React.PointerEvent) => {
    e.stopPropagation();
    const s = useStore.getState();
    const wasSelected = s.selectedClip === clip.id;
    s.select(clip.id, track.id);
    // Con el panel abierto, seleccionar otro clip de instrumento lo muestra en él.
    if (useUi.getState().editor) openEditor(track.id, clip.id);
    if (track.locked || e.button > 0 || (e.pointerType === "touch" && !wasSelected)) return;
    const el = e.currentTarget as HTMLElement;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - e.clientX) < 4 && Math.abs(ev.clientY - e.clientY) < 8) return;
      if (!moved) s.checkpoint();
      moved = true;
      const delta = (ev.clientX - e.clientX) / pxPerBeat;
      const snap = useUi.getState().snap;
      let patch: Partial<NoteClip>;
      if (mode === "move") {
        const lane = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n instanceof HTMLElement && n.dataset.lane) as HTMLElement | undefined;
        const target = useStore.getState().project!.tracks.find((t) => t.id === lane?.dataset.lane && !t.locked && t.kind === track.kind);
        patch = { startBeat: Math.max(0, snapBeat(clip.startBeat + delta, snap)), ...(target && { trackId: target.id }) };
      } else if (mode === "start") patch = trimNoteStart(clip, snapBeat(clip.startBeat + delta, snap));
      else patch = trimNoteEnd(clip, snapBeat(clip.startBeat + clip.length + delta, snap));
      useStore.getState().update(patchNoteClip(clip.id, patch));
      const target = patch.trackId;
      if (target && useUi.getState().editor) useUi.setState({ editor: target });
    };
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
      data-testid="note-clip"
      data-name={clip.name}
      onPointerDown={drag("move")}
      onDoubleClick={(e) => {
        e.stopPropagation();
        openEditor(track.id, clip.id);
      }}
      className={`absolute top-1 overflow-hidden rounded-md border ${selected ? "z-10 border-white" : "border-black/40"} ${track.locked ? "cursor-default" : "cursor-grab"}`}
      style={{ left: clip.startBeat * pxPerBeat, width, height: laneHeight - 8, background: `${track.color}66`, touchAction: selected && !track.locked ? "none" : "pan-x pan-y" }}
    >
      <div className="pointer-events-none absolute left-2 top-0 truncate text-[10px] font-medium">{clip.name}</div>
      <Preview clip={clip} />
      {!track.locked && selected && width > 24 && (
        <>
          <div data-testid="trim-start" onPointerDown={drag("start")} className="absolute inset-y-0 left-0 w-3 cursor-ew-resize touch-none bg-white/60" />
          <div data-testid="trim-end" onPointerDown={drag("end")} className="absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none bg-white/60" />
        </>
      )}
    </div>
  );
}
