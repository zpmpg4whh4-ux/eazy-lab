"use client";
import { useEffect, useRef, useState } from "react";
import { clamp, quantizeNotes, snapBeat } from "@/lib/audio/edit";
import { engine } from "@/lib/audio/engine";
import { HIGH_PITCH, inScale, isBlackKey, LOW_PITCH, noteName } from "@/lib/midi/pianoRoll";
import { useUi } from "@/lib/store/actions";
import { patchNoteClip, useStore } from "@/lib/store/useProjectStore";
import { Note, NoteClip, Track, uid } from "@/lib/types";
import { Button, Icon, Slider } from "./ui";

const ROW = 22;
const BEAT = 56;
const PITCHES = Array.from({ length: HIGH_PITCH - LOW_PITCH + 1 }, (_, i) => HIGH_PITCH - i);

export default function PianoRoll({ track, clip }: { track: Track; clip: NoteClip }) {
  const key = useStore((s) => s.project!.key);
  const { commit, update } = useStore.getState();
  const selectedNote = useUi((s) => s.selectedNote);
  const [grid, setGrid] = useState(0.25);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const notes = clip.notes ?? [];
  const note = notes.find((n) => n.id === selectedNote);
  const width = (clip.offset + clip.length) * BEAT;

  // Al abrir, centra la octava central (C4).
  useEffect(() => {
    scroller.current!.scrollTop = (HIGH_PITCH - 72) * ROW;
  }, [clip.id]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const local = engine.getPositionBeats() - clip.startBeat + clip.offset;
      const visible = local >= clip.offset && local <= clip.offset + clip.length;
      if (head.current) {
        head.current.style.display = visible ? "block" : "none";
        head.current.style.transform = `translateX(${local * BEAT}px)`;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [clip.startBeat, clip.offset, clip.length]);

  const latest = () => useStore.getState().project!.noteClips.find((c) => c.id === clip.id)!.notes ?? [];
  const setNotes = (next: Note[]) => patchNoteClip(clip.id, { notes: next });
  const audition = (pitch: number, velocity = 0.8) => void engine.auditionNote(track.id, { pitch }, velocity);
  const select = (id: string | null) => useUi.setState({ selectedNote: id });

  const create = (e: React.MouseEvent) => {
    if (e.target !== e.currentTarget || track.locked) return;
    const r = e.currentTarget.getBoundingClientRect();
    const start = Math.floor((e.clientX - r.left) / BEAT / grid) * grid;
    const pitch = HIGH_PITCH - Math.floor((e.clientY - r.top) / ROW);
    const created: Note = { id: uid(), pitch, start, length: Math.max(grid, 0.25), velocity: 0.8 };
    commit(setNotes([...latest(), created]));
    select(created.id);
    audition(pitch);
  };

  const drag = (orig: Note, mode: "move" | "resize") => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    select(orig.id);
    if (mode === "move") audition(orig.pitch, orig.velocity);
    if (track.locked) return;
    let moved = false;
    let lastPitch = orig.pitch;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - e.clientX) < 4 && Math.abs(ev.clientY - e.clientY) < 6) return;
      if (!moved) useStore.getState().checkpoint();
      moved = true;
      const delta = (ev.clientX - e.clientX) / BEAT;
      let patch: Partial<Note>;
      if (mode === "resize") patch = { length: Math.max(grid, snapBeat(orig.length + delta, grid)) };
      else {
        const pitch = clamp(orig.pitch - Math.round((ev.clientY - e.clientY) / ROW), LOW_PITCH, HIGH_PITCH);
        if (pitch !== lastPitch) audition((lastPitch = pitch), orig.velocity);
        // Se conserva el desfase de la nota: solo el desplazamiento sigue la cuadrícula.
        patch = { pitch, start: Math.max(0, orig.start + snapBeat(delta, grid)) };
      }
      useStore.getState().update(setNotes(latest().map((n) => (n.id === orig.id ? { ...n, ...patch } : n))));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const edit = (patch: Partial<Note>) => setNotes(latest().map((n) => (n.id === note!.id ? { ...n, ...patch } : n)));
  const transpose = (by: number) => {
    const pitch = clamp(note!.pitch + by, LOW_PITCH, HIGH_PITCH);
    commit(edit({ pitch }));
    audition(pitch);
  };

  return (
    <div data-testid="piano-roll" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-2 py-1">
        <select aria-label="Rejilla de notas" className="field" value={grid} onChange={(e) => setGrid(Number(e.target.value))}>
          <option value={1}>1/4</option>
          <option value={0.5}>1/8</option>
          <option value={0.25}>1/16</option>
          <option value={0.125}>1/32</option>
        </select>
        <Button disabled={!notes.length || track.locked} onClick={() => commit(setNotes(quantizeNotes(latest(), grid, note?.id)))}>
          Cuantizar {note ? "nota" : "todo"}
        </Button>
        <label className="flex shrink-0 items-center gap-1 text-xs text-mute">
          Compases
          <input
            key={clip.length}
            aria-label="Compases del clip"
            className="field w-14"
            type="number"
            min={1}
            max={64}
            defaultValue={Math.round((clip.length / 4) * 100) / 100}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            onBlur={(e) => {
              const length = clamp(Number(e.target.value), 0.25, 64) * 4;
              if (Number.isFinite(length) && length !== clip.length) commit(patchNoteClip(clip.id, { length }));
            }}
          />
        </label>
        {note && !track.locked && (
          <>
            <span className="shrink-0 text-xs">{noteName(note.pitch)}</span>
            <Button aria-label="Bajar semitono" onClick={() => transpose(-1)}>−</Button>
            <Button aria-label="Subir semitono" onClick={() => transpose(1)}>+</Button>
            <label className="flex shrink-0 items-center gap-1 text-xs text-mute">
              Velocity {Math.round(note.velocity * 127)}
              <Slider aria-label="Velocity" className="w-24" min={0.05} max={1} step={0.01} value={note.velocity} onValue={(v) => update(edit({ velocity: v }))} />
            </label>
            <Button
              aria-label="Eliminar nota"
              onClick={() => {
                commit(setNotes(latest().filter((n) => n.id !== note.id)));
                select(null);
              }}
            >
              <Icon name="trash" />
            </Button>
          </>
        )}
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-auto">
        <div className="relative flex w-max" style={{ height: PITCHES.length * ROW }}>
          <div className="sticky left-0 z-20 w-12 shrink-0">
            {PITCHES.map((p) => (
              <button
                key={p}
                type="button"
                aria-label={`Tecla ${noteName(p)}`}
                onClick={() => audition(p)}
                className={`block w-full border-b border-black/40 pr-1 text-right text-[10px] ${isBlackKey(p) ? "bg-[#222] text-mute" : "bg-[#ddd] text-black"}`}
                style={{ height: ROW }}
              >
                {p % 12 === 0 || inScale(p, key) ? noteName(p) : ""}
              </button>
            ))}
          </div>
          <div
            data-testid="note-grid"
            onClick={create}
            className="relative cursor-crosshair"
            style={{
              width: width + BEAT,
              backgroundImage: `linear-gradient(to right, #3a3a44 1px, transparent 1px), linear-gradient(to right, #24242a 1px, transparent 1px)`,
              backgroundSize: `${BEAT * 4}px 100%, ${BEAT * grid}px 100%`,
            }}
          >
            {PITCHES.map((p, i) => (
              <div key={p} className={`pointer-events-none absolute inset-x-0 border-b border-black/60 ${inScale(p, key) ? "bg-violet/10" : ""}`} style={{ top: i * ROW, height: ROW }} />
            ))}
            {/* Zonas fuera del clip: se ven, pero no suenan. */}
            <div className="pointer-events-none absolute inset-y-0 left-0 bg-black/50" style={{ width: clip.offset * BEAT }} />
            <div className="pointer-events-none absolute inset-y-0 bg-black/50" style={{ left: width, width: BEAT }} />
            {notes.map((n) => (
              <div
                key={n.id}
                data-testid="note"
                data-pitch={n.pitch}
                onPointerDown={drag(n, "move")}
                className={`absolute z-10 touch-none rounded border ${n.id === selectedNote ? "border-white" : "border-black/50"}`}
                style={{ left: n.start * BEAT, width: Math.max(8, n.length * BEAT - 1), top: (HIGH_PITCH - n.pitch) * ROW + 1, height: ROW - 2, background: track.color, opacity: 0.4 + n.velocity * 0.6 }}
              >
                <div data-testid="note-resize" onPointerDown={drag(n, "resize")} className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize bg-white/60" />
              </div>
            ))}
            <div ref={head} className="pointer-events-none absolute inset-y-0 left-0 z-10 w-px bg-violet-soft" />
          </div>
        </div>
      </div>
    </div>
  );
}
