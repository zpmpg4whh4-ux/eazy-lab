"use client";
import { useEffect, useRef, useState } from "react";
import { engine } from "@/lib/audio/engine";
import { EFFECT_ORDER, EFFECT_UI, vocalPreset } from "@/lib/effects";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { EffectName, Effects, Track } from "@/lib/types";
import { Button, Modal, Slider } from "./ui";

function Meter({ trackId }: { trackId: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = 0;
    const draw = () => {
      shown = Math.max(engine.level(trackId), shown * 0.9);
      if (ref.current) ref.current.style.height = `${shown * 100}%`;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [trackId]);
  return (
    <div className="flex h-24 w-2 items-end overflow-hidden rounded bg-black" aria-label="Medidor de señal">
      <div ref={ref} className="w-full bg-[linear-gradient(to_top,#b800a8,#ff2ee6,#ff7df0)]" />
    </div>
  );
}

const Fader = ({ value, onValue, label }: { value: number; onValue: (v: number) => void; label: string }) => (
  <Slider aria-label={label} className="fader" min={0} max={1.5} step={0.01} value={value} onValue={onValue} />
);

function FxEditor({ track, onClose }: { track: Track; onClose: () => void }) {
  const { commit, update } = useStore.getState();
  const patchFx = (name: EffectName, patch: object) => {
    const t = useStore.getState().project!.tracks.find((x) => x.id === track.id)!;
    return patchTrack(track.id, { fx: { ...t.fx, [name]: { ...t.fx[name], ...patch } } as Effects });
  };
  const bpm = useStore((s) => s.project!.bpm);
  const key = useStore((s) => s.project!.key);
  return (
    <Modal title={`Efectos · ${track.name}`} onClose={onClose}>
      <Button
        className="mb-3 w-full !bg-violet text-white"
        title="Cadena vocal trap/reguetón: autotune en la tonalidad del proyecto, EQ, compresor, delay y reverb"
        onClick={() => commit(patchTrack(track.id, { fx: vocalPreset(bpm) }))}
      >
        💖 Voz EAZY (autotune en {key} + EQ + compresor + delay + reverb)
      </Button>
      {EFFECT_ORDER.map((name) => {
        const values = track.fx[name] as unknown as Record<string, number | boolean>;
        return (
          <section key={name} className="mb-2 rounded-lg border border-line p-2">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={values.on as boolean} onChange={(e) => commit(patchFx(name, { on: e.target.checked }))} />
              {EFFECT_UI[name].label}
            </label>
            {values.on &&
              EFFECT_UI[name].params.map(([key, label, min, max, step]) => (
                <label key={key} className="mt-1 grid grid-cols-[8rem_1fr_3rem] items-center gap-2 text-xs text-mute">
                  {label}
                  <Slider min={min} max={max} step={step} value={values[key] as number} onValue={(v) => update(patchFx(name, { [key]: v }))} />
                  <span className="text-right tabular-nums">{values[key] as number}</span>
                </label>
              ))}
          </section>
        );
      })}
    </Modal>
  );
}

export default function Mixer() {
  const project = useStore((s) => s.project)!;
  const { commit, update } = useStore.getState();
  const [fxFor, setFxFor] = useState<string | null>(null);
  const fxTrack = project.tracks.find((t) => t.id === fxFor);
  return (
    <section aria-label="Mixer" className="flex shrink-0 gap-2 overflow-x-auto border-t border-line bg-panel p-2">
      {project.tracks.map((t) => (
        <div key={t.id} data-testid="channel" className="flex w-28 shrink-0 flex-col items-center gap-1 rounded-lg bg-ink p-2" style={{ borderTop: `2px solid ${t.color}` }}>
          <div className="w-full truncate text-center text-xs">{t.name}</div>
          <div className="flex gap-2">
            <Fader label={`Fader ${t.name}`} value={t.volume} onValue={(v) => update(patchTrack(t.id, { volume: v }))} />
            <Meter trackId={t.id} />
          </div>
          <label className="w-full text-center text-[10px] text-mute">
            Pan {t.pan === 0 ? "C" : `${Math.abs(Math.round(t.pan * 100))}${t.pan < 0 ? "L" : "R"}`}
            <Slider aria-label={`Paneo ${t.name}`} className="w-full" min={-1} max={1} step={0.05} value={t.pan} onValue={(v) => update(patchTrack(t.id, { pan: v }))} />
          </label>
          <div className="flex gap-1">
            <Button className="mini" active={t.mute} onClick={() => commit(patchTrack(t.id, { mute: !t.mute }))}>M</Button>
            <Button className="mini" active={t.solo} onClick={() => commit(patchTrack(t.id, { solo: !t.solo }))}>S</Button>
            <Button className="mini" active={EFFECT_ORDER.some((n) => t.fx[n].on)} onClick={() => setFxFor(t.id)} aria-label={`Efectos ${t.name}`}>FX</Button>
          </div>
        </div>
      ))}
      <div className="flex w-24 shrink-0 flex-col items-center gap-1 rounded-lg border border-violet bg-ink p-2">
        <div className="text-xs font-semibold">MASTER</div>
        <div className="flex gap-2">
          <Fader label="Volumen master" value={project.masterVolume} onValue={(v) => update((p) => ({ ...p, masterVolume: v }))} />
          <Meter trackId={null} />
        </div>
      </div>
      {fxTrack && <FxEditor track={fxTrack} onClose={() => setFxFor(null)} />}
    </section>
  );
}
