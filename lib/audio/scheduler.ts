// Cálculo puro de eventos. El motor los entrega al reloj de Web Audio (preciso a nivel de muestra).
import { Clip, DRUM_SOUNDS, DrumSound, NoteClip, patternBeats, patternStepCount, Project } from "../types";
import { beatsToSec, clipEndBeat } from "./edit";

export interface AudioEvent {
  clip: Clip;
  delay: number; // segundos desde el inicio del segmento
  offset: number; // segundos dentro del archivo
  duration: number;
  elapsed: number; // segundos dentro del clip al empezar el fragmento (para los fades)
}

/** Fragmentos de clips que suenan dentro de [fromBeat, toBeat). */
export function eventsInRange(clips: Clip[], bpm: number, fromBeat: number, toBeat = Infinity): AudioEvent[] {
  const out: AudioEvent[] = [];
  for (const clip of clips) {
    if (clip.muted) continue; // toma descartada
    const start = Math.max(clip.startBeat, fromBeat);
    const end = Math.min(clipEndBeat(clip, bpm), toBeat);
    if (end - start <= 1e-6) continue;
    out.push({
      clip,
      delay: beatsToSec(start - fromBeat, bpm),
      offset: clip.offset + beatsToSec(start - clip.startBeat, bpm),
      duration: beatsToSec(end - start, bpm),
      elapsed: beatsToSec(start - clip.startBeat, bpm),
    });
  }
  return out;
}

export const songEndBeat = (p: Project) =>
  Math.max(0, ...p.clips.map((c) => clipEndBeat(c, p.bpm)), ...p.noteClips.map((c) => c.startBeat + c.length));

export interface NoteEvent {
  trackId: string;
  beat: number; // posición en el timeline
  length: number;
  velocity: number;
  pitch?: number;
  sound?: DrumSound;
}

/**
 * Notas y golpes que comienzan en [from, to). Con `sustained`, incluye además las notas del
 * sintetizador que ya venían sonando en `from` (al reproducir desde la mitad).
 * `limit` es el final del segmento (loop): ninguna nota lo sobrepasa.
 */
export function noteEventsInRange(p: Project, from: number, to: number, sustained = false, limit = Infinity): NoteEvent[] {
  const out: NoteEvent[] = [];
  for (const clip of p.noteClips) {
    const end = Math.min(clip.startBeat + clip.length, limit);
    if (end <= from || clip.startBeat >= to) continue;
    if (clip.patternId) patternEvents(p, clip, from, Math.min(to, end), out);
    else
      for (const n of clip.notes ?? []) {
        let beat = clip.startBeat + n.start - clip.offset;
        const noteEnd = Math.min(beat + n.length, end);
        if (beat < clip.startBeat - 1e-9) continue; // recortada por la izquierda
        if (beat < from - 1e-9) {
          if (!sustained || noteEnd <= from + 1e-9) continue;
          beat = from;
        }
        if (beat >= to - 1e-9 || beat >= end - 1e-9) continue;
        out.push({ trackId: clip.trackId, beat, length: noteEnd - beat, velocity: n.velocity, pitch: n.pitch });
      }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

function patternEvents(p: Project, clip: NoteClip, from: number, to: number, out: NoteEvent[]) {
  const pattern = p.patterns.find((x) => x.id === clip.patternId);
  const kit = p.tracks.find((t) => t.id === clip.trackId)?.kit;
  if (!pattern) return;
  const totalSteps = patternStepCount(pattern);
  const swing = Math.max(0, Math.min(0.6, pattern.swing ?? 0));
  const origin = clip.startBeat - clip.offset; // beat del timeline donde cae el paso 0
  const first = Math.max(from, clip.startBeat);
  // Un paso con swing/rolls puede caer un poco después de su rejilla:
  // se mira un paso antes para no perder golpes en el borde del segmento.
  for (let i = Math.ceil((first - origin) * 4 - 1 - 1e-6); origin + i / 4 < to - 1e-9; i++) {
    const step = ((i % totalSteps) + totalSteps) % totalSteps;
    const swung = origin + i / 4 + (step % 2 === 1 ? swing * 0.25 : 0);
    for (const { id } of DRUM_SOUNDS) {
      if (!pattern.steps[id]?.[step] || kit?.[id].mute) continue;
      const velocity = (kit?.[id].volume ?? 0.8) * Math.max(0.05, Math.min(1, pattern.velocity?.[id]?.[step] ?? 1));
      const roll = Math.max(1, Math.min(4, Math.round(pattern.rolls?.[id]?.[step] ?? 1)));
      for (let r = 0; r < roll; r++) {
        const beat = swung + (r * 0.25) / roll;
        if (beat < from - 1e-9 || beat >= to - 1e-9) continue;
        out.push({
          trackId: clip.trackId,
          beat,
          length: 0.25 / roll,
          velocity: velocity * (r === 0 ? 1 : 0.82),
          sound: id,
        });
      }
    }
  }
}

export { patternBeats };

/** Pista audible según mute/solo. */
export function isAudible(p: Project, trackId: string) {
  const t = p.tracks.find((x) => x.id === trackId);
  if (!t || t.mute) return false;
  return t.solo || !p.tracks.some((x) => x.solo);
}
