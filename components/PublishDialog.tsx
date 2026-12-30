"use client";
import { useState } from "react";
import { isCommunityConfigured, publishToCommunity, useUi } from "@/lib/store/actions";
import { Project } from "@/lib/types";
import { Button, Icon, Modal } from "./ui";

/** Confirmación explícita antes de subir un proyecto a la comunidad pública. */
export default function PublishDialog({ project, onClose, onPublished }: { project: Project; onClose: () => void; onPublished?: () => void }) {
  const [artist, setArtist] = useState(() => localStorage.getItem("eazy-lab:artist") ?? "");
  const busy = useUi((s) => s.busy);
  const configured = isCommunityConfigured();
  return (
    <Modal title={`Publicar «${project.name}»`} onClose={onClose}>
      {configured ? (
        <>
          <p className="mb-3 text-sm text-mute">
            Tu proyecto se subirá a la comunidad de EAZY LAB y <strong className="text-white">cualquiera con el link podrá abrirlo y descargarlo</strong> como
            proyecto nuevo. No subas nada que no quieras compartir.
          </p>
          <label className="mb-3 block text-sm">
            <span className="mb-1 block font-semibold">Nombre de artista</span>
            <input
              aria-label="Nombre de artista"
              className="field w-full"
              maxLength={40}
              placeholder="Ej. eazy"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button
              className="flex-1 !bg-violet font-bold text-white"
              disabled={!!busy || !artist.trim()}
              onClick={async () => {
                if (await publishToCommunity(project, artist)) {
                  onPublished?.();
                  onClose();
                }
              }}
            >
              <Icon name="cloud" /> Publicar ahora
            </Button>
            <Button onClick={onClose}>Cancelar</Button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-sm text-mute">
            La comunidad todavía no está conectada: falta crear el proyecto gratis de Supabase y pegar sus dos claves en la app. Mientras tanto, comparte tu
            proyecto con el botón <strong className="text-white">Respaldo</strong> (.eazylab).
          </p>
          <Button className="w-full" onClick={onClose}>Entendido</Button>
        </>
      )}
    </Modal>
  );
}
