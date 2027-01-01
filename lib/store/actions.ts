// Acciones compartidas entre botones y atajos de teclado.
import { create } from "zustand";
import { createAsset, createAssetFromChannels, peaksCache } from "../audio/assets";
import { BackupFile, makeBackup, parseBackup } from "../audio/backup";
import { buildPublishRow, CommunityProject, fetchCommunityPayload, isCommunityConfigured, listCommunityProjects, publishCommunityProject } from "../community/community";
import { encodeMp3 } from "../audio/mp3";
import { timeStretch } from "../audio/stretch";
import { db } from "../db/db";
import { beatsToSec, clipEndBeat, secToBeats, snapBeat, splitClip, splitNoteClip } from "../audio/edit";
import { engine } from "../audio/engine";
import { renderMix } from "../audio/exporter";
import { Recording } from "../audio/recorder";
import { Clip, defaultKit, DrumSound, defaultSynth, newPattern, NoteClip, newTrack, patternBeats, Project, projectAssetIds, TrackKind, uid } from "../types";
import { patchClip, patchTrack, useStore } from "./useProjectStore";
import { deriveEazyVoice } from "../effects/eazyVoice";

export type Screen = "home" | "studio";
export type HomeTool = "voice" | "synth" | "sampler" | "backup";

interface Ui {
  screen: Screen;
  pendingTool: HomeTool | null;
  fxTrackId: string | null;
  /** Pista con la ventana del plugin EAZY VOICE abierta. */
  voiceTrackId: string | null;
  playing: boolean;
  recording: { trackId: string; startBeat: number; peaks: number[] } | null;
  busy: string | null;
  metronome: boolean;
  snap: number; // en beats; 0 = libre
  pxPerBeat: number;
  mixerOpen: boolean;
  editor: string | null; // pista de instrumento abierta en el panel inferior
  editorClip: string | null; // clip de notas abierto en el Piano Roll
  patternId: string | null; // patrón abierto en la drum machine
  selectedNote: string | null;
  lastTake: string | null; // id del clip
  deviceId: string;
  processing: boolean;
  latencyMs: number;
  /** Cuenta de entrada activa (1 compás) y número en pantalla (4..1). */
  countInOn: boolean;
  countIn: number | null;
  /** Monitoreo con FX (solo audífonos con cable). */
  monitor: boolean;
}

// Ajustes de grabación persistentes por dispositivo (latencia incluida).
const REC_SETTINGS = "eazy-lab:recording";
const savedRec = (): Partial<Ui> => {
  try {
    return JSON.parse(localStorage.getItem(REC_SETTINGS) ?? "{}") as Partial<Ui>;
  } catch {
    return {};
  }
};
export function saveRecSettings(patch: Partial<Pick<Ui, "deviceId" | "processing" | "latencyMs" | "countInOn" | "monitor">>) {
  useUi.setState(patch);
  const { deviceId, processing, latencyMs, countInOn, monitor } = useUi.getState();
  try {
    localStorage.setItem(REC_SETTINGS, JSON.stringify({ deviceId, processing, latencyMs, countInOn, monitor }));
  } catch {
    /* almacenamiento lleno: el ajuste vive en memoria */
  }
}

export const useUi = create<Ui>(() => ({
  screen: "home",
  pendingTool: null,
  fxTrackId: null,
  voiceTrackId: null,
  playing: false,
  recording: null,
  busy: null,
  metronome: false,
  snap: 0.25,
  pxPerBeat: 32,
  mixerOpen: false,
  editor: null,
  editorClip: null,
  patternId: null,
  selectedNote: null,
  lastTake: null,
  deviceId: "",
  processing: false,
  latencyMs: 0,
  countInOn: true,
  countIn: null,
  monitor: false,
  ...(typeof localStorage !== "undefined" ? savedRec() : {}),
}));

useStore.subscribe((s, prev) => {
  if (s.project?.id !== prev.project?.id) useUi.setState({ editor: null, editorClip: null, patternId: null, selectedNote: null, playing: false });
});

const store = () => useStore.getState();
const fail = (e: unknown) => store().notify((e as Error).message, true);

let active: { rec: Recording; playAt: number; projectId: string; timer: ReturnType<typeof setInterval> } | null = null;
let starting = false;

export async function togglePlay() {
  if (useUi.getState().recording) return stop();
  try {
    if (engine.playing) engine.pause();
    else await engine.play();
    useUi.setState({ playing: engine.playing });
  } catch (e) {
    fail(e);
  }
}

export async function stop() {
  if (active) await finishRecording();
  engine.stop();
  useUi.setState({ playing: false });
}

export async function toggleRecord() {
  if (active) return stop();
  if (starting) return;
  const s = store();
  const project = s.project;
  if (!project) return;
  starting = true;
  let rec: Recording | null = null;
  try {
    const chosen = project.tracks.find((t) => t.id === s.selectedTrack);
    let track = chosen && isAudioTrack(chosen) ? chosen : chosen ? undefined : project.tracks.find(isAudioTrack);
    if (!track) {
      track = newTrack(project.tracks.length);
      const t = track;
      s.commit((p) => ({ ...p, tracks: [...p.tracks, t] }));
      s.select(null, t.id);
    }
    if (track.locked) throw new Error("La pista seleccionada está bloqueada.");
    engine.pause();
    const { deviceId, processing, countInOn, monitor } = useUi.getState();
    await engine.init();
    engine.sync(project);
    rec = await Recording.start(deviceId, processing, monitor ? engine.trackInput(track.id) : null);
    const startBeat = engine.getPositionBeats();
    if (countInOn) {
      // Cuenta de entrada de 1 compás: clics + 4,3,2,1 en pantalla.
      const ctx = engine.context!;
      const beatSec = 60 / project.bpm;
      const at = ctx.currentTime + 0.08;
      engine.countIn(at, project.bpm);
      for (let i = 0; i < 4; i++) {
        setTimeout(() => useUi.setState({ countIn: 4 - i }), Math.max(0, (at + i * beatSec - ctx.currentTime) * 1000));
      }
      await new Promise((r) => setTimeout(r, Math.max(0, (at + 4 * beatSec - ctx.currentTime) * 1000)));
      useUi.setState({ countIn: null });
    }
    const playAt = await engine.play({ loop: false });
    const peaks: number[] = [];
    const recording = rec;
    const timer = setInterval(() => {
      peaks.push(recording.level());
      const r = useUi.getState().recording;
      if (r) useUi.setState({ recording: { ...r, peaks } });
    }, 50);
    active = { rec: recording, playAt, projectId: project.id, timer };
    useUi.setState({ playing: true, recording: { trackId: track.id, startBeat, peaks } });
  } catch (e) {
    // Si algo falló tras abrir el micrófono (p. ej. engine.play), ciérralo:
    // la grabación nunca llegó a quedar activa y nadie más lo detendría.
    if (rec && !active) await rec.stop(engine.context?.currentTime ?? 0).catch(() => {});
    fail(e);
  } finally {
    starting = false;
  }
}

async function finishRecording() {
  const current = active;
  const info = useUi.getState().recording;
  if (!current || !info) return;
  active = null;
  clearInterval(current.timer);
  useUi.setState({ busy: "Guardando toma…" });
  try {
    const take = await current.rec.stop(current.playAt);
    // Comprobar el proyecto antes de crear el asset: si el usuario cambió de
    // proyecto mientras grababa, no dejar un archivo huérfano en la base.
    if (store().project?.id !== current.projectId) return;
    const existing = store().project!.clips.filter(
      (c) => c.trackId === info.trackId && Math.abs(c.startBeat - info.startBeat) < 0.01 && (c.takeGroup || c.name.startsWith("Toma ")),
    );
    const n = existing.length + 1;
    const asset = await createAsset(take.blob, `Toma ${n}`);
    const ctx = engine.context!;
    const latency = (ctx.outputLatency || ctx.baseLatency || 0) + useUi.getState().latencyMs / 1000;
    const offset = Math.min(take.preRoll + latency, Math.max(0, asset.duration - 0.05));
    const group = existing[0]?.takeGroup ?? uid();
    const clip: Clip = { id: uid(), trackId: info.trackId, assetId: asset.id, name: asset.name, startBeat: info.startBeat, offset, duration: asset.duration - offset, gain: 1, takeGroup: group };
    store().commit((p) => ({
      ...p,
      clips: [
        // La toma nueva suena; las anteriores del grupo quedan guardadas.
        ...p.clips.map((c) => (existing.some((e) => e.id === c.id) ? { ...c, takeGroup: group, muted: true } : c)),
        clip,
      ],
    }));
    store().select(clip.id, info.trackId);
    useUi.setState({ lastTake: clip.id });
    await store().flush();
    store().notify(`${asset.name} guardada.`);
  } catch (e) {
    fail(e);
  } finally {
    useUi.setState({ recording: null, busy: null });
  }
}

/** Elige cuál toma del grupo suena (las demás quedan guardadas). */
export function chooseTake(clipId: string) {
  const p = store().project;
  const clip = p?.clips.find((c) => c.id === clipId);
  if (!p || !clip?.takeGroup) return;
  store().commit((q) => ({
    ...q,
    clips: q.clips.map((c) => (c.takeGroup === clip.takeGroup ? { ...c, muted: c.id !== clipId } : c)),
  }));
  store().select(clipId, clip.trackId);
  useUi.setState({ lastTake: clipId });
  store().notify(`${clip.name} es la toma que suena.`);
}

/** Escuchar o repetir la última toma. */
export function playTake() {
  const c = store().project?.clips.find((x) => x.id === useUi.getState().lastTake);
  if (c) void engine.preview(c.assetId, c.offset, c.duration);
}

export async function retake() {
  const c = store().project?.clips.find((x) => x.id === useUi.getState().lastTake);
  if (!c) return;
  await stop();
  store().select(null, c.trackId);
  engine.seek(c.startBeat);
  await toggleRecord(); // la toma anterior queda en el grupo, no se borra
}

export async function importFiles(files: Iterable<File>, trackId?: string, atBeat?: number) {
  const list = [...files];
  const s = store();
  const projectId = s.project?.id;
  if (!projectId || !list.length) return;
  let target = trackId ?? s.selectedTrack;
  let beat = atBeat ?? engine.getPositionBeats();
  useUi.setState({ busy: "Importando audio…" });
  for (const file of list) {
    try {
      const asset = await createAsset(file, file.name.replace(/\.[^.]+$/, ""));
      const p = store().project;
      if (p?.id !== projectId) break;
      let track = p.tracks.find((t) => t.id === target && !t.locked && isAudioTrack(t));
      // Cada archivo adicional va a su propia pista si no se indicó destino.
      const needsTrack = !track || p.clips.some((c) => c.trackId === track!.id && c.startBeat < beat + secToBeats(asset.duration, p.bpm) && clipEndBeat(c, p.bpm) > beat);
      if (needsTrack) track = { ...newTrack(p.tracks.length), name: asset.name.slice(0, 40) };
      const dest = track!;
      const clip: Clip = { id: uid(), trackId: dest.id, assetId: asset.id, name: asset.name, startBeat: beat, offset: 0, duration: asset.duration, gain: 1 };
      store().commit((q) => ({ ...q, tracks: needsTrack ? [...q.tracks, dest] : q.tracks, clips: [...q.clips, clip] }));
      store().select(clip.id, dest.id);
      target = dest.id;
      beat = atBeat ?? beat;
    } catch (e) {
      fail(e);
    }
  }
  useUi.setState({ busy: null });
}

type Selection = { p: Project } & ({ clip: Clip; note?: undefined } | { note: NoteClip; clip?: undefined });

const selected = (): Selection | null => {
  const { project, selectedClip } = store();
  const clip = project?.clips.find((c) => c.id === selectedClip);
  const note = project?.noteClips.find((c) => c.id === selectedClip);
  const any = clip ?? note;
  if (!project || !any) return null;
  if (project.tracks.find((t) => t.id === any.trackId)?.locked) {
    store().notify("La pista está bloqueada.", true);
    return null;
  }
  return clip ? { p: project, clip } : { p: project, note: note! };
};

export function splitSelected() {
  const sel = selected();
  if (!sel) return;
  const at = snapBeat(engine.getPositionBeats(), useUi.getState().snap);
  const fail = () => store().notify("Coloca el cursor (clic en la regla) dentro del clip para cortarlo.", true);
  if (sel.note) {
    const parts = splitNoteClip(sel.note, at);
    if (!parts) return fail();
    store().commit((p) => ({ ...p, noteClips: p.noteClips.flatMap((c) => (c.id === sel.note.id ? parts : [c])) }));
    return store().select(parts[1].id);
  }
  const parts = splitClip(sel.clip, at, sel.p.bpm);
  if (!parts) return fail();
  store().commit((p) => ({ ...p, clips: p.clips.flatMap((c) => (c.id === sel.clip.id ? parts : [c])) }));
  store().select(parts[1].id);
}

const copyNoteClip = (c: NoteClip, patch: Partial<NoteClip>): NoteClip => ({ ...c, id: uid(), notes: c.notes?.map((n) => ({ ...n, id: uid() })), ...patch });

export function duplicateSelected() {
  const sel = selected();
  if (!sel) return;
  if (sel.note) {
    const copy = copyNoteClip(sel.note, { startBeat: sel.note.startBeat + sel.note.length });
    store().commit((p) => ({ ...p, noteClips: [...p.noteClips, copy] }));
    return store().select(copy.id);
  }
  const copy = { ...sel.clip, id: uid(), startBeat: clipEndBeat(sel.clip, sel.p.bpm) };
  store().commit((p) => ({ ...p, clips: [...p.clips, copy] }));
  store().select(copy.id);
}

export function deleteSelected() {
  const sel = selected();
  if (!sel) return;
  const id = (sel.clip ?? sel.note).id;
  store().commit((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== id), noteClips: p.noteClips.filter((c) => c.id !== id) }));
  store().select(null);
}

export const isAudioTrack = (t: { kind?: TrackKind }) => !t.kind || t.kind === "audio";

/**
 * Abre la ventana de EAZY VOICE. La primera vez inserta el plugin en la
 * pista: si ya tenía FX vocales, las perillas nacen de ellos; si no,
 * arranca en el preset Melódico.
 */
export function openEazyVoice(trackId: string) {
  const s = store();
  const track = s.project?.tracks.find((t) => t.id === trackId);
  if (track && !track.eazyVoice) s.commit(patchTrack(trackId, { eazyVoice: deriveEazyVoice(track.fx) }));
  useUi.setState({ voiceTrackId: trackId });
}

export function openEditor(trackId: string, clipId?: string) {
  const p = store().project!;
  const clip = p.noteClips.find((c) => c.id === clipId) ?? p.noteClips.find((c) => c.trackId === trackId);
  useUi.setState({
    editor: trackId,
    editorClip: clip?.id ?? null,
    patternId: clip?.patternId ?? useUi.getState().patternId,
    selectedNote: null,
    mixerOpen: false,
  });
}

/** Crea una pista de instrumento con su primer clip en el compás del cursor. */
export function addInstrument(kind: "drum" | "synth") {
  const p = store().project;
  if (!p) return;
  const n = p.tracks.filter((t) => t.kind === kind).length + 1;
  const track = {
    ...newTrack(p.tracks.length),
    name: `${kind === "drum" ? "Batería" : "Synth"} ${n}`,
    kind,
    ...(kind === "drum" ? { kit: defaultKit() } : { synth: defaultSynth() }),
  };
  const pattern = kind === "drum" ? (p.patterns.find((x) => x.id === useUi.getState().patternId) ?? p.patterns[0] ?? newPattern(0)) : null;
  const clip = noteClipFor(track.id, Math.floor(engine.getPositionBeats() / 4) * 4, pattern?.id);
  if (pattern) clip.name = pattern.name;
  store().commit((q) => ({
    ...q,
    tracks: [...q.tracks, track],
    patterns: pattern && !q.patterns.some((x) => x.id === pattern.id) ? [...q.patterns, pattern] : q.patterns,
    noteClips: [...q.noteClips, clip],
  }));
  store().select(clip.id, track.id);
  openEditor(track.id, clip.id);
}

const noteClipFor = (trackId: string, startBeat: number, patternId?: string): NoteClip => {
  const pattern = patternId ? store().project?.patterns.find((x) => x.id === patternId) : undefined;
  return {
    id: uid(),
    trackId,
    name: patternId ? "Patrón" : "MIDI",
    startBeat,
    length: pattern ? patternBeats(pattern) : patternId ? 4 : 8,
    offset: 0,
    ...(patternId ? { patternId } : { notes: [] }),
  };
};

/** Añade un clip MIDI o del patrón abierto. Sin `atBeat`, después del último clip de la pista. */
export function addNoteClip(trackId: string, atBeat?: number) {
  const p = store().project!;
  const track = p.tracks.find((t) => t.id === trackId);
  if (!track || isAudioTrack(track)) return;
  if (track.locked) return store().notify("La pista está bloqueada.", true);
  const pattern = track.kind === "drum" ? p.patterns.find((x) => x.id === useUi.getState().patternId) ?? p.patterns[0] : undefined;
  if (track.kind === "drum" && !pattern) return store().notify("Crea primero un patrón.", true);
  const end = Math.max(0, ...p.noteClips.filter((c) => c.trackId === trackId).map((c) => c.startBeat + c.length));
  const clip = noteClipFor(trackId, atBeat ?? end, pattern?.id);
  if (pattern) clip.name = pattern.name;
  store().commit((q) => ({ ...q, noteClips: [...q.noteClips, clip] }));
  store().select(clip.id, trackId);
  openEditor(trackId, clip.id);
}

export async function togglePattern(patternId: string, trackId: string) {
  try {
    if (useUi.getState().recording) return;
    if (engine.auditioning === patternId) engine.stop();
    else await engine.playPattern(patternId, trackId);
    useUi.setState({ playing: engine.playing });
  } catch (e) {
    fail(e);
  }
}

export function addTrack() {
  const p = store().project;
  if (!p) return;
  const t = newTrack(p.tracks.length);
  store().commit((q) => ({ ...q, tracks: [...q.tracks, t] }));
  store().select(null, t.id);
}

export function duplicateTrack(id: string) {
  store().commit((p) => {
    const i = p.tracks.findIndex((t) => t.id === id);
    if (i < 0) return p;
    const copy = { ...structuredClone(p.tracks[i]), id: uid(), name: `${p.tracks[i].name} (copia)` };
    return {
      ...p,
      tracks: [...p.tracks.slice(0, i + 1), copy, ...p.tracks.slice(i + 1)],
      clips: [...p.clips, ...p.clips.filter((c) => c.trackId === id).map((c) => ({ ...c, id: uid(), trackId: copy.id }))],
      noteClips: [...p.noteClips, ...p.noteClips.filter((c) => c.trackId === id).map((c) => copyNoteClip(c, { trackId: copy.id }))],
    };
  });
}

export function deleteTrack(id: string) {
  store().commit((p) => ({ ...p, tracks: p.tracks.filter((t) => t.id !== id), clips: p.clips.filter((c) => c.trackId !== id), noteClips: p.noteClips.filter((c) => c.trackId !== id) }));
  if (useUi.getState().editor === id) useUi.setState({ editor: null });
  store().select(null, store().project?.tracks[0]?.id ?? null);
}

export function toggleMetronome() {
  const on = !useUi.getState().metronome;
  useUi.setState({ metronome: on });
  engine.setMetronome(on);
}

export const toggleLoop = () => store().commit((p) => ({ ...p, loop: { ...p.loop, on: !p.loop.on } }));

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

const fileBase = (name: string) => name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "mezcla";

export async function exportMix(format: "wav" | "mp3") {
  const p = store().project;
  if (!p || useUi.getState().busy) return;
  useUi.setState({ busy: `Renderizando ${format.toUpperCase()}…` });
  try {
    const { blob, peak, channels, sampleRate } = await renderMix(p, (id) => engine.getBuffer(id));
    const out = format === "wav" ? blob : await encodeMp3(channels, sampleRate, 192);
    download(out, `${fileBase(p.name)}.${format}`);
    if (peak > 1) store().notify(`${format.toUpperCase()} exportado, pero la mezcla satura. Baja el volumen master y vuelve a exportar.`, true);
    else store().notify(`${format.toUpperCase()} exportado.`);
  } catch (e) {
    store().notify(`La exportación falló: ${(e as Error).message}`, true);
  } finally {
    useUi.setState({ busy: null });
  }
}

export const exportWav = () => exportMix("wav");
export const exportMp3 = () => exportMix("mp3");

/** Comparte el MP3 con la hoja del sistema; sin Web Share, descarga. */
export async function shareMix() {
  const p = store().project;
  if (!p || useUi.getState().busy) return;
  useUi.setState({ busy: "Preparando MP3 para compartir…" });
  try {
    const { channels, sampleRate } = await renderMix(p, (id) => engine.getBuffer(id));
    const blob = await encodeMp3(channels, sampleRate, 192);
    const file = new File([blob], `${fileBase(p.name)}.mp3`, { type: "audio/mpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: p.name });
      store().notify("MP3 compartido.");
    } else {
      download(blob, file.name);
      store().notify("Este navegador no comparte archivos: MP3 descargado.");
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") store().notify(`No se pudo compartir: ${(e as Error).message}`, true);
  } finally {
    useUi.setState({ busy: null });
  }
}

/** Arma el respaldo .eazylab de un proyecto (proyecto + audios). */
export async function makeProjectBackup(target?: Project): Promise<BackupFile> {
  const p = target ?? store().project;
  if (!p) throw new Error("No hay proyecto abierto.");
  await store().flush();
  const ids = [...new Set(projectAssetIds(p))];
  const assets = await db.assets.bulkGet(ids);
  const missing = ids.filter((_, i) => !assets[i]);
  if (missing.length) throw new Error(`Faltan ${missing.length} archivo(s) de audio del proyecto.`);
  return makeBackup(p, assets as NonNullable<(typeof assets)[number]>[]);
}

/** Descarga el proyecto actual como archivo .eazylab (proyecto + audios). */
export async function exportBackup(target?: Project) {
  const p = target ?? store().project;
  if (!p || useUi.getState().busy) return;
  useUi.setState({ busy: "Preparando respaldo…" });
  try {
    const backup = await makeProjectBackup(p);
    download(new Blob([JSON.stringify(backup)], { type: "application/json" }), `${fileBase(p.name)}.eazylab`);
    store().notify("Respaldo .eazylab descargado.");
  } catch (e) {
    fail(e);
  } finally {
    useUi.setState({ busy: null });
  }
}

/** Guarda un respaldo ya validado como proyecto nuevo y lo abre en el estudio. */
export async function importParsedBackup(parsed: ReturnType<typeof parseBackup>): Promise<Project> {
  const { project, assets } = parsed;
  await db.transaction("rw", db.projects, db.assets, async () => {
    await db.assets.bulkAdd(assets);
    await db.projects.add(project);
  });
  await store().open(project);
  useUi.setState({ screen: "studio" });
  return project;
}

/** Importa un .eazylab como proyecto nuevo (nunca pisa el actual) y lo abre. */
export async function importBackup(file: File) {
  if (useUi.getState().busy) return;
  useUi.setState({ busy: "Importando respaldo…" });
  try {
    const project = await importParsedBackup(parseBackup(await file.text()));
    store().notify(`Respaldo importado: "${project.name}".`);
  } catch (e) {
    fail(e);
  } finally {
    useUi.setState({ busy: null });
  }
}

export { isCommunityConfigured, listCommunityProjects };
export type { CommunityProject };

/**
 * Publica un proyecto local en la comunidad (Supabase). Solo se llama tras
 * la confirmación explícita del usuario en la UI; sube el respaldo completo.
 */
export async function publishToCommunity(target: Project, artist: string): Promise<boolean> {
  if (useUi.getState().busy) return false;
  useUi.setState({ busy: "Publicando en la comunidad…" });
  try {
    const backup = await makeProjectBackup(target);
    const row = buildPublishRow(target, artist, backup);
    await publishCommunityProject(row);
    localStorage.setItem("eazy-lab:artist", row.artist);
    store().notify(`"${row.title}" publicado en la comunidad. ¡Ya lo puede abrir cualquiera!`);
    return true;
  } catch (e) {
    fail(e);
    return false;
  } finally {
    useUi.setState({ busy: null });
  }
}

/** Descarga un proyecto de la comunidad y lo abre como proyecto nuevo local. */
export async function openCommunityProject(item: CommunityProject): Promise<boolean> {
  if (useUi.getState().busy) return false;
  useUi.setState({ busy: `Abriendo "${item.title}"…` });
  try {
    await stop();
    const parsed = await fetchCommunityPayload(item.id);
    const project = await importParsedBackup(parsed);
    store().notify(`"${project.name}" de ${item.artist} abierto como proyecto nuevo en tu teléfono.`);
    return true;
  } catch (e) {
    fail(e);
    return false;
  } finally {
    useUi.setState({ busy: null });
  }
}

/** Carga un sample propio en un pad de la drum machine (sampler). */
export async function loadPadSample(trackId: string, sound: DrumSound, file: File) {
  const projectId = store().project?.id;
  useUi.setState({ busy: "Cargando sample…" });
  try {
    const asset = await createAsset(file, file.name.replace(/\.[^.]+$/, ""));
    if (store().project?.id !== projectId) return;
    const track = store().project!.tracks.find((t) => t.id === trackId);
    if (!track) return;
    const kit = { ...(track.kit ?? defaultKit()) };
    kit[sound] = { ...kit[sound], sampleAssetId: asset.id, sampleName: asset.name };
    store().commit(patchTrack(trackId, { kit }));
    store().notify(`Sample "${asset.name}" cargado.`);
    void engine.auditionNote(trackId, { sound }, kit[sound].volume);
  } catch (e) {
    fail(e);
  } finally {
    useUi.setState({ busy: null });
  }
}

/** Vuelve un pad al sonido sintetizado. */
export function clearPadSample(trackId: string, sound: DrumSound) {
  const track = store().project?.tracks.find((t) => t.id === trackId);
  if (!track?.kit) return;
  const kit = { ...track.kit };
  const { sampleAssetId: _id, sampleName: _name, ...pad } = kit[sound];
  kit[sound] = pad;
  store().commit(patchTrack(trackId, { kit }));
}

/**
 * Estira el clip seleccionado para que ocupe `bars` compases exactos al BPM
 * actual, sin cambiar el tono (WSOLA). El resultado es un asset nuevo;
 * el clip conserva posición, ganancia y fades.
 */
export async function stretchSelectedToBars(bars: number) {
  const sel = selected();
  if (!sel?.clip || useUi.getState().busy) return;
  const { p, clip } = sel;
  const target = beatsToSec(bars * 4, p.bpm);
  const ratio = target / clip.duration;
  if (ratio < 0.4 || ratio > 2.5) {
    store().notify(`Estirar de ${clip.duration.toFixed(2)} s a ${target.toFixed(2)} s es demasiado (máx. ×2.5).`, true);
    return;
  }
  const buffer = engine.getBuffer(clip.assetId);
  if (!buffer) return store().notify("Falta el audio del clip.", true);
  useUi.setState({ busy: "Estirando audio…" });
  try {
    // Solo el tramo visible del clip.
    const sr = buffer.sampleRate;
    const from = Math.floor(clip.offset * sr);
    const frames = Math.floor(clip.duration * sr);
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, ch) =>
      buffer.getChannelData(ch).slice(from, from + frames),
    );
    const stretched = timeStretch(channels, ratio);
    const asset = await createAssetFromChannels(stretched, sr, `${clip.name} (${bars} ${bars > 1 ? "compases" : "compás"})`);
    if (store().project?.id !== p.id) return;
    store().commit(
      patchClip(clip.id, {
        assetId: asset.id,
        name: asset.name,
        offset: 0,
        duration: asset.duration,
        fadeIn: Math.min(clip.fadeIn ?? 0, asset.duration / 2),
        fadeOut: Math.min(clip.fadeOut ?? 0, asset.duration / 2),
      }),
    );
    store().notify(`Clip estirado a ${bars} ${bars > 1 ? "compases" : "compás"} sin cambiar el tono.`);
  } catch (e) {
    fail(e);
  } finally {
    useUi.setState({ busy: null });
  }
}

export { peaksCache };
