"use client";
import { useEffect, useRef, useState } from "react";
import { secToBeats, snapBeat } from "@/lib/audio/edit";
import { engine } from "@/lib/audio/engine";
import { songEndBeat } from "@/lib/audio/scheduler";
import { addInstrument, addNoteClip, addTrack, importFiles, isAudioTrack, useUi } from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import AudioClip from "./AudioClip";
import NoteClipView from "./NoteClipView";
import { drawWaveform } from "./waveform";
import TrackHeader from "./TrackHeader";
import { Button, Icon } from "./ui";

const LANE = 124; // alto de pista: la cabecera (nombre, botones, volumen, medidor) debe caber sin solaparse

function RecordingClip({ pxPerBeat, bpm }: { pxPerBeat: number; bpm: number }) {
  const rec = useUi((s) => s.recording)!;
  const ref = useRef<HTMLCanvasElement>(null);
  const seconds = rec.peaks.length * 0.05;
  const width = Math.max(2, ((seconds * bpm) / 60) * pxPerBeat);
  const count = rec.peaks.length;
  useEffect(() => {
    drawWaveform(ref.current!, width, LANE - 8, (f) => rec.peaks[Math.floor(f * count)] ?? 0, "#ff2ee6");
  }, [count, width, rec.peaks]);
  return (
    <div data-testid="recording-clip" className="pointer-events-none absolute top-1 z-10 overflow-hidden rounded-md bg-red-600/60 ring-1 ring-red-400" style={{ left: rec.startBeat * pxPerBeat, width, height: LANE - 8 }}>
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
}

export default function Timeline() {
  const project = useStore((s) => s.project)!;
  const { pxPerBeat, recording, snap } = useUi();
  const playhead = useRef<HTMLDivElement>(null);
  const rulerHead = useRef<HTMLDivElement>(null);
  const miniHead = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 0 });
  const beats = Math.ceil((Math.max(songEndBeat(project), project.loop.endBeat, recording ? engine.getPositionBeats() : 0) + 32) / 4) * 4;
  const width = beats * pxPerBeat;
  const barStep = pxPerBeat < 16 ? 4 : pxPerBeat < 24 ? 2 : 1;
  const empty = project.clips.length === 0 && project.noteClips.length === 0;

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const beat = engine.getPositionBeats();
      const x = beat * useUi.getState().pxPerBeat;
      if (playhead.current) playhead.current.style.transform = `translateX(${x}px)`;
      if (rulerHead.current) rulerHead.current.style.transform = `translateX(${x}px)`;
      if (miniHead.current) miniHead.current.style.left = `${Math.min(100, (beat / Math.max(1, beats)) * 100)}%`;
      const el = scroller.current;
      if (el && engine.playing) {
        const head = el.querySelector<HTMLElement>("[data-corner]")!.offsetWidth;
        if (x > el.scrollLeft + el.clientWidth - head - 16 || x < el.scrollLeft) el.scrollLeft = Math.max(0, x - 16);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [beats]);

  const syncView = () => {
    const el = scroller.current;
    if (!el) return;
    const head = el.querySelector<HTMLElement>("[data-corner]")?.offsetWidth ?? 0;
    setView({ left: el.scrollLeft / pxPerBeat, width: Math.max(0, el.clientWidth - head) / pxPerBeat });
  };
  useEffect(syncView, [pxPerBeat, beats]);

  const beatAt = (e: React.MouseEvent) => (e.clientX - e.currentTarget.getBoundingClientRect().left) / pxPerBeat;
  const { loop } = project;
  const trackIndex = new Map(project.tracks.map((t, i) => [t.id, i]));
  const trackColor = new Map(project.tracks.map((t) => [t.id, t.color]));

  return (
    <div ref={scroller} onScroll={syncView} className="timeline relative min-h-0 flex-1 overflow-auto bg-[#080508]">
      <div className="relative min-h-full" style={{ width: `calc(var(--head) + ${width}px)` }}>
        {/* Minimapa + regla, fijos arriba al desplazar. */}
        <div className="sticky top-0 z-30 bg-ink shadow-[0_10px_24px_rgba(0,0,0,0.45)]">
          <div className="flex h-7">
            <div data-corner className="sticky left-0 z-10 flex w-[var(--head)] shrink-0 items-center gap-1.5 border-b border-r border-line bg-panel px-2.5">
              <Icon name="grid" size={13} />
              <span className="text-[10px] font-bold tracking-[0.18em] text-mute uppercase">Proyecto</span>
              <span className="ml-auto hidden font-mono text-[10px] text-mute tabular-nums min-[420px]:block">{Math.ceil(beats / 4)} comp.</span>
            </div>
            {/* Overview: clips como bloques, ventana visible y cabezal. Clic = ir ahí. */}
            <div
              data-testid="minimap"
              role="button"
              aria-label="Minimapa del proyecto: toca para moverte"
              className="relative min-w-0 flex-1 cursor-pointer overflow-hidden border-b border-line bg-[#0d0810]"
              style={{ width }}
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const beat = ((e.clientX - rect.left) / rect.width) * beats;
                const el = scroller.current;
                if (el) el.scrollLeft = Math.max(0, beat * pxPerBeat - el.clientWidth / 3);
                if (!recording) engine.seek(Math.max(0, snapBeat(beat, snap)));
              }}
            >
              {loop.on && (
                <div
                  className="absolute inset-y-0 bg-violet/25"
                  style={{ left: `${(loop.startBeat / beats) * 100}%`, width: `${((loop.endBeat - loop.startBeat) / beats) * 100}%` }}
                />
              )}
              {project.clips.map((c) => (
                <div
                  key={c.id}
                  className="absolute h-[5px] rounded-sm opacity-80"
                  style={{
                    left: `${(c.startBeat / beats) * 100}%`,
                    width: `${Math.max(0.4, (secToBeats(c.duration, project.bpm) / beats) * 100)}%`,
                    top: 3 + (trackIndex.get(c.trackId) ?? 0) * 6,
                    background: trackColor.get(c.trackId),
                  }}
                />
              ))}
              {project.noteClips.map((c) => (
                <div
                  key={c.id}
                  className="absolute h-[5px] rounded-sm opacity-80"
                  style={{
                    left: `${(c.startBeat / beats) * 100}%`,
                    width: `${Math.max(0.4, (c.length / beats) * 100)}%`,
                    top: 3 + (trackIndex.get(c.trackId) ?? 0) * 6,
                    background: trackColor.get(c.trackId),
                  }}
                />
              ))}
              <div
                className="pointer-events-none absolute inset-y-0 rounded-sm border border-white/35 bg-white/[0.04]"
                style={{ left: `${(view.left / beats) * 100}%`, width: `${Math.min(100, (view.width / beats) * 100)}%` }}
              />
              <div ref={miniHead} className="pointer-events-none absolute inset-y-0 w-px bg-neon shadow-[0_0_6px_rgba(255,46,230,0.9)]" style={{ left: 0 }} />
            </div>
          </div>

          <div className="flex h-9">
            <div className="sticky left-0 z-10 flex w-[var(--head)] shrink-0 items-center border-b border-r border-line bg-panel px-2.5">
              <span className="text-[10px] font-bold tracking-[0.18em] text-mute uppercase">Pistas</span>
              <span className="ml-auto font-mono text-[10px] text-mute tabular-nums">{project.bpm} BPM</span>
            </div>
            <div
              data-testid="ruler"
              className="relative shrink-0 cursor-pointer overflow-hidden border-b border-line bg-[#100a13]"
              style={{
                width,
                backgroundImage:
                  "linear-gradient(to right, rgba(255,125,240,0.22) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px)",
                backgroundSize: `${pxPerBeat * 4}px 100%, ${pxPerBeat}px 55%`,
                backgroundRepeat: "repeat-x",
                backgroundPosition: "bottom left",
              }}
              onPointerDown={(e) => !recording && engine.seek(Math.max(0, snapBeat(beatAt(e), snap)))}
            >
              {loop.on && (
                <div
                  className="pointer-events-none absolute inset-y-0 border-x border-neon/70 bg-violet/20"
                  style={{ left: loop.startBeat * pxPerBeat, width: (loop.endBeat - loop.startBeat) * pxPerBeat }}
                >
                  <span className="absolute top-0.5 right-1 text-[8px] font-black tracking-widest text-violet-soft">LOOP</span>
                </div>
              )}
              {Array.from({ length: Math.ceil(beats / 4 / barStep) }, (_, i) => (
                <span
                  key={i}
                  className="pointer-events-none absolute top-1 pl-1.5 font-mono text-[11px] font-bold text-white/75 tabular-nums"
                  style={{ left: i * barStep * 4 * pxPerBeat }}
                >
                  {i * barStep + 1}
                </span>
              ))}
              <div ref={rulerHead} className="pointer-events-none absolute top-0 left-0 z-10">
                <div className="h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[8px] border-x-transparent border-t-neon drop-shadow-[0_0_5px_rgba(255,46,230,0.9)]" />
              </div>
            </div>
          </div>
        </div>

        {project.tracks.map((track, index) => (
          <div key={track.id} className="flex">
            <TrackHeader track={track} height={LANE} />
            <div
              data-lane={track.id}
              className="lane relative shrink-0 border-b border-line"
              style={{
                width,
                height: LANE,
                backgroundSize: `${pxPerBeat * 4}px 100%, ${pxPerBeat}px 100%`,
                backgroundColor: index % 2 ? "#0c080d" : "#09060a",
              }}
              onPointerDown={(e) => e.target === e.currentTarget && useStore.getState().select(null, track.id)}
              onDoubleClick={(e) => e.target === e.currentTarget && !isAudioTrack(track) && addNoteClip(track.id, Math.floor(beatAt(e) / 4) * 4)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void importFiles([...e.dataTransfer.files], track.id, Math.max(0, snapBeat(beatAt(e), snap)));
              }}
            >
              {loop.on && (
                <div
                  className="pointer-events-none absolute inset-y-0 bg-violet/[0.07]"
                  style={{ left: loop.startBeat * pxPerBeat, width: (loop.endBeat - loop.startBeat) * pxPerBeat }}
                />
              )}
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

        {empty && (
          <div className="pointer-events-none sticky left-[var(--head)] z-10 -mt-[calc(124px*1)] flex w-[calc(100vw-var(--head))] justify-center px-4" style={{ marginTop: -LANE * Math.min(2, project.tracks.length) }}>
            <div className="anim-fade card pointer-events-auto mt-6 max-w-sm p-4 text-center shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-192.png`} alt="Logo de EAZY LAB" className="mx-auto mb-2 h-12 w-12 rounded-xl" />
              <p className="font-semibold">Tu próximo hit empieza aquí</p>
              <p className="mt-1 text-sm text-mute">
                Graba tu voz con el botón rojo, importa un audio o crea una plantilla de reguetón/trap desde Proyectos.
              </p>
            </div>
          </div>
        )}

        <div className="sticky left-0 flex w-[var(--head)] flex-col gap-1.5 p-2">
          <Button className="w-full" onClick={addTrack}>
            <Icon name="plus" size={14} /> Pista
          </Button>
          <Button className="w-full" onClick={() => addInstrument("drum")}>
            <Icon name="drum" size={14} /> Batería
          </Button>
          <Button className="w-full" onClick={() => addInstrument("synth")}>
            <Icon name="keys" size={14} /> Synth
          </Button>
        </div>
        <div ref={playhead} data-testid="playhead" className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-neon shadow-[0_0_8px_rgba(255,46,230,0.9)]" style={{ left: "var(--head)" }} />
      </div>
    </div>
  );
}
