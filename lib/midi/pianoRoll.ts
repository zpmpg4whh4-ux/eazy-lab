// Teoría mínima para el Piano Roll.
export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const LOW_PITCH = 24; // C1
export const HIGH_PITCH = 96; // C7

export const noteName = (pitch: number) => `${NOTE_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
export const isBlackKey = (pitch: number) => NOTE_NAMES[pitch % 12].includes("#");

/** ¿La altura pertenece a la tonalidad del proyecto? (p. ej. "F# menor", escala natural) */
export function inScale(pitch: number, key: string) {
  const [root, mode] = key.split(" ");
  const steps = mode === "menor" ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  return steps.includes((pitch - NOTE_NAMES.indexOf(root) + 120) % 12);
}
