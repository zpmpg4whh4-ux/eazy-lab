"use client";
import { useEffect, useRef } from "react";
import { snapBeat } from "@/lib/audio/edit";
import { engine } from "@/lib/audio/engine";
import { songEndBeat } from "@/lib/audio/scheduler";
import { addNoteClip, addTrack, importFiles, isAudioTrack, useUi } from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import AudioClip from "./AudioClip";
import NoteClipView from "./NoteClipView";
import TrackHeader from "./TrackHeader";
import { Button } from "./ui";

const LANE = 92;

function RecordingClip({ pxPerBeat, bpm }: { pxPerBeat: number; bpm: number }) {
  const rec = useUi((s) => s.recording)!;
  const ref = useRef<HTMLCanvasElement>(null);
  const seconds = rec.peaks.length * 0.05;
  const width = Math.max(2, ((seconds * bpm) / 60) * pxPerBeat);
  const count = rec.peaks.length;
  useEffect(() => {
    const c = ref.current!;
    c.width = Math.min(4000, Math.round(width));
    c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    for (let x = 0; x < c.width; x++) {
      const h = Math.max(1, Math.min(1, rec.peaks[Math.floor((x / c.width) * count)] ?? 0) * 64);
      g.fillRect(x, (64 - h) / 2, 1, h);
    }
  }, [count, width, rec.peaks]);
  return (
    <div data-testid="recording-clip" className="pointer-events-none absolute top-1 z-10 overflow-hidden rounded-md bg-red-600/60" style={{ left: rec.startBeat * pxPerBeat, width, height: LANE - 8 }}>
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
}

export default function Timeline() {
  const project = useStore((s) => s.project)!;
  const { pxPerBeat, recording, snap } = useUi();
  const playhead = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const beats = Math.ceil((Math.max(songEndBeat(project), project.loop.endBeat, recording ? engine.getPositionBeats() : 0) + 32) / 4) * 4;
  const width = beats * pxPerBeat;
  const barStep = pxPerBeat < 16 ? 4 : 1;

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const x = engine.getPositionBeats() * useUi.getState().pxPerBeat;
      if (playhead.current) playhead.current.style.transform = `translateX(${x}px)`;
      const el = scroller.current;
      if (el && engine.playing) {
        const head = el.querySelector<HTMLElement>("[data-corner]")!.offsetWidth;
        if (x > el.scrollLeft + el.clientWidth - head - 16 || x < el.scrollLeft) el.scrollLeft = Math.max(0, x - 16);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  const beatAt = (e: React.MouseEvent) => (e.clientX - e.currentTarget.getBoundingClientRect().left) / pxPerBeat;
  const { loop } = project;

  return (
    <div ref={scroller} className="timeline relative min-h-0 flex-1 overflow-auto">
      <div className="relative min-h-full" style={{ width: `calc(var(--head) + ${width}px)` }}>
        <div className="sticky top-0 z-30 flex h-8 bg-ink">
          <div data-corner className="sticky left-0 z-10 w-[var(--head)] shrink-0 border-b border-r border-line bg-panel" />
          <div
            data-testid="ruler"
            className="relative cursor-pointer border-b border-line"
            style={{ width }}
            onPointerDown={(e) => !recording && engine.seek(Math.max(0, snapBeat(beatAt(e), snap)))}
          >
            {Array.from({ length: Math.ceil(beats / 4 / barStep) }, (_, i) => (
              <span key={i} className="pointer-events-none absolute top-1 border-l border-line pl-1 text-[10px] text-mute" style={{ left: i * barStep * 4 * pxPerBeat, height: 24 }}>
                {i * barStep + 1}
              </span>
            ))}
            {loop.on && <div className="pointer-events-none absolute bottom-0 h-1.5 bg-violet" style={{ left: loop.startBeat * pxPerBeat, width: (loop.endBeat - loop.startBeat) * pxPerBeat }} />}
          </div>
        </div>

        {project.tracks.map((track) => (
          <div key={track.id} className="flex">
            <TrackHeader track={track} height={LANE} />
            <div
              data-lane={track.id}
              className="lane relative border-b border-line"
              style={{ width, height: LANE, backgroundSize: `${pxPerBeat * 4}px 100%, ${pxPerBeat}px 100%` }}
              onPointerDown={(e) => e.target === e.currentTarget && useStore.getState().select(null, track.id)}
              onDoubleClick={(e) => e.target === e.currentTarget && !isAudioTrack(track) && addNoteClip(track.id, Math.floor(beatAt(e) / 4) * 4)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void importFiles([...e.dataTransfer.files], track.id, Math.max(0, snapBeat(beatAt(e), snap)));
              }}
            >
              {project.clips
                .filter((c) => c.trackId === track.id)
                .map((c) => (
                  <AudioClip key={c.id} clip={c} track={track} bpm={project.bpm} laneHeight={LANE} />
                ))}
              {project.noteClips
                .filter((c) => c.trackId === track.id)
                .map((c) => (
                  <NoteClipView key={c.id} clip={c} track={track} laneHeight={LANE} />
                ))}
              {recording?.trackId === track.id && <RecordingClip pxPerBeat={pxPerBeat} bpm={project.bpm} />}
            </div>
          </div>
        ))}

        <div className="sticky left-0 w-[var(--head)] p-2">
          <Button className="w-full" onClick={addTrack}>+ Añadir pista</Button>
        </div>
        <div ref={playhead} data-testid="playhead" className="pointer-events-none absolute bottom-0 top-0 z-10 w-px bg-neon shadow-[0_0_8px_rgba(255,46,230,0.9)]" style={{ left: "var(--head)" }} />
      </div>
    </div>
  );
}
