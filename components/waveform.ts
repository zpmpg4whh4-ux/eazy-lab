// Dibujo de la forma de onda («espectro») de los clips en la cuadrícula.
// Barras redondeadas con degradado neón, escala raíz cuadrada para que las
// partes bajitas también se vean, y resolución HiDPI para que no se vea borrosa.

export function drawWaveform(
  canvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  peakAt: (fraction: number) => number,
  color: string,
) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.min(4000, Math.round(cssWidth)));
  const h = Math.max(8, Math.round(cssHeight));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const g = canvas.getContext("2d")!;
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, h);

  const mid = h / 2;
  // Línea central tenue.
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(0, mid - 0.5, w, 1);

  // Degradado vertical: color de la pista en los extremos, blanco al centro.
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, color);
  grad.addColorStop(0.5, "#ffffff");
  grad.addColorStop(1, color);
  g.fillStyle = grad;
  g.shadowColor = color;
  g.shadowBlur = 5;

  const step = w > 72 ? 3 : 1; // barra de 2px + 1px de aire
  const barWidth = step === 3 ? 2 : 1;
  const pad = 3; // respiro arriba/abajo para la etiqueta y el borde
  const maxHalf = Math.max(1, mid - pad);
  for (let x = 0; x < w; x += step) {
    // Pico máximo del tramo que cubre esta barra.
    const from = x / w;
    const to = Math.min(1, (x + step) / w);
    let peak = 0;
    const samples = 4;
    for (let i = 0; i < samples; i++) peak = Math.max(peak, peakAt(from + ((to - from) * i) / samples));
    const amp = Math.sqrt(Math.min(1, Math.max(0, peak)));
    const half = Math.max(1, amp * maxHalf);
    const y = mid - half;
    const height = half * 2;
    g.beginPath();
    if (typeof g.roundRect === "function" && barWidth > 1) g.roundRect(x, y, barWidth, height, barWidth / 2);
    else g.rect(x, y, barWidth, height);
    g.fill();
  }
  g.shadowBlur = 0;
}
