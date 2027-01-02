import Studio from "@/components/Studio";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * La app (Studio) ocupa la primera pantalla; debajo va esta sección
 * introductoria real, renderizada en el HTML inicial, para que quien
 * llegue sin JavaScript —o un buscador o asistente de IA— sepa qué es
 * EAZY LAB. En el DOM va antes que la app (el único H1 de la página)
 * y con `order` se muestra después, sin tapar ni mover el estudio.
 */
export default function Page() {
  return (
    <div className="flex flex-col">
      <section
        id="acerca-de-eazy-lab"
        aria-labelledby="eazy-lab-titulo"
        className="order-2 border-t border-line bg-[linear-gradient(180deg,#140d17,#060406)] px-4 pt-10 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:pb-14"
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
                EAZY LAB es el estudio musical en el navegador de Eazy Money Records. Es gratis, no
                necesitas instalar nada ni crear una cuenta: abres el enlace en tu teléfono o
                computadora y empiezas a producir. Trae plantillas de reguetón, trap y trap latino,
                drum machine, 808, sampler, banco de synths, grabación de voz y exportación en WAV y
                MP3, con tus proyectos guardados en tu dispositivo.
              </p>
            </div>
          </div>

          <nav aria-label="Secciones de EAZY LAB" className="mt-6">
            <ul className="flex flex-wrap gap-2 text-sm font-semibold">
              {[
                ["#crear-beats-de-trap-y-regueton", "Crear beats de trap y reguetón"],
                ["#grabar-tu-voz-en-eazy-lab", "Grabar tu voz en EAZY LAB"],
                ["#eazy-voice-plugin-vocal", "EAZY VOICE, el plugin vocal"],
                ["#comunidad-eazy-lab", "Comunidad de EAZY LAB"],
                ["#inicio-crear", "Empezar un proyecto nuevo"],
                ["#inicio-proyectos", "Tus proyectos recientes"],
              ].map(([href, label]) => (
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
            <article id="crear-beats-de-trap-y-regueton" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Crear beats de trap y reguetón</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Arranca desde una plantilla de reguetón, trap o trap latino, o desde un proyecto en
                blanco. Programa la batería en la drum machine con swing, fuerza por paso y rolls,
                suma un 808 con sidechain desde el kick, toca melodías con el piano roll y el banco
                de 22 synths, o mete tus propios sonidos en el sampler por pad. El limitador «Pegada
                EAZY» deja la mezcla lista para exportar sin saturar.
              </p>
            </article>

            <article id="grabar-tu-voz-en-eazy-lab" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Grabar tu voz en EAZY LAB</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Graba directo desde el micrófono de tu teléfono o computadora, con cuenta de entrada
                4-3-2-1, tomas elegibles y monitoreo opcional con efectos. También puedes importar un
                beat, un loop o una voz ya grabada, recortar y estirar clips a 1, 2 o 4 compases, y
                descargar tu canción en WAV o MP3 de 192 kbps, o un respaldo .eazylab para seguir en
                otro dispositivo.
              </p>
            </article>

            <article id="eazy-voice-plugin-vocal" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">EAZY VOICE, el plugin vocal</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                EAZY VOICE vive dentro de EAZY LAB: una ventana rosa neón con perillas para toda la
                cadena de voz —puerta de ruido, afinación en la tonalidad del proyecto, EQ, de-esser,
                compresor, saturación, delay a tempo y reverb— y presets Melódico, Agresivo, Ad-lib
                y Mi Voz. Con «Analizar mi voz» la app escucha una grabación tuya en tu propio
                navegador, sin subirla, y ajusta la cadena a tu timbre.
              </p>
            </article>

            <article id="comunidad-eazy-lab" className="card scroll-mt-4 p-5">
              <h2 className="text-lg font-black tracking-wide">Comunidad de EAZY LAB</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Publica tu proyecto en la comunidad compartida y abre los de otros artistas de la
                crew para escucharlos, remezclarlos y aprender cómo están armados. Sin cuentas y sin
                costo: la idea de Eazy Money Records es que cualquiera con un teléfono pueda hacer
                música y compartirla. Sube de vuelta a la app y toca «Iniciar nuevo proyecto» para
                empezar tu próximo tema.
              </p>
            </article>
          </div>

          <p className="mt-8 text-xs text-mute">
            EAZY LAB v0.8.1 · Hecho por Eazy Money Records · Funciona en el navegador y se puede
            añadir a la pantalla de inicio como app (PWA).
          </p>
        </div>
      </section>

      <div className="order-1 shrink-0">
        <Studio />
      </div>
    </div>
  );
}
