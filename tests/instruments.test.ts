import { describe, expect, it } from "vitest";
import { quantizeNotes, splitNoteClip, trimNoteStart } from "../lib/audio/edit";
import { noteEventsInRange, songEndBeat } from "../lib/audio/scheduler";
import { envelopeLevel, midiToHz } from "../lib/instruments/synthesizer";
import { inScale, noteName } from "../lib/midi/pianoRoll";
import { defaultKit, migrate, newPattern, newProject, NoteClip, Project } from "../lib/types";

const midi: NoteClip = { id: "m", trackId: "s", name: "", startBeat: 4, length: 4, offset: 0, notes: [{ id: "n", pitch: 60, start: 1, length: 2, velocity: 0.5 }] };

function drumProject() {
  const p = newProject();
  const pattern = newPattern(0);
  pattern.steps.kick[0] = true;
  pattern.steps.snare[4] = true;
  p.patterns = [pattern];
  p.tracks = [{ ...p.tracks[0], id: "d", kind: "drum", kit: defaultKit() }];
  p.noteClips = [{ id: "c", trackId: "d", name: "", startBeat: 0, length: 8, offset: 0, patternId: pattern.id }];
  return p;
}

describe("patrones", () => {
  it("se repiten cada compás a lo largo del clip", () => {
    const beats = noteEventsInRange(drumProject(), 0, Infinity).map((e) => `${e.sound}@${e.beat}`);
    expect(beats).toEqual(["kick@0", "snare@1", "kick@4", "snare@5"]);
  });
  it("respetan mute por sonido y rangos sin duplicar golpes en los bordes", () => {
    const p = drumProject();
    expect([...noteEventsInRange(p, 0, 1), ...noteEventsInRange(p, 1, 2)]).toHaveLength(2);
    p.tracks[0].kit!.kick.mute = true;
    expect(noteEventsInRange(p, 0, 8).every((e) => e.sound === "snare")).toBe(true);
  });
  it("un clip cortado mantiene la fase del patrón", () => {
    const p = drumProject();
    const [, right] = splitNoteClip(p.noteClips[0], 1)!;
    p.noteClips = [right];
    expect(noteEventsInRange(p, 0, 4).map((e) => e.beat)).toEqual([1]);
  });
});

describe("notas MIDI", () => {
  const project = (): Project => ({ ...newProject(), noteClips: [midi] });
  it("se colocan según el clip y cuentan para el final de la canción", () => {
    expect(noteEventsInRange(project(), 0, 16)).toMatchObject([{ beat: 5, length: 2, pitch: 60, velocity: 0.5 }]);
    expect(songEndBeat(project())).toBe(8);
  });
  it("recupera una nota sostenida solo al empezar desde la mitad y respeta el loop", () => {
    expect(noteEventsInRange(project(), 6, 16)).toHaveLength(0);
    expect(noteEventsInRange(project(), 6, 16, true)).toMatchObject([{ beat: 6, length: 1 }]);
    expect(noteEventsInRange(project(), 4, 6, false, 6)[0].length).toBe(1);
  });
  it("recorte y cuantización", () => {
    expect(noteEventsInRange({ ...newProject(), noteClips: [trimNoteStart(midi, 6)] }, 0, 16)).toHaveLength(0);
    expect(quantizeNotes([{ ...midi.notes![0], start: 1.13 }], 0.25)[0].start).toBe(1.25);
  });
});

describe("sintetizador y teoría", () => {
  it("frecuencia, envolvente y escala", () => {
    expect(midiToHz(69)).toBe(440);
    const env = { attack: 0.1, decay: 0.1, sustain: 0.5 };
    expect(envelopeLevel(env, 0.05)).toBeCloseTo(0.5);
    expect(envelopeLevel(env, 0.15)).toBeCloseTo(0.75);
    expect(envelopeLevel(env, 1)).toBe(0.5);
    expect(noteName(60)).toBe("C4");
    expect(inScale(63, "C menor")).toBe(true);
    expect(inScale(64, "C menor")).toBe(false);
  });
});

describe("compatibilidad", () => {
  it("migra un proyecto v0.1 sin perder datos", () => {
    const { noteClips, patterns, ...old } = newProject("viejo");
    const m = migrate({ ...old, schema: 1 } as Project);
    expect(m).toMatchObject({ schema: 4, name: "viejo", noteClips: [], patterns: [] });
    expect(m.tracks[0].fx.autotune.on).toBe(false);
  });
});
