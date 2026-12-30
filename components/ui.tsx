"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, useEffect, useRef } from "react";
import { engine } from "@/lib/audio/engine";
import { useStore } from "@/lib/store/useProjectStore";
import { Track } from "@/lib/types";
import { dragValue, keyValue, valueAngle, valueRatio } from "@/lib/ui/knob";

const PATHS = {
  play: "M7 4l13 8-13 8z",
  pause: "M7 4h4v16H7zM13 4h4v16h-4z",
  stop: "M6 6h12v12H6z",
  record: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z",
  loop: "M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3",
  metronome: "M9 3h6l3 18H6zM12 15l5-9",
  plus: "M12 5v14M5 12h14",
  import: "M12 3v12M7 10l5 5 5-5M4 21h16",
  export: "M12 15V3M7 8l5-5 5 5M4 21h16",
  cut: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
  mixer: "M5 21v-7M5 10V3M12 21v-9M12 8V3M19 21v-5M19 12V3M2 14h6M9 8h6M16 16h6",
  folder: "M3 6h6l2 2h10v11H3z",
  settings: "M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
  close: "M6 6l12 12M18 6L6 18",
  drum: "M4 10a8 3 0 0 0 16 0M4 10v7a8 3 0 0 0 16 0v-7M4 10a8 3 0 0 1 16 0M7 3l4 5M17 3l-4 5",
  keys: "M4 5h16v14H4zM8 5v8M12 5v8M16 5v8M8 19v-6M12 19v-6M16 19v-6",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  wave: "M3 12h2l2-6 3 12 3-16 3 14 2-4h3",
  bass: "M3 14c3 0 3-6 6-6s3 10 6 10 3-4 6-4",
  grid: "M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16",
  music: "M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  home: "M4 11l8-7 8 7M6 9v11h12V9M10 20v-6h4v6",
  cloud: "M7 18a4 4 0 1 1 .6-7.96A5.5 5.5 0 0 1 18.3 12 3.5 3.5 0 0 1 17.5 18zM12 12v8M9 17l3-3 3 3",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const solid = ["play", "pause", "stop", "record"].includes(name);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={solid ? "currentColor" : "none"} stroke="currentColor" strokeWidth={solid ? 1 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Icono según el tipo de pista (y el nombre, para 808/voz de las plantillas). */
export function trackIcon(track: Track): IconName {
  if (track.kind === "drum") return "drum";
  if (track.kind === "synth") return /808|bajo|bass/i.test(track.name) ? "bass" : "keys";
  return /voz|vocal|voice/i.test(track.name) ? "mic" : "wave";
}

export function Button({ active, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={`btn ${active ? "btn-active" : ""} ${className}`}
    />
  );
}

/** Slider que crea un solo punto de deshacer por gesto. */
export function Slider(props: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & { value: number; onValue: (v: number) => void }) {
  const { onValue, ...rest } = props;
  const touched = useRef(false);
  return (
    <input
      type="range"
      {...rest}
      onPointerDown={() => (touched.current = false)}
      onKeyDown={() => (touched.current = false)}
      onChange={(e) => {
        if (!touched.current) {
          useStore.getState().checkpoint();
          touched.current = true;
        }
        onValue(Number(e.target.value));
      }}
    />
  );
}

/**
 * Perilla de plugin: arrastre vertical (Shift = fino), teclado con flechas,
 * doble clic/toque para volver al valor por defecto. Un solo punto de
 * deshacer por gesto, igual que Slider.
 */
export function Knob({
  label,
  value,
  min,
  max,
  step,
  onValue,
  format = (v: number) => String(v),
  defaultValue,
  size = 52,
  color = "#ff2ee6",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onValue: (v: number) => void;
  format?: (v: number) => string;
  defaultValue?: number;
  size?: number;
  color?: string;
}) {
  const gesture = useRef<{ y: number; start: number; checkpointed: boolean } | null>(null);
  const ratio = valueRatio(value, min, max);
  const angle = valueAngle(value, min, max);
  // Arco de 270°: circunferencia útil y desplazamiento según el valor.
  const r = 20;
  const arc = (270 / 360) * 2 * Math.PI * r;
  // En parámetros bipolares el arco nace en el centro (0), como en un plugin.
  const bipolar = min < 0 && max > 0;
  const arcFrom = bipolar ? Math.min(ratio, valueRatio(0, min, max)) : 0;
  const arcLen = bipolar ? Math.abs(ratio - valueRatio(0, min, max)) : ratio;

  const begin = () => useStore.getState().checkpoint();

  return (
    <div className="flex w-[4.4rem] shrink-0 flex-col items-center gap-0.5">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={format(value)}
        title={`${label}: ${format(value)}${defaultValue !== undefined ? " · doble clic para restablecer" : ""}`}
        className="knob relative"
        style={{ width: size, height: size }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = { y: e.clientY, start: value, checkpointed: false };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g) return;
          const next = dragValue(g.start, g.y - e.clientY, min, max, step, e.shiftKey);
          if (next === value) return;
          if (!g.checkpointed) {
            begin();
            g.checkpointed = true;
          }
          onValue(next);
        }}
        onPointerUp={() => (gesture.current = null)}
        onPointerCancel={() => (gesture.current = null)}
        onDoubleClick={() => {
          if (defaultValue === undefined || defaultValue === value) return;
          begin();
          onValue(defaultValue);
        }}
        onKeyDown={(e) => {
          const next = keyValue(e.key, value, min, max, step, e.shiftKey);
          if (next === null) return;
          e.preventDefault();
          e.stopPropagation();
          if (next !== value) {
            begin();
            onValue(next);
          }
        }}
      >
        <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="24" r={r} fill="none" stroke="#332239" strokeWidth="3.5" strokeLinecap="round"
            strokeDasharray={`${arc} ${2 * Math.PI * r}`} transform="rotate(135 24 24)" />
          <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round"
            strokeDasharray={`${arc * arcLen} ${2 * Math.PI * r}`} transform={`rotate(${135 + arcFrom * 270} 24 24)`}
            style={{ filter: `drop-shadow(0 0 3px ${color}88)` }} />
          <circle cx="24" cy="24" r="14.5" fill="url(#knob-body)" stroke="#0a060c" />
          <defs>
            <radialGradient id="knob-body" cx="38%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#4a3350" />
              <stop offset="55%" stopColor="#241627" />
              <stop offset="100%" stopColor="#120a15" />
            </radialGradient>
          </defs>
          <line x1="24" y1="24" x2="24" y2="12.5" stroke="#ffd7fa" strokeWidth="2.4" strokeLinecap="round"
            transform={`rotate(${angle} 24 24)`} />
        </svg>
      </div>
      <span className="w-full truncate text-center text-[10px] leading-tight text-mute">{label}</span>
      <span className="-mt-0.5 text-[10px] font-semibold tabular-nums text-white/90">{format(value)}</span>
    </div>
  );
}

/**
 * Medidor de nivel con retención de pico (la rayita que se queda arriba).
 * Vertical para el mixer, horizontal mini para cabeceras de pista.
 */
export function LevelMeter({ trackId, horizontal = false, className = "" }: { trackId: string | null; horizontal?: boolean; className?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const peakMark = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = 0;
    let peak = 0;
    let peakAt = 0;
    const draw = (now: number) => {
      shown = Math.max(engine.level(trackId), shown * 0.88);
      if (shown >= peak || now - peakAt > 900) {
        peak = Math.max(shown, now - peakAt > 900 ? shown : peak);
        if (shown >= peak) peakAt = now;
      }
      const pct = `${Math.min(100, shown * 100)}%`;
      const peakPct = `${Math.min(100, peak * 100)}%`;
      if (bar.current) {
        if (horizontal) bar.current.style.width = pct;
        else bar.current.style.height = pct;
      }
      if (peakMark.current) {
        if (horizontal) peakMark.current.style.left = peakPct;
        else peakMark.current.style.bottom = peakPct;
        peakMark.current.style.opacity = peak > 0.02 ? "1" : "0";
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [trackId, horizontal]);
  const gradient = horizontal
    ? "linear-gradient(to right,#7a1a6e,#ff2ee6 62%,#ff7df0 85%,#fbbf24)"
    : "linear-gradient(to top,#7a1a6e,#ff2ee6 62%,#ff7df0 85%,#fbbf24)";
  return (
    <div
      aria-hidden
      className={`relative overflow-hidden rounded bg-black/80 shadow-[inset_0_1px_4px_rgba(0,0,0,0.9)] ${horizontal ? "h-1.5 w-full" : "h-full w-2.5"} ${className}`}
    >
      <div ref={bar} className={horizontal ? "absolute inset-y-0 left-0" : "absolute inset-x-0 bottom-0"} style={{ background: gradient }} />
      <div
        ref={peakMark}
        className={horizontal ? "absolute inset-y-0 w-[2px] bg-amber-300" : "absolute inset-x-0 h-[2px] bg-amber-300"}
        style={{ opacity: 0 }}
      />
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] sm:items-center" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className="anim-modal max-h-[85dvh] w-full max-w-lg overflow-auto rounded-t-2xl border border-line bg-panel p-4 shadow-[0_24px_60px_rgba(0,0,0,0.7)] sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold tracking-wide">{title}</h2>
          <Button onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
