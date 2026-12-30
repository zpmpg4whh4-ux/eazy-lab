"use client";
import { engine } from "@/lib/audio/engine";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { defaultSynth, SynthSettings, Track } from "@/lib/types";
import { Button, Slider } from "./ui";

const WAVES: [OscillatorType, string][] = [["sine", "Senoidal"], ["triangle", "Triangular"], ["sawtooth", "Sierra"], ["square", "Cuadrada"]];

const PARAMS: [keyof SynthSettings, string, number, number, number][] = [
  ["mix", "Mezcla osc 1 / 2", 0, 1, 0.01],
  ["detune", "Desafinación (cents)", -50, 50, 1],
  ["octave2", "Octava osc 2", -2, 2, 1],
  ["attack", "Ataque (s)", 0, 2, 0.005],
  ["decay", "Decay (s)", 0, 2, 0.005],
  ["sustain", "Sustain", 0, 1, 0.01],
  ["release", "Release (s)", 0, 3, 0.01],
  ["cutoff", "Filtro: frecuencia (Hz)", 60, 16000, 10],
  ["resonance", "Filtro: resonancia", 0, 20, 0.1],
  ["volume", "Volumen", 0, 1, 0.01],
];

export default function Synthesizer({ track }: { track: Track }) {
  const s = track.synth ?? defaultSynth();
  const { commit, update } = useStore.getState();
  const set = (patch: Partial<SynthSettings>) => {
    const current = useStore.getState().project!.tracks.find((t) => t.id === track.id)!.synth ?? defaultSynth();
    return patchTrack(track.id, { synth: { ...current, ...patch } });
  };
  return (
    <div data-testid="synth" className="min-h-0 flex-1 overflow-auto p-2">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        {(["wave1", "wave2"] as const).map((k, i) => (
          <label key={k} className="flex items-center gap-1 text-mute">
            Osc {i + 1}
            <select aria-label={`Forma de onda ${i + 1}`} className="field text-white" value={s[k]} onChange={(e) => commit(set({ [k]: e.target.value as OscillatorType }))}>
              {WAVES.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
        ))}
        <Button onClick={() => engine.auditionNote(track.id, { pitch: 60 })}>Probar sonido (C4)</Button>
      </div>
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {PARAMS.map(([k, label, min, max, step]) => (
          <label key={k} className="grid grid-cols-[9.5rem_1fr_3rem] items-center gap-2 text-xs text-mute">
            {label}
            <Slider aria-label={label} min={min} max={max} step={step} value={s[k] as number} onValue={(v) => update(set({ [k]: v }))} />
            <span className="text-right tabular-nums">{s[k]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
