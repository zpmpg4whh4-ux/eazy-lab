"use client";
// Ventana del plugin EAZY VOICE ♥: cadena vocal completa con perillas,
// presets de fábrica y bypass. Rosa neón sobre negro, como EAZY LAB.
import { useState } from "react";
import { DELAY_DIVISIONS } from "@/lib/effects";
import {
  EAZY_VOICE_PRESETS,
  EAZY_VOICE_RANGES,
  eazyVoicePreset,
  EazyVoicePresetId,
  isEazyVoiceActive,
} from "@/lib/effects/eazyVoice";
import { loadMiVozTuning } from "@/lib/effects/voiceAnalysis";
import { useUi } from "@/lib/store/actions";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { defaultEazyVoiceParams, EazyVoiceParams, EazyVoiceScale, EazyVoiceState, Track } from "@/lib/types";
import { Button, Icon, Knob } from "./ui";

type ParamKey = Exclude<keyof EazyVoiceParams, "scale">;

const KNOBS: { section: string; knobs: [key: ParamKey, label: string, step: number, format: (v: number) => string][] }[] = [
  {
    section: "Entrada",
    knobs: [
      ["gate", "Puerta", 1, (v) => `${v.toFixed(0)} dB`],
      ["hpf", "Pasa-altos", 5, (v) => `${v.toFixed(0)} Hz`],
    ],
  },
  {
    section: "EQ",
    knobs: [
      ["low", "Graves", 0.5, (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`],
      ["presence", "Presencia", 0.5, (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`],
      ["air", "Brillo", 0.5, (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)}`],
    ],
  },
  {
    section: "Dinámica",
    knobs: [
      ["deess", "De-esser", 0.01, (v) => `${Math.round(v * 100)}%`],
      ["compThreshold", "Umbral", 1, (v) => `${v.toFixed(0)} dB`],
      ["compRatio", "Ratio", 0.5, (v) => `${v.toFixed(1)}:1`],
      ["compMakeup", "Ganancia", 0.5, (v) => `+${v.toFixed(1)} dB`],
      ["drive", "Saturación", 0.01, (v) => `${Math.round(v * 100)}%`],
    ],
  },
  {
    section: "Espacio",
    knobs: [
      ["delayMix", "Delay", 0.01, (v) => `${Math.round(v * 100)}%`],
      ["delayFeedback", "Eco", 0.01, (v) => `${Math.round(v * 100)}%`],
      ["verbMix", "Reverb", 0.01, (v) => `${Math.round(v * 100)}%`],
      ["verbSize", "Tamaño", 0.01, (v) => `${Math.round(v * 100)}%`],
    ],
  },
  {
    section: "Salida",
    knobs: [
      ["mix", "Mezcla", 0.01, (v) => `${Math.round(v * 100)}%`],
      ["output", "Salida", 0.5, (v) => `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`],
    ],
  },
];

const SCALES: { id: EazyVoiceScale; label: string }[] = [
  { id: "project", label: "Proyecto" },
  { id: "major", label: "Mayor" },
  { id: "minor", label: "Menor" },
  { id: "chromatic", label: "Cromática" },
];

export default function EazyVoice({ track }: { track: Track }) {
  const projectKey = useStore((s) => s.project!.key);
  const [tuning] = useState(loadMiVozTuning);
  const state = track.eazyVoice;
  if (!state) return null;
  const active = isEazyVoiceActive(track);
  const defaults = defaultEazyVoiceParams();

  const fresh = (): EazyVoiceState =>
    useStore.getState().project!.tracks.find((t) => t.id === track.id)!.eazyVoice!;
  const commitState = (next: EazyVoiceState) =>
    useStore.getState().commit(patchTrack(track.id, { eazyVoice: next }));
  const patchParams = (patch: Partial<EazyVoiceParams>) => {
    const cur = fresh();
    useStore.getState().update(
      patchTrack(track.id, {
        eazyVoice: { ...cur, preset: "Personalizado", params: { ...cur.params, ...patch } },
      }),
    );
  };
  const applyPreset = (id: EazyVoicePresetId) =>
    commitState(eazyVoicePreset(id, id === "mivoz" ? tuning : null));
  const close = () => useUi.setState({ voiceTrackId: null });

  return (
    <div
      className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-[2px] sm:items-center"
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-label={`EAZY VOICE · ${track.name}`}
        className="anim-modal max-h-[92dvh] w-full max-w-2xl overflow-auto rounded-t-3xl border border-violet/60 bg-[linear-gradient(180deg,#1d0f1e,#0d070e)] p-4 shadow-[0_0_50px_rgba(255,46,230,0.35)] sm:rounded-3xl"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-black tracking-[0.18em]">
              EAZY <span className="text-neon drop-shadow-[0_0_10px_rgba(255,46,230,0.9)]">VOICE</span>{" "}
              <span className="text-neon" aria-hidden>♥</span>
            </h2>
            <p className="text-[9px] font-bold tracking-[0.32em] text-mute">
              EAZY MONEY RECORDS · {track.name}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label={active ? "Apagar EAZY VOICE (bypass)" : "Encender EAZY VOICE"}
              title={active ? "Bypass: suenan los FX de la pista" : "Encender el plugin"}
              onClick={() => commitState({ ...fresh(), enabled: true, bypass: active })}
              className={`min-h-11 rounded-full border px-3 text-xs font-black tracking-widest transition ${
                active
                  ? "border-neon bg-violet text-white shadow-[0_0_16px_rgba(255,46,230,0.7)]"
                  : "border-line bg-black/60 text-mute"
              }`}
            >
              {active ? "ON" : "BYPASS"}
            </button>
            <Button onClick={close} aria-label="Cerrar EAZY VOICE">
              <Icon name="close" />
            </Button>
          </div>
        </div>

        <div className={active ? "" : "pointer-events-none opacity-45"}>
          <div className="mb-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Presets de EAZY VOICE">
            {EAZY_VOICE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.text}
                aria-pressed={state.preset === preset.name}
                onClick={() => applyPreset(preset.id)}
                className={`min-h-11 rounded-xl border px-1 py-1.5 text-[13px] font-bold transition active:bg-violet active:text-white ${
                  state.preset === preset.name
                    ? "border-neon bg-violet/40 text-white shadow-[0_0_12px_rgba(255,46,230,0.45)]"
                    : "border-violet/40 bg-panel text-white/85"
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>
          <p className="-mt-1.5 mb-3 text-center text-[11px] text-mute">
            {state.preset === "Mi Voz" && tuning
              ? "Mi Voz ajustada con tu grabación analizada, guardada en este teléfono."
              : state.preset === "Personalizado"
                ? "Preset personalizado: tus perillas se guardan en el proyecto."
                : EAZY_VOICE_PRESETS.find((p) => p.name === state.preset)?.text}
          </p>

          <section className="card mb-2.5 p-3" aria-label="Afinación">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <Knob
                label="Afinación"
                size={64}
                value={state.params.tune}
                min={0}
                max={1}
                step={0.01}
                color="#ff2ee6"
                defaultValue={defaults.tune}
                format={(v) => `${Math.round(v * 100)}%`}
                onValue={(v) => patchParams({ tune: v })}
              />
              <div>
                <p className="mb-1.5 text-center text-[11px] font-bold tracking-widest text-mute uppercase">
                  Escala · tonalidad {projectKey}
                </p>
                <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="Escala de afinación">
                  {SCALES.map((scale) => (
                    <Button
                      key={scale.id}
                      active={state.params.scale === scale.id}
                      aria-label={`Escala ${scale.label}`}
                      onClick={() => {
                        const cur = fresh();
                        commitState({
                          ...cur,
                          preset: "Personalizado",
                          params: { ...cur.params, scale: scale.id },
                        });
                      }}
                    >
                      {scale.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {KNOBS.map(({ section, knobs }) => (
            <section key={section} className="card mb-2.5 p-3" aria-label={section}>
              <h3 className="mb-1 text-center text-[11px] font-bold tracking-[0.24em] text-violet-soft uppercase">
                {section}
              </h3>
              {section === "Espacio" && (
                <div className="mb-1 flex items-center justify-center gap-1" role="group" aria-label="División del delay">
                  {DELAY_DIVISIONS.map(([beats, label]) => (
                    <Button
                      key={label}
                      active={state.params.delayDivision === beats}
                      aria-label={`Delay ${label}`}
                      onClick={() => {
                        const cur = fresh();
                        commitState({
                          ...cur,
                          preset: "Personalizado",
                          params: { ...cur.params, delayDivision: beats },
                        });
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                  <span className="ml-1 text-[11px] text-mute">sigue el BPM</span>
                </div>
              )}
              <div className="flex flex-wrap justify-center gap-x-1 gap-y-2">
                {knobs.map(([key, label, step, format]) => (
                  <Knob
                    key={key}
                    label={label}
                    size={56}
                    value={state.params[key]}
                    min={EAZY_VOICE_RANGES[key][0]}
                    max={EAZY_VOICE_RANGES[key][1]}
                    step={step}
                    color="#ff2ee6"
                    defaultValue={defaults[key]}
                    format={format}
                    onValue={(v) => patchParams({ [key]: v })}
                  />
                ))}
              </div>
            </section>
          ))}

          <p className="px-1 pb-1 text-center text-[11px] leading-relaxed text-mute">
            Encendido, EAZY VOICE reemplaza los FX de esta pista (quedan guardados y vuelven en
            bypass). La misma cadena suena en reproducción, monitoreo y exportación. La afinación
            es casera: en voces limpias pega la nota a la escala, sin calidad Antares.
          </p>
        </div>
      </div>
    </div>
  );
}
