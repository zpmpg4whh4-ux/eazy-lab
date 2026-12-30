"use client";
import { useEffect, useRef } from "react";
import { beatsToSec } from "@/lib/audio/edit";
import { engine } from "@/lib/audio/engine";
import * as a from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import { Button, Icon } from "./ui";

export default function Transport() {
  const { playing, recording, metronome, snap, lastTake, mixerOpen } = a.useUi();
  const project = useStore((s) => s.project)!;
  const { past, future, undo, redo, selectedClip } = useStore();
  const clock = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const beat = engine.getPositionBeats();
      const sec = beatsToSec(beat, useStore.getState().project!.bpm);
      if (clock.current) {
        clock.current.textContent = `${Math.floor(beat / 4) + 1}.${(Math.floor(beat) % 4) + 1} · ${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, "0")}`;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="flex items-center gap-2 overflow-x-auto border-b border-line py-2 pr-3 pl-3">
      {/* Siempre visibles, aunque la barra se desplace en el móvil. */}
      <div className="sticky -left-3 z-10 -ml-3 flex shrink-0 gap-2 bg-ink pl-3 pr-1">
        <Button onClick={a.togglePlay} aria-label={playing ? "Pausar" : "Reproducir"} title="Espacio">
          <Icon name={playing ? "pause" : "play"} />
        </Button>
        <Button onClick={a.stop} aria-label="Detener" title="Enter">
          <Icon name="stop" />
        </Button>
        <Button onClick={a.toggleRecord} aria-label="Grabar" title="R" className={recording ? "!bg-red-600 text-white animate-pulse" : "text-red-500"}>
          <Icon name="record" />
        </Button>
      </div>
      <div ref={clock} data-testid="clock" className="w-32 shrink-0 text-center font-mono text-sm tabular-nums" />
      <Button active={project.loop.on} onClick={a.toggleLoop} aria-label="Loop" title="L">
        <Icon name="loop" />
      </Button>
      <Button active={metronome} onClick={a.toggleMetronome} aria-label="Metrónomo" title="M">
        <Icon name="metronome" />
      </Button>
      <span className="sep" />
      <Button onClick={a.addTrack}>
        <Icon name="plus" /> Pista
      </Button>
      <Button onClick={() => a.addInstrument("drum")}>
        <Icon name="plus" /> Batería
      </Button>
      <Button onClick={() => a.addInstrument("synth")}>
        <Icon name="plus" /> Synth
      </Button>
      <Button onClick={() => file.current?.click()}>
        <Icon name="import" /> Importar
      </Button>
      <input
        ref={file}
        data-testid="file-input"
        type="file"
        multiple
        hidden
        accept="audio/*,.wav,.mp3,.ogg,.flac"
        onChange={(e) => {
          void a.importFiles([...e.target.files!]);
          e.target.value = "";
        }}
      />
      <span className="sep" />
      <Button onClick={a.splitSelected} disabled={!selectedClip} aria-label="Cortar en el cursor" title="Cortar en el cursor (S)">
        <Icon name="cut" />
      </Button>
      <Button onClick={a.duplicateSelected} disabled={!selectedClip} aria-label="Duplicar clip" title="Ctrl/⌘ + D">
        <Icon name="copy" />
      </Button>
      <Button onClick={a.deleteSelected} disabled={!selectedClip} aria-label="Eliminar clip" title="Supr">
        <Icon name="trash" />
      </Button>
      <Button onClick={undo} disabled={!past.length || !!recording} aria-label="Deshacer" title="Ctrl/⌘ + Z">
        <Icon name="undo" />
      </Button>
      <Button onClick={redo} disabled={!future.length || !!recording} aria-label="Rehacer">
        <Icon name="redo" />
      </Button>
      <span className="sep" />
      <select aria-label="Cuadrícula" className="field" value={snap} onChange={(e) => a.useUi.setState({ snap: Number(e.target.value) })}>
        <option value={0}>Libre</option>
        <option value={4}>Compás</option>
        <option value={1}>Beat</option>
        <option value={0.25}>1/16</option>
      </select>
      <input aria-label="Zoom" type="range" className="w-24 shrink-0" min={8} max={160} defaultValue={32} onChange={(e) => a.useUi.setState({ pxPerBeat: Number(e.target.value) })} />
      {lastTake && project.clips.some((c) => c.id === lastTake) && !recording && (
        <>
          <Button onClick={a.playTake}>Escuchar toma</Button>
          <Button onClick={a.retake}>Repetir toma</Button>
        </>
      )}
      <Button className="ml-auto" active={mixerOpen} onClick={() => a.useUi.setState({ mixerOpen: !mixerOpen, editor: null })}>
        <Icon name="mixer" /> Mixer
      </Button>
    </div>
  );
}
