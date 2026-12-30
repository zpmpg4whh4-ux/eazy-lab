"use client";
import { useEffect, useState } from "react";
import { listInputs } from "@/lib/audio/recorder";
import { saveRecSettings, useUi } from "@/lib/store/actions";
import { useStore } from "@/lib/store/useProjectStore";
import { Button, Modal } from "./ui";

export default function Settings({ onClose }: { onClose: () => void }) {
  const { deviceId, processing, latencyMs, countInOn, monitor } = useUi();
  const loop = useStore((s) => s.project!.loop);
  const commit = useStore((s) => s.commit);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const refresh = () => listInputs().then(setInputs);
  useEffect(() => void refresh(), []);

  const setLoop = (startBar: number, endBar: number) => {
    if (startBar >= 1 && endBar > startBar) commit((p) => ({ ...p, loop: { ...p.loop, startBeat: (startBar - 1) * 4, endBeat: (endBar - 1) * 4 } }));
  };

  return (
    <Modal title="Configuración" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <label className="block">
          Micrófono
          <select className="field mt-1 w-full" value={deviceId} onChange={(e) => saveRecSettings({ deviceId: e.target.value })}>
            <option value="">Predeterminado del sistema</option>
            {inputs.map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>{d.label || `Micrófono ${i + 1}`}</option>
            ))}
          </select>
        </label>
        <Button
          onClick={async () => {
            try {
              (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
              await refresh();
            } catch {
              useStore.getState().notify("No se concedió acceso al micrófono.", true);
            }
          }}
        >
          Permitir micrófono y ver dispositivos
        </Button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={processing} onChange={(e) => saveRecSettings({ processing: e.target.checked })} />
          Reducción de ruido y eco (útil sin audífonos; altera el timbre)
        </label>
        <label className="block">
          Compensación de latencia: {latencyMs} ms
          <input type="range" className="w-full" min={0} max={400} step={5} value={latencyMs} onChange={(e) => saveRecSettings({ latencyMs: Number(e.target.value) })} />
          <span className="text-xs text-mute">Súbela si tus tomas suenan atrasadas respecto al beat. Se guarda en este dispositivo.</span>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={countInOn} onChange={(e) => saveRecSettings({ countInOn: e.target.checked })} />
          Cuenta de entrada de 1 compás (4, 3, 2, 1) antes de grabar
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={monitor} onChange={(e) => saveRecSettings({ monitor: e.target.checked })} />
          <span>
            Escucharme con efectos al grabar
            <span className="block text-xs text-amber-300">Solo con audífonos con cable: sin ellos hay acople y se oye con retraso.</span>
          </span>
        </label>
        <div className="flex items-center gap-2">
          Loop del compás
          <input aria-label="Inicio del loop" className="field w-16" type="number" min={1} defaultValue={loop.startBeat / 4 + 1} onBlur={(e) => setLoop(Number(e.target.value), loop.endBeat / 4 + 1)} />
          al
          <input aria-label="Fin del loop" className="field w-16" type="number" min={2} defaultValue={loop.endBeat / 4 + 1} onBlur={(e) => setLoop(loop.startBeat / 4 + 1, Number(e.target.value))} />
        </div>
      </div>
    </Modal>
  );
}
