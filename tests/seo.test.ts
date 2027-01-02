import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// v0.8.2 · SEO/preparación IA (SiteSpeakAI 87/100: enlaces internos reales, texto simple, más aire móvil): un solo H1,
// meta descripción de 70–165 caracteres, canonical, JSON-LD, llms.txt,
// texto introductorio y enlaces internos en el HTML inicial, alt en
// imágenes y padding inferior seguro frente a la barra móvil.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const tsxFiles = ["app", "components"].flatMap((dir) =>
  readdirSync(join(root, dir))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `${dir}/${f}`),
);

describe("SEO de EAZY LAB", () => {
  it("hay exactamente un H1 semántico en toda la app", () => {
    const h1s = tsxFiles.flatMap((f) => read(f).match(/<h1[\s>]/g) ?? []);
    expect(h1s).toHaveLength(1);
    expect(read("app/page.tsx")).toContain("DAW web gratuito");
  });

  it("la meta descripción mide entre 70 y 165 caracteres y hay canonical", () => {
    const layout = read("app/layout.tsx");
    const description = layout.match(/const DESCRIPTION =\s*"([^"]+)"/)?.[1] ?? "";
    expect(description.length).toBeGreaterThanOrEqual(70);
    expect(description.length).toBeLessThanOrEqual(165);
    expect(layout).toContain('alternates: { canonical: SITE_URL }');
    expect(layout).toContain("https://zpmpg4whh4-ux.github.io/eazy-lab/");
  });

  it("incluye JSON-LD WebApplication y Organization", () => {
    const layout = read("app/layout.tsx");
    expect(layout).toContain('"application/ld+json"');
    expect(layout).toContain('"WebApplication"');
    expect(layout).toContain('"Organization"');
    expect(layout).toContain("Eazy Money Records");
  });

  it("el HTML inicial trae propuesta de valor y enlaces internos descriptivos", () => {
    const page = read("app/page.tsx");
    for (const text of ["trap y reguetón", "Grabar tu voz", "EAZY VOICE", "Comunidad"])
      expect(page).toContain(text);
    // enlaces <a href> reales con ruta completa, no solo anclas
    const internalLinks = page.match(/\$\{base\}\/#[\w-]+/g) ?? [];
    expect(internalLinks.length).toBeGreaterThanOrEqual(6);
    expect(page).toContain("https://zpmpg4whh4-ux.github.io/Eazy-Money-Fest/");
    expect(page).toContain("https://zpmpg4whh4-ux.github.io/Eazy-Money-Records-/");
    for (const id of ["crear-beats", "grabar-voz", "eazy-voice", "comunidad"])
      expect(page).toContain(`id="${id}"`);
  });

  it("todas las imágenes llevan alt descriptivo", () => {
    for (const f of tsxFiles) {
      const imgs = read(f).match(/<img[^>]*>/gs) ?? [];
      for (const img of imgs) expect(img, f).toMatch(/alt="[^"]+"/);
    }
  });

  it("llms.txt existe en public/ y describe la app", () => {
    const llms = read("public/llms.txt");
    expect(llms).toContain("# EAZY LAB");
    expect(llms).toContain("https://zpmpg4whh4-ux.github.io/eazy-lab/");
    expect(llms).toContain("EAZY VOICE");
  });

  it("la barra móvil va en el flujo del layout y no tapa contenido (v0.8.3)", () => {
    const home = read("components/Home.tsx");
    // Sin posición fija: la barra reserva su espacio y la captura inicial no queda tapada.
    expect(home).not.toContain("fixed inset-x-3 bottom-3");
    expect(home).toContain("mx-3 mt-2 mb-3 flex shrink-0");
    expect(home).toContain("safe-b");
  });

  it("las tarjetas de plantilla van anchas en móvil, una por fila (v0.8.4)", () => {
    const home = read("components/Home.tsx");
    expect(home).not.toContain("truncate text-sm font-bold text-violet-soft");
    // Una columna en móvil y tres desde sm: nada de tarjetas estrechas que aprieten.
    expect(home).toContain("grid grid-cols-1 gap-3 sm:grid-cols-3");
    expect(home).not.toContain("grid grid-cols-3 gap-2");
    // Nombre legible, descripción visible y metadatos apilados (BPM y tonalidad).
    expect(home).toContain("text-base leading-snug font-bold text-violet-soft");
    expect(home).toContain("{t.description}");
    expect(home).toContain("leading-relaxed font-semibold whitespace-nowrap text-mute");
  });

  it("la versión visible y package.json coinciden en 0.8.4", () => {
    expect(JSON.parse(read("package.json")).version).toBe("0.8.4");
    expect(read("components/Home.tsx")).toContain("v0.8.4");
  });
});
