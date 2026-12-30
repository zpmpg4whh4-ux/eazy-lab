"use client";
import { useState } from "react";
import { EFFECT_ORDER, EFFECT_UI, formatFxValue, vocalPreset } from "@/lib/effects";
import { useUi } from "@/lib/store/actions";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { defaultEffects, EffectName, Effects, Track } from "@/lib/types";
import { Button, Icon, Knob, LevelMeter, Modal, Slider, trackIcon } from "./ui";

const Fader = ({ value, onValue, label }: { value: number; onValue: (v: number) => void; label: string }) => (
  <Slider aria-label={label} className="fader" min={0} max={1.5} step={0.01} value={value} onValue={onValue} />
);

/** Volumen lineal → dB para la lectura de consola (0 = silencio). */
const dbLabel = (v: number) => (v <= 0.001 ? "-∞" : `${(20 * Math.log10(v)).toFixed(1)}`);
const panLabel = (pan: number) => (pan === 0 ? "C" : `${Math.abs(Math.round(pan * 100))}${pan < 0 ? "L" : "R"}`);

/** Marcas de escala junto al fader: +3.5 (máx), 0, -6, -12, -24 dB aprox. */
function FaderScale() {
  return (
    <div aria-hidden className="relative h-[7.5rem] w-5 text-right text-[8px] leading-none text-mute/80 tabular-nums">
      {[
        ["+3.5", "0%"],
        ["0", "33%"],
        ["-6", "66%"],
        ["-12", "83%"],
        ["-∞", "100%"],
      ].map(([label, top]) => (
        <span key={label} className="absolute right-0 -translate-y-1/2" style={{ top }}>
          {label}
        </span>
      ))}
    </div>
  );
}

function FxEditor({ track, onClose }: { track: Track; onClose: () => void }) {
  const { commit, update } = useStore.getState();
  const patchFx = (name: EffectName, patch: object) => {
    const t = useStore.getState().project!.tracks.find((x) => x.id === track.id)!;
    return patchTrack(track.id, { fx: { ...t.fx, [name]: { ...t.fx[name], ...patch } } as Effects });
  };
  const bpm = useStore((s) => s.project!.bpm);
  const key = useStore((s) => s.project!.key);
  const defaults = defaultEffects();
  return (
    <Modal title={`Efectos · ${track.name}`} onClose={onClose}>
      <Button
        className="mb-3 w-full !bg-violet text-white"
        title="Cadena vocal trap/reguetón: autotune en la tonalidad del proyecto, EQ, compresor, delay y reverb"
        onClick={() => commit(patchTrack(track.id, { fx: vocalPreset(bpm) }))}
      >
        💖 Voz EAZY (autotune en {key} + EQ + compresor + delay + reverb)
      </Button>
      <div className="space-y-2">
        {EFFECT_ORDER.map((name) => {
          const values = track.fx[name] as unknown as Record<string, number | boolean>;
          const on = values.on as boolean;
          return (
            <section key={name} className={`card p-2.5 transition ${on ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold tracking-wide">{EFFECT_UI[name].label}</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${EFFECT_UI[name].label} activado`}
                  onClick={() => commit(patchFx(name, { on: !on }))}
                  className={`relative h-6 w-11 shrink-0 rounded-full border transition ${on ? "border-violet-soft bg-violet shadow-[0_0_10px_rgba(255,46,230,0.5)]" : "border-line bg-black/60"}`}
                >
                  <span className={`absolute top-1/2 h-4.5 w-4.5 -translate-y-1/2 rounded-full bg-white shadow transition-all ${on ? "left-[1.35rem]" : "left-0.5"}`} style={{ height: 18, width: 18 }} />
                </button>
              </div>
              {on && (
                <div className="anim-fade mt-1 flex flex-wrap justify-center gap-x-1 gap-y-2">
                  {EFFECT_UI[name].params.map(([param, label, min, max, step]) => (
                    <Knob
                      key={param}
                      label={label.replace(/ \(.*\)$/, "")}
                      value={values[param] as number}
                      min={min}
                      max={max}
                      step={step}
                      color={track.color}
                      defaultValue={(defaults[name] as unknown as Record<string, number>)[param]}
                      format={(v) => (param === "type" ? (v >= 1 ? "Alto" : "Bajo") : formatFxValue(v, step))}
                      onValue={(v) => update(patchFx(name, { [param]: v }))}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}


function Channel({ track }: { track: Track }) {
  const { commit, update } = useStore.getState();
  const [fxOpen, setFxOpen] = useState(false);
  const fxOn = EFFECT_ORDER.some((n) => track.fx[n].on);
  return (
    <div
      data-testid="channel"
      className="card flex w-[7.6rem] shrink-0 flex-col items-center gap-1.5 px-2 pt-2 pb-2.5"
      style={{ borderTop: `3px solid ${track.color}` }}
    >
      <div className="flex w-full items-center justify-center gap-1 text-xs font-semibold">
        <span style={{ color: track.color }}>
          <Icon name={trackIcon(track)} size={13} />
        </span>
        <span className="truncate">{track.name}</span>
      </div>
      <Knob
        label="Pan"
        size={40}
        value={track.pan}
        min={-1}
        max={1}
        step={0.05}
        defaultValue={0}
        color={track.color}
        format={panLabel}
        onValue={(v) => update(patchTrack(track.id, { pan: v }))}
      />
      <div className="-mt-1 flex items-stretch gap-1">
        <FaderScale />
        <Fader label={`Fader ${track.name}`} value={track.volume} onValue={(v) => update(patchTrack(track.id, { volume: v }))} />
        <div className="h-[7.5rem]">
          <LevelMeter trackId={track.id} />
        </div>
      </div>
      <div className="led px-2 py-0.5 text-[11px]">
        <span className="led-main font-bold">{dbLabel(track.volume)}</span> <span className="text-mute">dB</span>
      </div>
      <div className="flex gap-1">
        <Button
          className={`mini ${track.mute ? "btn-ms-mute" : ""}`}
          aria-pressed={track.mute}
          aria-label={`Silenciar ${track.name}`}
          title="Mute"
          onClick={() => commit(patchTrack(track.id, { mute: !track.mute }))}
        >
          M
        </Button>
        <Button
          className={`mini ${track.solo ? "btn-ms-solo" : ""}`}
          aria-pressed={track.solo}
          aria-label={`Solo ${track.name}`}
          title="Solo"
          onClick={() => commit(patchTrack(track.id, { solo: !track.solo }))}
        >
          S
        </Button>
        <Button className="mini" active={fxOn} onClick={() => setFxOpen(true)} aria-label={`Efectos ${track.name}`} title="Efectos">
          FX
        </Button>
      </div>
      {fxOpen && <FxEditor track={track} onClose={() => setFxOpen(false)} />}
    </div>
  );
}

export default function Mixer() {
  const project = useStore((s) => s.project)!;
  const fxTrackId = useUi((s) => s.fxTrackId);
  const fxTrack = project.tracks.find((t) => t.id === fxTrackId);
  const { update } = useStore.getState();
  return (
    <section aria-label="Mixer" className="anim-panel shrink-0 border-t border-line bg-[linear-gradient(180deg,#17101b,#100a13)]">
      <div className="flex items-center gap-2 px-3 pt-2">
        <Icon name="mixer" size={14} />
        <h2 className="text-[11px] font-bold tracking-[0.2em] text-mute uppercase">Mixer</h2>
        <span className="text-[11px] text-mute/70">{project.tracks.length} canales</span>
      </div>
      <div className="flex gap-2 overflow-x-auto p-2.5">
        {project.tracks.map((t) => (
          <Channel key={t.id} track={t} />
        ))}
        <div className="card flex w-[7.6rem] shrink-0 flex-col items-center gap-1.5 border-violet/70 px-2 pt-2 pb-2.5 shadow-[0_0_18px_rgba(255,46,230,0.18)]" style={{ borderTop: "3px solid #ff2ee6" }}>
          <div className="text-xs font-black tracking-[0.18em] text-violet-soft">MASTER</div>
          <div className="flex h-10 items-center text-[10px] font-semibold tracking-widest text-mute uppercase">Salida</div>
          <div className="-mt-1 flex items-stretch gap-1">
            <FaderScale />
            <Fader label="Volumen master" value={project.masterVolume} onValue={(v) => update((p) => ({ ...p, masterVolume: v }))} />
            <div className="h-[7.5rem]">
              <LevelMeter trackId={null} />
            </div>
          </div>
          <div className="led px-2 py-0.5 text-[11px]">
            <span className="led-main font-bold">{dbLabel(project.masterVolume)}</span> <span className="text-mute">dB</span>
          </div>
          <div className="flex h-[1.55rem] items-center text-[10px] text-mute">WAV · MP3</div>
        </div>
      </div>
      {fxTrack && <FxEditor track={fxTrack} onClose={() => useUi.setState({ fxTrackId: null })} />}
    </section>
  );
}
