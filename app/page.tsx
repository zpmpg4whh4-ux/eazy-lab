import Studio from "@/components/Studio";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * La app (Studio) ocupa la primera pantalla; debajo va esta sección
 * introductoria real, renderizada en el HTML inicial, para que quien
 * llegue sin JavaScript —o un buscador o asistente de IA— sepa qué es
 * EAZY LAB. En el DOM va antes que la app (el único H1 de la página)
 * y con `order` se muestra después, sin tapar ni mover el estudio.
 * Texto en frases cortas y simples, y enlaces <a href> reales con ruta
 * completa para que los buscadores los cuenten como enlaces internos.
 */
export default function Page() {
  const links: [string, string][] = [
    [`${base}/#crear-beats`, "Crear beats de trap y reguetón"],
    [`${base}/#grabar-voz`, "Grabar tu voz en EAZY LAB"],
    [`${base}/#eazy-voice`, "EAZY VOICE, el plugin de voz"],
    [`${base}/#comunidad`, "Comunidad de EAZY LAB"],
    [`${base}/#inicio-crear`, "Empezar un proyecto nuevo"],
    [`${base}/#inicio-proyectos`, "Tus proyectos recientes"],
    ["https://zpmpg4whh4-ux.github.io/Eazy-Money-Fest/", "Eazy Money Fest Vol. 3 (proyecto hermano)"],
    ["https://zpmpg4whh4-ux.github.io/Eazy-Money-Records-/", "Eazy Money Records, el sello (proyecto hermano)"],
  ];

  return (
    <div className="flex flex-col">
      <section
        id="acerca-de-eazy-lab"
        aria-labelledby="eazy-lab-titulo"
        className="order-2 border-t border-line bg-[linear-gradient(180deg,#140d17,#060406)] px-4 pt-10 pb-[calc(10rem+env(safe-area-inset-bottom))] sm:pb-14"
      >
        <div className="mx-auto w-full max-w-5xl">
          <div className="flex items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${base}/icons/icon-192.png`}
              alt="Logo de EAZY LAB: corazón rosa neón de Eazy Money Records"
              width={72}
              height={72}
              className="h-[72px] w-[72px] shrink-0 rounded-2xl shadow-[0_0_24px_rgba(255,46,230,0.45)] ring-1 ring-violet/50"
            />
            <div>
              <h1 id="eazy-lab-titulo" className="text-2xl font-black tracking-tight sm:text-4xl">
                EAZY LAB: DAW web gratuito para crear{" "}
                <span className="text-neon drop-shadow-[0_0_10px_rgba(255,46,230,0.65)]">trap y reguetón</span>
              </h1>
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mute sm:text-base">
                EAZY LAB es un estudio de música en tu navegador. Lo hizo Eazy Money Records. Es
                gratis. No instalas nada. No creas cuenta. Abres el enlace y empiezas a crear.
                Funciona en tu teléfono y en tu computadora. Tus proyectos se guardan en tu
                dispositivo.
              </p>
            </div>
          </div>

          <nav aria-label="Secciones de EAZY LAB" className="mt-6">
            <ul className="flex flex-wrap gap-2 text-sm font-semibold">
              {links.map(([href, label]) => (
                <li key={href}>
                  <a
                    href={href}
                    className="inline-flex min-h-11 items-center rounded-full border border-violet/50 bg-violet/10 px-4 py-2 text-violet-soft transition hover:border-neon hover:text-neon"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <article id="crear-beats" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Crear beats de trap y reguetón</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Empieza con una plantilla lista. Hay reguetón, trap y trap latino. También puedes
                empezar de cero. Haz tu batería paso a paso. Dale swing para que suene con ritmo.
                Suma el bajo 808. Toca melodías con 22 sonidos. Mete tus propios sonidos si
                quieres. Al final, exporta tu canción. Suena fuerte y no satura.
              </p>
            </article>

            <article id="grabar-voz" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Grabar tu voz en EAZY LAB</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Graba con el micrófono de tu teléfono. La app cuenta 4, 3, 2, 1. Así entras a
                tiempo. Graba varias tomas. Elige la mejor. También puedes subir un beat o una voz
                ya grabada. Recorta y mueve tus clips. Descarga tu canción en WAV o MP3.
              </p>
            </article>

            <article id="eazy-voice" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">EAZY VOICE, el plugin de voz</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                EAZY VOICE vive dentro de EAZY LAB. Es una ventana rosa neón. Tiene perillas para
                tu voz. Afina tu voz. Limpia el ruido. Da brillo y espacio. Elige un estilo:
                Melódico, Agresivo, Ad-lib o Mi Voz. Con «Analizar mi voz», la app escucha una
                grabación tuya. No la sube a ningún lado. Ajusta el sonido a tu timbre.
              </p>
            </article>

            <article id="comunidad" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Comunidad de EAZY LAB</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Publica tu proyecto en la comunidad. Abre los proyectos de la crew. Escucha cómo
                están hechos. Aprende y remezcla. No necesitas cuenta. No cuesta nada. La idea es
                simple: quien tenga un teléfono puede hacer música. Sube a la app y toca «Iniciar
                nuevo proyecto».
              </p>
            </article>
          </div>

          <p className="mt-8 text-xs text-mute">
            EAZY LAB v0.8.2 · Hecho por Eazy Money Records. Funciona en el navegador. Puedes
            añadirlo a tu pantalla de inicio como app.
          </p>
        </div>
      </section>

      <div className="order-1 shrink-0">
        <Studio />
      </div>
    </div>
  );
}
