"use client";
import { useEffect, useRef } from "react";
import { beatsToSec } from "@/lib/audio/edit";
import { engine } from "@/lib/audio/engine";
import * as a from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import { Button, Icon } from "./ui";

/** Botón grande y redondo del transporte (play / stop / grabar). */
function TransportButton({
  label,
  title,
  onClick,
  className = "",
  children,
}: {
  label: string;
  title: string;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      onClick={onClick}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition active:translate-y-px sm:h-12 sm:w-12 ${className}`}
    >
      {children}
    </button>
  );
}

export default function Transport() {
  const { playing, recording, metronome, snap, lastTake, mixerOpen } = a.useUi();
  const project = useStore((s) => s.project)!;
  const { past, future, undo, redo, selectedClip } = useStore();
  const clock = useRef<HTMLSpanElement>(null);
  const barClock = useRef<HTMLSpanElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const beat = engine.getPositionBeats();
      const sec = beatsToSec(beat, useStore.getState().project!.bpm);
      if (barClock.current) {
        barClock.current.textContent = `${Math.floor(beat / 4) + 1}.${(Math.floor(beat) % 4) + 1}.${Math.floor((beat % 1) * 4) + 1}`;
      }
      if (clock.current) {
        clock.current.textContent = `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, "0")}`;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  const tools = (
    <>
      <Button onClick={a.addTrack} title="Añadir pista de audio">
        <Icon name="plus" size={15} /> Pista
      </Button>
      <Button onClick={() => a.addInstrument("drum")} title="Añadir pista de batería">
        <Icon name="drum" size={15} /> Batería
      </Button>
      <Button onClick={() => a.addInstrument("synth")} title="Añadir pista de sintetizador">
        <Icon name="keys" size={15} /> Synth
      </Button>
      <Button onClick={() => file.current?.click()} title="Importar audio">
        <Icon name="import" size={15} /> Importar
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
        <Icon name="cut" size={16} />
      </Button>
      <Button onClick={a.duplicateSelected} disabled={!selectedClip} aria-label="Duplicar clip" title="Ctrl/⌘ + D">
        <Icon name="copy" size={16} />
      </Button>
      <Button onClick={a.deleteSelected} disabled={!selectedClip} aria-label="Eliminar clip" title="Supr">
        <Icon name="trash" size={16} />
      </Button>
      <Button onClick={undo} disabled={!past.length || !!recording} aria-label="Deshacer" title="Ctrl/⌘ + Z">
        <Icon name="undo" size={16} />
      </Button>
      <Button onClick={redo} disabled={!future.length || !!recording} aria-label="Rehacer" title="Ctrl/⌘ + Shift + Z">
        <Icon name="redo" size={16} />
      </Button>
      <span className="sep" />
      <label className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-wider text-mute uppercase">
        Snap
        <select aria-label="Cuadrícula" className="field !min-h-9" value={snap} onChange={(e) => a.useUi.setState({ snap: Number(e.target.value) })}>
          <option value={0}>Libre</option>
          <option value={4}>Compás</option>
          <option value={1}>Beat</option>
          <option value={0.25}>1/16</option>
        </select>
      </label>
      <label className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-wider text-mute uppercase">
        Zoom
        <input aria-label="Zoom" type="range" className="w-20 shrink-0 sm:w-24" min={8} max={160} defaultValue={32} onChange={(e) => a.useUi.setState({ pxPerBeat: Number(e.target.value) })} />
      </label>
      {lastTake && project.clips.some((c) => c.id === lastTake) && !recording && (
        <>
          <Button onClick={a.playTake}>Escuchar toma</Button>
          <Button onClick={a.retake}>Grabar otra toma</Button>
        </>
      )}
    </>
  );

  return (
    <div className="shrink-0 border-b border-line bg-[linear-gradient(180deg,#1a121e,#120c15)]">
      {/* Fila principal: transporte centrado con pantalla LED, como un DAW. */}
      <div className="flex items-center justify-center gap-2 px-3 pt-2 pb-1.5 sm:gap-3">
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <TransportButton
            label="Detener"
            title="Detener (Enter)"
            onClick={a.stop}
            className="border-[#38273c] bg-[linear-gradient(180deg,#261b29,#1a121e)] text-white/85 hover:border-[#4a3350]"
          >
            <Icon name="stop" size={19} />
          </TransportButton>
          <TransportButton
            label={playing ? "Pausar" : "Reproducir"}
            title="Reproducir / pausar (Espacio)"
            onClick={a.togglePlay}
            className={`!h-12 !w-12 text-white sm:!h-14 sm:!w-14 ${
              playing
                ? "border-violet-soft bg-[linear-gradient(160deg,#ff2ee6,#b800a8)] shadow-[0_0_22px_rgba(255,46,230,0.65)]"
                : "border-[#5c2a55] bg-[linear-gradient(160deg,#3a1733,#241627)] shadow-[0_0_12px_rgba(255,46,230,0.25)] hover:border-violet-soft"
            }`}
          >
            <Icon name={playing ? "pause" : "play"} size={26} />
          </TransportButton>
          <TransportButton
            label="Grabar"
            title="Grabar (R)"
            onClick={a.toggleRecord}
            className={
              recording
                ? "rec-on border-red-400 bg-[linear-gradient(160deg,#ef4444,#991b1b)] text-white"
                : "border-[#38273c] bg-[linear-gradient(180deg,#261b29,#1a121e)] text-red-500 hover:border-red-500/60"
            }
          >
            <Icon name="record" size={20} />
          </TransportButton>
        </div>

        {/* Pantalla LED: compás.tiempo.semicorchea · reloj · BPM · tonalidad */}
        <div className="led flex shrink-0 items-stretch gap-3 px-2.5 py-1.5 sm:gap-4 sm:px-4" aria-label="Posición, BPM y tonalidad">
          <div className="flex flex-col justify-center">
            <span className="led-label">Compás</span>
            <span ref={barClock} data-testid="clock" className="led-main text-xl leading-none font-bold sm:text-2xl">
              1.1.1
            </span>
          </div>
          <div className="hidden flex-col justify-center min-[420px]:flex">
            <span className="led-label">Tiempo</span>
            <span ref={clock} className="led-main text-xl leading-none font-bold sm:text-2xl">
              0:00.0
            </span>
          </div>
          <div className="hidden flex-col justify-center border-l border-[#38273c] pl-3 min-[640px]:flex sm:pl-4">
            <span className="led-label">BPM · Tono</span>
            <span className="led-main text-base leading-none font-bold whitespace-nowrap sm:text-lg">
              {project.bpm} <span className="text-violet-soft">{project.key.replace(" mayor", " maj").replace(" menor", " min")}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button active={project.loop.on} onClick={a.toggleLoop} aria-label="Loop" title="Loop (L)" className="!min-h-11 flex-col !gap-0 !px-2.5">
            <Icon name="loop" size={17} />
            <span className="text-[9px] font-bold tracking-widest uppercase">Loop</span>
          </Button>
          <Button active={metronome} onClick={a.toggleMetronome} aria-label="Metrónomo" title="Metrónomo (M)" className="!min-h-11 flex-col !gap-0 !px-2.5">
            <Icon name="metronome" size={17} />
            <span className="text-[9px] font-bold tracking-widest uppercase">Click</span>
          </Button>
          <Button
            active={mixerOpen}
            onClick={() => a.useUi.setState({ mixerOpen: !mixerOpen, editor: null })}
            title="Mostrar u ocultar el mixer"
            className="hidden !min-h-11 flex-col !gap-0 !px-2.5 sm:inline-flex"
          >
            <Icon name="mixer" size={17} />
            <span className="text-[9px] font-bold tracking-widest uppercase">Mixer</span>
          </Button>
        </div>
      </div>

      {/* Herramientas de edición: segunda fila, desplazable en móvil. */}
      <div className="flex items-center gap-2 overflow-x-auto px-3 pb-2 lg:justify-center">{tools}</div>
    </div>
  );
}
