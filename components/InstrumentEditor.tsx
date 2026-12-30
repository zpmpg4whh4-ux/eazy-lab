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
    <section aria-label="Editor de instrumento" className="flex h-[52dvh] max-h-[34rem] shrink-0 flex-col border-t border-violet bg-panel">
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-2 pt-1">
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
        <p className="p-3 text-sm text-mute">Esta pista no tiene clips. Pulsa “+ Clip MIDI”.</p>
      )}
    </section>
  );
}
