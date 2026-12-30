"use client";
import { ButtonHTMLAttributes, InputHTMLAttributes, useRef } from "react";
import { useStore } from "@/lib/store/useProjectStore";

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
} as const;

export function Icon({ name, size = 18 }: { name: keyof typeof PATHS; size?: number }) {
  const solid = ["play", "pause", "stop", "record"].includes(name);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={solid ? "currentColor" : "none"} stroke="currentColor" strokeWidth={solid ? 1 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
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

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className="max-h-[85dvh] w-full max-w-lg overflow-auto rounded-t-2xl border border-line bg-panel p-4 sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{title}</h2>
          <Button onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}
