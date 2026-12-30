import { describe, expect, it } from "vitest";
import { splitClip, trimEnd, trimStart } from "../lib/audio/edit";
import { eventsInRange, isAudible } from "../lib/audio/scheduler";
import { encodeWav } from "../lib/audio/wav";
import { Clip, newProject, newTrack } from "../lib/types";

// A 120 BPM, 1 beat = 0.5 s
const clip: Clip = { id: "c", trackId: "t", assetId: "a", name: "x", startBeat: 4, offset: 1, duration: 2, gain: 1 };

describe("edición de clips", () => {
  it("corta sin perder ni duplicar audio", () => {
    const [l, r] = splitClip(clip, 5, 120)!;
    expect(l.duration).toBeCloseTo(0.5);
    expect(r).toMatchObject({ startBeat: 5, offset: 1.5, duration: 1.5 });
    expect(r.id).not.toBe(l.id);
  });
  it("no corta fuera del clip ni en sus bordes", () => {
    expect(splitClip(clip, 2, 120)).toBeNull();
    expect(splitClip(clip, 4, 120)).toBeNull();
    expect(splitClip(clip, 8, 120)).toBeNull();
  });
  it("recorta el inicio respetando el comienzo del archivo", () => {
    const c = trimStart(clip, 0, 120);
    expect(c).toMatchObject({ offset: 0, duration: 3, startBeat: 2 });
  });
  it("recorta el final sin pasar del archivo", () => {
    expect(trimEnd(clip, 100, 120, 5).duration).toBe(4);
  });
});

describe("planificador", () => {
  it("calcula retraso, offset y duración al empezar a mitad de un clip", () => {
    const [e] = eventsInRange([clip], 120, 6);
    expect(e).toMatchObject({ delay: 0, offset: 2, duration: 1 });
  });
  it("recorta en el final del loop y omite clips fuera de rango", () => {
    const [e] = eventsInRange([clip], 120, 0, 6);
    expect(e).toMatchObject({ delay: 2, offset: 1, duration: 1 });
    expect(eventsInRange([clip], 120, 8)).toHaveLength(0);
  });
  it("aplica mute y solo", () => {
    const p = newProject();
    const [a, b] = [p.tracks[0], newTrack(1)];
    p.tracks = [a, { ...b, solo: true }];
    expect(isAudible(p, a.id)).toBe(false);
    expect(isAudible(p, b.id)).toBe(true);
    p.tracks = [a, { ...b, solo: true, mute: true }];
    expect(isAudible(p, b.id)).toBe(false);
  });
});

describe("WAV", () => {
  it("escribe cabecera y muestras estéreo, recortando la saturación", () => {
    const v = new DataView(encodeWav([new Float32Array([2, 0]), new Float32Array([-2, 0.5])], 44100));
    expect(v.byteLength).toBe(52);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getInt16(44, true)).toBe(32767);
    expect(v.getInt16(46, true)).toBe(-32768);
  });
});
