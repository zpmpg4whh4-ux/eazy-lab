"use client";
import { useState } from "react";
import { addNoteClip, isAudioTrack, useUi } from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import DrumMachine from "./DrumMachine";
import PianoRoll from "./PianoRoll";
import Synthesizer from "./Synthesizer";
import { Button, Icon } from "./ui";

export default function InstrumentEditor() {
  const { editor, editorClip } = useUi();
  const project = useStore((s) => s.project)!;
  const [tab, setTab] = useState<"notes" | "sound">("notes");
  const track = project.tracks.find((t) => t.id === editor);
  if (!track || isAudioTrack(track)) return null;
  const clips = project.noteClips.filter((c) => c.trackId === track.id);
  const clip = clips.find((c) => c.id === editorClip) ?? clips[0];

  return (
    <section aria-label="Editor de instrumento" className="anim-panel flex h-[52dvh] max-h-[34rem] shrink-0 flex-col border-t bg-panel shadow-[0_-14px_36px_rgba(0,0,0,0.5)]" style={{ borderTopColor: track.color }}>
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line bg-[linear-gradient(180deg,#1e1422,#161118)] px-2.5 py-1.5">
        <strong className="truncate text-sm" style={{ color: track.color }}>{track.name}</strong>
        {track.kind === "synth" && (
          <>
            <Button active={tab === "notes"} onClick={() => setTab("notes")}>Piano Roll</Button>
            <Button active={tab === "sound"} onClick={() => setTab("sound")}>Sonido</Button>
            <Button onClick={() => addNoteClip(track.id)}>+ Clip MIDI</Button>
          </>
        )}
        <Button className="ml-auto" aria-label="Cerrar editor" onClick={() => useUi.setState({ editor: null, selectedNote: null })}>
          <Icon name="close" />
        </Button>
      </div>
      {track.kind === "drum" ? (
        <DrumMachine track={track} />
      ) : tab === "sound" ? (
        <Synthesizer track={track} />
      ) : clip ? (
        <PianoRoll track={track} clip={clip} />
      ) : (
        <div className="anim-fade m-auto max-w-sm p-4 text-center"><p className="font-semibold">Sin clips todavía</p><p className="mt-1 text-sm text-mute">Pulsa «+ Clip MIDI» y dibuja tu melodía en el Piano Roll.</p></div>
      )}
    </section>
  );
}
