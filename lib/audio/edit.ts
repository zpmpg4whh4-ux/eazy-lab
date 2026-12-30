// Operaciones puras de edición (sin Web Audio ni DOM): fáciles de probar.
import { Clip, Note, NoteClip, uid } from "../types";

export const MIN_CLIP = 0.05; // segundos

export const beatsToSec = (beats: number, bpm: number) => (beats * 60) / bpm;
export const secToBeats = (sec: number, bpm: number) => (sec * bpm) / 60;
export const clipEndBeat = (c: Clip, bpm: number) => c.startBeat + secToBeats(c.duration, bpm);
export const snapBeat = (beat: number, step: number) => (step > 0 ? Math.round(beat / step) * step : beat);
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Corta un clip en `beat`. Devuelve null si el corte cae fuera (o demasiado cerca del borde). */
export function splitClip(clip: Clip, beat: number, bpm: number): [Clip, Clip] | null {
  const at = beatsToSec(beat - clip.startBeat, bpm);
  if (at < MIN_CLIP || at > clip.duration - MIN_CLIP) return null;
  return [
    { ...clip, duration: at },
    { ...clip, id: uid(), startBeat: beat, offset: clip.offset + at, duration: clip.duration - at },
  ];
}

/** Recorta el borde izquierdo: el audio queda fijo en el tiempo. */
export function trimStart(clip: Clip, newStartBeat: number, bpm: number): Clip {
  const delta = clamp(
    beatsToSec(newStartBeat - clip.startBeat, bpm),
    Math.max(-clip.offset, -beatsToSec(clip.startBeat, bpm)),
    clip.duration - MIN_CLIP,
  );
  return {
    ...clip,
    startBeat: clip.startBeat + secToBeats(delta, bpm),
    offset: clip.offset + delta,
    duration: clip.duration - delta,
  };
}

/** Recorta el borde derecho, sin pasar del final del archivo. */
export function trimEnd(clip: Clip, newEndBeat: number, bpm: number, assetDuration: number): Clip {
  const duration = clamp(beatsToSec(newEndBeat - clip.startBeat, bpm), MIN_CLIP, assetDuration - clip.offset);
  return { ...clip, duration };
}

export const MIN_BEATS = 0.25;

export function splitNoteClip(clip: NoteClip, beat: number): [NoteClip, NoteClip] | null {
  const at = beat - clip.startBeat;
  if (at < MIN_BEATS || at > clip.length - MIN_BEATS) return null;
  // Las dos mitades comparten las notas; la ventana (offset/length) decide qué suena en cada una.
  return [
    { ...clip, length: at },
    { ...clip, id: uid(), startBeat: beat, offset: clip.offset + at, length: clip.length - at, notes: clip.notes?.map((n) => ({ ...n, id: uid() })) },
  ];
}

export function trimNoteStart(clip: NoteClip, newStartBeat: number): NoteClip {
  const delta = clamp(newStartBeat - clip.startBeat, Math.max(-clip.offset, -clip.startBeat), clip.length - MIN_BEATS);
  return { ...clip, startBeat: clip.startBeat + delta, offset: clip.offset + delta, length: clip.length - delta };
}

export const trimNoteEnd = (clip: NoteClip, newEndBeat: number): NoteClip => ({ ...clip, length: Math.max(MIN_BEATS, newEndBeat - clip.startBeat) });

/** Alinea el inicio de las notas (todas, o solo `id`) a la cuadrícula. */
export const quantizeNotes = (notes: Note[], step: number, id?: string | null): Note[] =>
  notes.map((n) => (id && n.id !== id ? n : { ...n, start: Math.max(0, snapBeat(n.start, step)) }));
