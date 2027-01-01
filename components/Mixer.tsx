"use client";
import { useEffect, useRef, useState } from "react";
import { DELAY_DIVISIONS, EFFECT_ORDER, EFFECT_UI, formatFxValue } from "@/lib/effects";
import { eazyVoicePreset, isEazyVoiceActive } from "@/lib/effects/eazyVoice";
import { analyzeVoice, clearMiVozTuning, loadMiVozTuning, saveMiVozTuning, tuneMiVoz } from "@/lib/effects/voiceAnalysis";
import { engine } from "@/lib/audio/engine";
import { isAudioTrack, openEazyVoice, useUi } from "@/lib/store/actions";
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
  const key = useStore((s) => s.project!.key);
  const defaults = defaultEffects();
  const [tuning, setTuning] = useState(loadMiVozTuning);
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState<{ detected: string[]; adjusted: string[] } | null>(null);
  const [analyzeError, setAnalyzeError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // «Analizar mi voz»: decodifica y mide en el navegador, sin subir nada.
  const analyzeFile = async (file: File) => {
    setAnalyzing(true);
    setAnalyzeError("");
    setReport(null);
    try {
      const data = await file.arrayBuffer();
      const decoder = new OfflineAudioContext(2, 1, 44100);
      const buffer = await decoder.decodeAudioData(data);
      // Mono y máximo 60 s: suficiente para medir y ligero en el teléfono.
      const length = Math.min(buffer.length, buffer.sampleRate * 60);
      const mono = new Float32Array(length);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const d = buffer.getChannelData(ch);
        for (let i = 0; i < length; i++) mono[i] += d[i] / buffer.numberOfChannels;
      }
      const result = tuneMiVoz(analyzeVoice(mono, buffer.sampleRate), file.name);
      saveMiVozTuning(result.tuning);
      setTuning(result.tuning);
      setReport({ detected: result.detected, adjusted: result.adjusted });
      commit(patchTrack(track.id, { eazyVoice: eazyVoicePreset("mivoz", result.tuning) }));
    } catch {
      setAnalyzeError("No pude leer ese archivo. Prueba con un audio WAV, MP3 o M4A donde se oiga tu voz.");
    } finally {
      setAnalyzing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Modal title={`Efectos · ${track.name}`} onClose={onClose}>
      <section className="card mb-3 border-violet/60 p-3 shadow-[0_0_18px_rgba(255,46,230,0.2)]" aria-label="EAZY VOICE">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-black tracking-[0.14em]">
              EAZY <span className="text-neon">VOICE</span> <span className="text-neon" aria-hidden>♥</span>
            </h3>
            <p className="text-[11px] text-mute">
              {track.eazyVoice
                ? isEazyVoiceActive(track)
                  ? `Plugin encendido · preset ${track.eazyVoice.preset} · afinación en ${key}`
                  : "Plugin en bypass: suenan los FX de abajo"
                : `Plugin vocal completo: afinación en ${key}, EQ, compresión, delay y reverb`}
            </p>
          </div>
          <Button
            active={isEazyVoiceActive(track)}
            onClick={() => { onClose(); openEazyVoice(track.id); }}
            aria-label={`Abrir EAZY VOICE en ${track.name}`}
          >
            Abrir plugin
          </Button>
        </div>
      </section>
      <section className="card mb-3 p-3" aria-label="Analizar mi voz">
        <h3 className="text-sm font-bold">Analizar mi voz</h3>
        <p className="mt-1 text-xs text-mute">
          Elige una grabación donde se oiga tu voz (ideal: sin beat) y ajusto «Mi Voz EAZY» a tu timbre:
          graves, brillo, compresión y puerta. Todo se analiza en tu teléfono, no se sube nada.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          aria-label="Grabación de referencia para analizar tu voz"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void analyzeFile(file);
          }}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button active onClick={() => fileRef.current?.click()} disabled={analyzing}>
            {analyzing ? "Analizando…" : "Elegir grabación de mi voz"}
          </Button>
          {tuning && (
            <Button
              onClick={() => {
                clearMiVozTuning();
                setTuning(null);
                setReport(null);
                commit(patchTrack(track.id, { eazyVoice: eazyVoicePreset("mivoz", null) }));
              }}
            >
              Restablecer Mi Voz
            </Button>
          )}
        </div>
        {tuning && !report && (
          <p className="mt-2 text-xs text-mute">
            Ajuste guardado{tuning.source ? ` desde «${tuning.source}»` : ""}. Se aplica en cualquier proyecto con el preset Mi Voz de EAZY VOICE.
          </p>
        )}
        {analyzeError && <p className="mt-2 text-xs text-red-300" role="alert">{analyzeError}</p>}
        {report && (
          <div className="anim-fade mt-2 space-y-2 text-xs">
            <div>
              <p className="font-bold">Lo que detecté</p>
              <ul className="list-disc pl-4 text-mute">
                {report.detected.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
            <div>
              <p className="font-bold">Lo que ajusté en Mi Voz</p>
              <ul className="list-disc pl-4 text-mute">
                {report.adjusted.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
            <p className="text-mute">Ya quedó aplicado a esta pista y guardado para tus demás proyectos.</p>
          </div>
        )}
      </section>
      <p className="mb-3 text-xs text-mute">
        {isEazyVoiceActive(track)
          ? "Estos FX están en pausa mientras EAZY VOICE está encendido; vuelven al ponerlo en bypass."
          : "Efectos sueltos de la pista, para cuando EAZY VOICE está en bypass o apagado."}
      </p>
      <div className={`space-y-2 ${isEazyVoiceActive(track) ? "pointer-events-none opacity-45" : ""}`}>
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
              {on && name === "delay" && (
                <div className="mt-2 flex items-center justify-center gap-1" role="group" aria-label="División del delay">
                  {DELAY_DIVISIONS.map(([beats, label]) => (
                    <Button
                      key={label}
                      active={(track.fx.delay.division ?? 0.75) === beats}
                      aria-label={`Delay ${label}`}
                      onClick={() => commit(patchFx("delay", { division: beats }))}
                    >
                      {label}
                    </Button>
                  ))}
                  <span className="ml-1 text-[11px] text-mute">sigue el BPM</span>
                </div>
              )}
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
      {isAudioTrack(track) && (
        <Button
          className="w-full font-black tracking-wide"
          active={isEazyVoiceActive(track)}
          onClick={() => openEazyVoice(track.id)}
          aria-label={`Abrir EAZY VOICE en ${track.name}`}
          title="Plugin vocal EAZY VOICE"
        >
          ♥ EAZY VOICE
        </Button>
      )}
      {fxOpen && <FxEditor track={track} onClose={() => setFxOpen(false)} />}
    </div>
  );
}

function ClipLight() {
  const [clip, setClip] = useState(false);
  useEffect(() => {
    let raf = 0;
    let holdUntil = 0;
    const draw = () => {
      if (engine.masterPeak() > 0.99) holdUntil = performance.now() + 900;
      setClip(performance.now() < holdUntil);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <span aria-label={clip ? "La mezcla está saturando" : "Sin saturación"} title="Luz de clip: se enciende si la mezcla satura antes del limitador"
      className={`inline-block h-2.5 w-2.5 rounded-full ${clip ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]" : "bg-white/15"}`} />
  );
}

export default function Mixer() {
  const project = useStore((s) => s.project)!;
  const commit = useStore((s) => s.commit);
  const fxTrackId = useUi((s) => s.fxTrackId);
  const fxTrack = project.tracks.find((t) => t.id === fxTrackId);
  const { update } = useStore.getState();
  return (
    <section aria-label="Mixer" className="anim-panel shrink-0 border-t border-line bg-[linear-gradient(180deg,#17101b,#100a13)]">
      <div className="flex items-center gap-2 px-3 pt-2">
        <Icon name="mixer" size={14} />
        <h2 className="text-[11px] font-bold tracking-[0.2em] text-mute uppercase">Mixer</h2>
        <span className="text-[11px] text-mute/70">{project.tracks.length} canal{project.tracks.length === 1 ? "" : "es"}</span>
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
          <div className="flex items-center gap-1.5 text-[10px] text-mute"><ClipLight /> clip</div>
          <Button className="w-full" active={project.masterLimiter ?? true} aria-pressed={project.masterLimiter ?? true}
            title="Limitador Pegada EAZY: techo -1 dBFS, fuerte sin saturar"
            onClick={() => commit((p) => ({ ...p, masterLimiter: !(p.masterLimiter ?? true) }))}>
            Pegada EAZY
          </Button>
          <Button className="w-full" active={project.sidechain ?? false} aria-pressed={project.sidechain ?? false}
            title="Sidechain: el 808 baja un instante con cada kick"
            onClick={() => commit((p) => ({ ...p, sidechain: !(p.sidechain ?? false) }))}>
            Sidechain 808
          </Button>
        </div>
      </div>
      {fxTrack && <FxEditor track={fxTrack} onClose={() => useUi.setState({ fxTrackId: null })} />}
    </section>
  );
}
