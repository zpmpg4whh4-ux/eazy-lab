"use client";
import { useEffect, useRef, useState } from "react";
import { engine } from "@/lib/audio/engine";
import { db } from "@/lib/db/db";
import * as a from "@/lib/store/actions";
import { DRUM_PRESETS, patternFromPreset, presetById } from "@/lib/presets";
import { patchTrack, useStore } from "@/lib/store/useProjectStore";
import { defaultKit, DRUM_SOUNDS, DrumSound, newPattern, Pattern, patternBars, Project, resizePattern, STEPS, Track, uid } from "@/lib/types";
import { Button, Icon, Slider } from "./ui";

const clone = (p: Pattern, name: string): Pattern => ({ ...structuredClone(p), id: uid(), name });

export default function DrumMachine({ track }: { track: Track }) {
  const patterns = useStore((s) => s.project!.patterns);
  const { commit, update, notify } = useStore.getState();
  const patternId = a.useUi((s) => s.patternId);
  const pattern = patterns.find((p) => p.id === patternId) ?? patterns[0];
  const kit = track.kit ?? defaultKit();
  const [library, setLibrary] = useState<Pattern[]>([]);
  const sampleInput = useRef<HTMLInputElement>(null);
  const [sampleFor, setSampleFor] = useState<DrumSound | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [auditioning, setAuditioning] = useState(false);
  const [mode, setMode] = useState<"steps" | "velocity" | "rolls">("steps");
  const [bar, setBar] = useState(0);
  const refresh = () => db.patterns.orderBy("name").toArray().then(setLibrary).catch(() => notify("No se pudo leer la biblioteca de patrones.", true));

  useEffect(() => void refresh(), []);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      setStep(pattern ? engine.patternStep(pattern.id) : null);
      setAuditioning(!!pattern && engine.auditioning === pattern.id);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [pattern]);

  const open = (id: string) => {
    a.useUi.setState({ patternId: id });
    if (engine.auditioning) void engine.playPattern(id, track.id);
  };
  const addPattern = (p: Pattern) => {
    commit((q) => ({ ...q, patterns: [...q.patterns, p] }));
    open(p.id);
  };
  const addPreset = (presetId: string) => {
    const preset = presetById(presetId);
    if (!preset) return;
    const p = patternFromPreset(preset);
    commit((q) => ({ ...q, bpm: preset.bpm, patterns: [...q.patterns, p] }));
    open(p.id);
    notify(`Preset "${preset.name}" añadido y BPM ajustado a ${preset.bpm}.`);
  };
  const presetSelect = (
    <select aria-label="Preset trap/reguetón" className="field" value="" onChange={(e) => addPreset(e.target.value)}>
      <option value="">Preset trap/reguetón…</option>
      {DRUM_PRESETS.map((p) => (
        <option key={p.id} value={p.id} title={p.description}>
          {p.name} · {p.bpm} BPM
        </option>
      ))}
    </select>
  );
  const editPattern = (fn: (p: Pattern) => Pattern) => (q: Project): Project => ({ ...q, patterns: q.patterns.map((x) => (x.id === pattern.id ? fn(x) : x)) });
  const setKit = (sound: DrumSound, patch: Partial<{ volume: number; mute: boolean }>) => {
    const current = useStore.getState().project!.tracks.find((t) => t.id === track.id)!.kit ?? defaultKit();
    return patchTrack(track.id, { kit: { ...current, [sound]: { ...current[sound], ...patch } } });
  };

  if (!pattern) {
    return (
      <div className="anim-fade m-auto flex max-w-md flex-col items-center gap-3 p-6 text-center"><p className="font-semibold">Esta pista no tiene patrón</p><p className="text-sm text-mute">Crea uno vacío o parte de un preset dembow/trap.</p><div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => addPattern(newPattern(0))}>+ Crear patrón</Button>
        {presetSelect}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="drum-machine" className="min-h-0 flex-1 overflow-auto p-2">
      <input
        ref={sampleInput}
        type="file"
        accept="audio/*"
        className="hidden"
        aria-label="Archivo de sample"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file && sampleFor) void a.loadPadSample(track.id, sampleFor, file);
        }}
      />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button className={auditioning ? "btn-active" : ""} onClick={() => a.togglePattern(pattern.id, track.id)} aria-label={auditioning ? "Detener patrón" : "Reproducir patrón"}>
          <Icon name={auditioning ? "stop" : "play"} /> Patrón
        </Button>
        <select aria-label="Patrón" className="field" value={pattern.id} onChange={(e) => open(e.target.value)}>
          {patterns.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <input
          key={pattern.id + pattern.name}
          aria-label="Nombre del patrón"
          className="field w-32"
          defaultValue={pattern.name}
          maxLength={40}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== pattern.name)
              commit((q) => ({ ...editPattern((p) => ({ ...p, name }))(q), noteClips: q.noteClips.map((c) => (c.patternId === pattern.id ? { ...c, name } : c)) }));
          }}
        />
        <Button onClick={() => addPattern(newPattern(patterns.length))}>Nuevo</Button>
        {presetSelect}
        <Button onClick={() => addPattern(clone(pattern, `${pattern.name} (copia)`))}>Duplicar</Button>
        <Button
          onClick={async () => {
            try {
              await db.patterns.put(structuredClone(pattern));
              await refresh();
              notify(`"${pattern.name}" guardado en la biblioteca.`);
            } catch (e) {
              notify(`No se pudo guardar el patrón: ${(e as Error).message}`, true);
            }
          }}
        >
          Guardar en biblioteca
        </Button>
        <select
          aria-label="Cargar de biblioteca"
          className="field"
          value=""
          onChange={(e) => {
            const saved = library.find((p) => p.id === e.target.value);
            if (saved) addPattern(clone(saved, saved.name));
          }}
        >
          <option value="">Cargar… ({library.length})</option>
          {library.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <Button className="!bg-violet text-white" onClick={() => a.addNoteClip(track.id)}>+ Al timeline</Button>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-line" role="group" aria-label="Modo de edición">
          {([["steps", "Pasos"], ["velocity", "Fuerza"], ["rolls", "Rolls"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
              className={`min-h-11 px-3 text-sm font-semibold ${mode === id ? "bg-violet text-white" : "bg-panel text-mute"}`}>
              {label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-mute">
          Swing {Math.round((pattern.swing ?? 0) * 100)}%
          <Slider aria-label="Swing" className="w-28" min={0} max={0.6} step={0.01} value={pattern.swing ?? 0}
            onValue={(v) => update(editPattern((p) => ({ ...p, swing: v })))} />
        </label>
        <div className="flex items-center gap-1" role="group" aria-label="Compases del patrón">
          {([1, 2, 4] as const).map((bars) => (
            <Button key={bars} active={patternBars(pattern) === bars} aria-label={`Patrón de ${bars} ${bars > 1 ? "compases" : "compás"}`}
              onClick={() => { setBar(0); commit(editPattern((p) => resizePattern(p, bars))); }}>
              {bars} {bars > 1 ? "compases" : "compás"}
            </Button>
          ))}
        </div>
        {patternBars(pattern) > 1 && (
          <div className="flex overflow-hidden rounded-xl border border-line" role="tablist" aria-label="Compás visible">
            {Array.from({ length: patternBars(pattern) }, (_, i) => (
              <button key={i} type="button" role="tab" aria-selected={bar === i} onClick={() => setBar(i)}
                className={`min-h-11 px-3 text-sm font-semibold ${bar === i ? "bg-violet text-white" : "bg-panel text-mute"}`}>
                {i + 1}
              </button>
            ))}
          </div>
        )}
        <span className="text-xs text-mute">
          {mode === "velocity" ? "Toca un paso activo para bajar su fuerza (100 → 70 → 40)." : mode === "rolls" ? "Toca un paso activo para ciclar roll ×1 → ×2 → ×3 (tresillo) → ×4." : "Toca para encender o apagar golpes."}
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="space-y-2 sm:w-max sm:space-y-1">
          {DRUM_SOUNDS.map(({ id, name }) => (
            <div key={id} data-testid={`row-${id}`} className="flex flex-col gap-1 sm:flex-row sm:items-center">
              <div className="flex items-center gap-1 bg-panel pr-1 sm:sticky sm:left-0 sm:z-10 sm:w-64">
                <button type="button" className="w-16 truncate text-left text-xs" onClick={() => engine.auditionNote(track.id, { sound: id }, kit[id].volume)}>
                  {name}
                </button>
                <Button className="mini" active={kit[id].mute} aria-label={`Silenciar ${name}`} onClick={() => commit(setKit(id, { mute: !kit[id].mute }))}>M</Button>
                <Button
                  className="mini max-w-24 truncate"
                  active={!!kit[id].sampleAssetId}
                  aria-label={`Sample propio para ${name}`}
                  title={kit[id].sampleName ? `Sample: ${kit[id].sampleName}. Toca para cambiarlo` : "Cargar un sample propio para este pad"}
                  onClick={() => { setSampleFor(id); sampleInput.current?.click(); }}
                >
                  {kit[id].sampleName ? `♪ ${kit[id].sampleName}` : "Sample"}
                </Button>
                {kit[id].sampleAssetId && (
                  <Button className="mini" aria-label={`Volver al sonido sintetizado de ${name}`} title="Volver al sonido sintetizado" onClick={() => a.clearPadSample(track.id, id)}>
                    ↺
                  </Button>
                )}
                <Slider aria-label={`Volumen ${name}`} className="w-28 sm:w-14" min={0} max={1.2} step={0.01} value={kit[id].volume} onValue={(v) => update(setKit(id, { volume: v }))} />
              </div>
              {/* En el móvil, dos filas de 8 para ver el compás completo. */}
              <div className="grid grid-cols-8 gap-1 sm:flex">
              {Array.from({ length: STEPS }, (_, local) => {
                const i = Math.min(bar, patternBars(pattern) - 1) * STEPS + local;
                const on = pattern.steps[id][i];
                const vel = pattern.velocity?.[id]?.[i] ?? 1;
                const roll = pattern.rolls?.[id]?.[i] ?? 1;
                const tap = () => {
                  if (mode === "steps" || !on) {
                    commit(editPattern((p) => ({ ...p, steps: { ...p.steps, [id]: p.steps[id].map((v, j) => (j === i ? !v : v)) } })));
                  } else if (mode === "velocity") {
                    const next = vel > 0.85 ? 0.7 : vel > 0.55 ? 0.4 : 1;
                    commit(editPattern((p) => {
                      const arr = Array.from({ length: p.steps[id].length }, (_, j) => p.velocity?.[id]?.[j] ?? 1);
                      arr[i] = next;
                      return { ...p, velocity: { ...p.velocity, [id]: arr } };
                    }));
                  } else {
                    const next = roll >= 4 ? 1 : roll + 1;
                    commit(editPattern((p) => {
                      const arr = Array.from({ length: p.steps[id].length }, (_, j) => p.rolls?.[id]?.[j] ?? 1);
                      arr[i] = next;
                      return { ...p, rolls: { ...p.rolls, [id]: arr } };
                    }));
                  }
                };
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${name} paso ${i + 1}${on && mode === "velocity" ? `, fuerza ${Math.round(vel * 100)}%` : ""}${on && roll > 1 ? `, roll por ${roll}` : ""}`}
                    aria-pressed={on}
                    onClick={tap}
                    style={on ? { opacity: 0.45 + vel * 0.55 } : undefined}
                    className={`relative h-11 rounded-md border text-[10px] font-bold text-white transition sm:h-11 sm:w-9 ${local % 4 === 0 ? "sm:ml-1.5" : ""} ${on ? "border-violet-soft bg-violet" : local % 4 === 0 ? "border-[#43304a] bg-[#2a1a2e] hover:border-violet/60" : "border-[#2e2130] bg-[#1d1320] hover:border-violet/60"} ${step === i ? "ring-2 ring-white/90 ring-offset-1 ring-offset-black" : ""}`}
                  >
                    {on && roll > 1 ? `×${roll}` : on && mode === "velocity" ? Math.round(vel * 100) : ""}
                  </button>
                );
              })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
