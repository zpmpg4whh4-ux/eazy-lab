"use client";
import { engine } from "@/lib/audio/engine";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { SYNTH_PRESETS, synthPresetById } from "@/lib/instruments/synthPresets";
import { defaultSynth, SynthSettings, Track } from "@/lib/types";
import { Button, Icon, Knob } from "./ui";

const WAVES: [OscillatorType, string][] = [["sine", "Senoidal"], ["triangle", "Triangular"], ["sawtooth", "Sierra"], ["square", "Cuadrada"]];

type Param = [keyof SynthSettings, string, number, number, number, (v: number) => string];
const pct = (v: number) => `${Math.round(v * 100)}%`;
const secs = (v: number) => `${v.toFixed(2)}s`;
const plain = (v: number) => String(v);

/** Secciones tipo plugin: osciladores, envolvente, filtro y modulación. */
const SECTIONS: [string, Param[]][] = [
  ["Osciladores", [
    ["mix", "Mezcla 1/2", 0, 1, 0.01, pct],
    ["detune", "Desafinación", -50, 50, 1, (v) => `${v}¢`],
    ["octave2", "Octava osc 2", -2, 2, 1, plain],
    ["unison", "Unison", 1, 5, 1, plain],
    ["sub", "Sub-osc", 0, 1, 0.01, pct],
  ]],
  ["Envolvente", [
    ["attack", "Ataque", 0, 2, 0.005, secs],
    ["decay", "Decay", 0, 2, 0.005, secs],
    ["sustain", "Sustain", 0, 1, 0.01, pct],
    ["release", "Release", 0, 3, 0.01, secs],
  ]],
  ["Filtro y salida", [
    ["cutoff", "Frecuencia", 60, 16000, 10, (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)],
    ["resonance", "Resonancia", 0, 20, 0.1, (v) => v.toFixed(1)],
    ["volume", "Volumen", 0, 1, 0.01, pct],
  ]],
  ["808 y carácter", [
    ["drive", "Drive", 0, 1, 0.01, pct],
    ["glide", "Glide", 0, 0.5, 0.01, secs],
  ]],
  ["Vibrato", [
    ["vibratoRate", "Velocidad", 0.5, 10, 0.1, (v) => `${v.toFixed(1)}Hz`],
    ["vibratoDepth", "Profundidad", 0, 50, 1, (v) => `${v}¢`],
  ]],
];

export default function Synthesizer({ track }: { track: Track }) {
  const s = track.synth ?? defaultSynth();
  const defaults = defaultSynth();
  const { commit, update } = useStore.getState();
  const set = (patch: Partial<SynthSettings>) => {
    const current = useStore.getState().project!.tracks.find((t) => t.id === track.id)!.synth ?? defaultSynth();
    return patchTrack(track.id, { synth: { ...current, ...patch } });
  };
  return (
    <div data-testid="synth" className="anim-fade min-h-0 flex-1 overflow-auto p-2.5">
      <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1.5 font-semibold tracking-wider text-mute uppercase">
          <Icon name="music" size={14} /> Preset
          <select
            aria-label="Preset del sintetizador"
            className="field text-white normal-case"
            value={SYNTH_PRESETS.find((p) => p.name === s.preset)?.id ?? ""}
            onChange={(e) => {
              const preset = synthPresetById(e.target.value);
              if (!preset) return;
              commit(patchTrack(track.id, { synth: { ...preset.settings } }));
              void engine.auditionNote(track.id, { pitch: 60 });
            }}
          >
            <option value="">Banco EAZY… ({SYNTH_PRESETS.length} sonidos)</option>
            {[...new Set(SYNTH_PRESETS.map((p) => p.category))].map((category) => (
              <optgroup key={category} label={category}>
                {SYNTH_PRESETS.filter((p) => p.category === category).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {s.preset && <span className="rounded-full border border-violet/60 bg-violet/15 px-2.5 py-1 font-semibold text-violet-soft">{s.preset}</span>}
        {([ "wave1", "wave2"] as const).map((k, i) => (
          <label key={k} className="flex items-center gap-1.5 font-semibold tracking-wider text-mute uppercase">
            Osc {i + 1}
            <select aria-label={`Forma de onda ${i + 1}`} className="field text-white normal-case" value={s[k]} onChange={(e) => commit(set({ [k]: e.target.value as OscillatorType }))}>
              {WAVES.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
        ))}
        <Button active={!!s.mono} aria-pressed={!!s.mono} title="Monofónico: una nota corta a la anterior (808 sin lodo de graves)"
          onClick={() => commit(set({ mono: !s.mono }))}>
          Mono (808)
        </Button>
        <Button onClick={() => engine.auditionNote(track.id, { pitch: 60 })} title="Escuchar el sonido en C4">
          <Icon name="play" size={13} /> Probar (C4)
        </Button>
      </div>
      <div className="grid gap-2.5 lg:grid-cols-2">
        {SECTIONS.map(([title, params]) => (
          <section key={title} className="card p-2.5" style={{ borderTop: `2px solid ${track.color}` }}>
            <h3 className="mb-1 text-[11px] font-bold tracking-[0.18em] text-mute uppercase">{title}</h3>
            <div className="flex flex-wrap justify-center gap-x-1 gap-y-2">
              {params.map(([k, label, min, max, step, format]) => (
                <Knob
                  key={k}
                  label={label}
                  min={min}
                  max={max}
                  step={step}
                  color={track.color}
                  value={(s[k] as number) ?? (defaults[k] as number) ?? 0}
                  defaultValue={(defaults[k] as number) ?? 0}
                  format={format}
                  onValue={(v) => update(set({ [k]: v, preset: undefined }))}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-2 text-center text-[11px] text-mute/80">Arrastra las perillas hacia arriba o abajo · Shift para precisión · doble clic para restablecer</p>
    </div>
  );
}
