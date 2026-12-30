// Grabación real con getUserMedia + MediaRecorder.
import { engine } from "./engine";

export interface Take {
  blob: Blob;
  preRoll: number; // segundos grabados antes de que empezara a sonar el proyecto
}

export async function listInputs() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && d.deviceId);
}

export class Recording {
  private chunks: Blob[] = [];
  private monitor: GainNode | null = null;
  private constructor(
    private stream: MediaStream,
    private rec: MediaRecorder,
    private source: MediaStreamAudioSourceNode,
    private analyser: AnalyserNode,
    private startedAt: number,
  ) {
    rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
  }

  static async start(deviceId: string, processing: boolean, monitorTo?: AudioNode | null): Promise<Recording> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("Este navegador no permite grabar. Usa HTTPS o localhost y un navegador actualizado.");
    }
    const ctx = await engine.init();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: processing,
          noiseSuppression: processing,
          autoGainControl: processing,
        },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === "NotAllowedError") throw new Error("Permiso de micrófono denegado. Actívalo en los ajustes del navegador.");
      if (name === "NotFoundError" || name === "OverconstrainedError") throw new Error("No se encontró el micrófono seleccionado.");
      throw new Error(`No se pudo abrir el micrófono (${name}).`);
    }
    try {
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), audioBitsPerSecond: 192000 });
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      let monitor: GainNode | null = null;
      if (monitorTo) {
        // Monitoreo con los FX de la pista. Solo seguro con audífonos con
        // cable; sin ellos hay acople. Apagado por defecto en la UI.
        monitor = ctx.createGain();
        monitor.gain.value = 0.9;
        source.connect(monitor);
        monitor.connect(monitorTo);
      }
      const started = new Promise<number>((res) => (rec.onstart = () => res(ctx.currentTime)));
      const recording = new Recording(stream, rec, source, analyser, 0);
      recording.monitor = monitor;
      rec.start(250);
      recording.startedAt = await started;
      return recording;
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }

  level() {
    const data = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    return peak;
  }

  stop(playStartedAt: number): Promise<Take> {
    return new Promise((resolve) => {
      this.rec.onstop = () => {
        this.monitor?.disconnect();
        this.source.disconnect();
        this.stream.getTracks().forEach((t) => t.stop());
        resolve({
          blob: new Blob(this.chunks, { type: this.rec.mimeType }),
          preRoll: Math.max(0, playStartedAt - this.startedAt),
        });
      };
      this.rec.stop();
    });
  }
}
