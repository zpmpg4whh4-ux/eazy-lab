# EAZY LAB

<img src="https://zpmpg4whh4-ux.github.io/eazy-lab/icons/icon-192.png" alt="Logo de EAZY LAB" width="160">

Estación de trabajo de audio digital (PWA) de **Eazy Money Records**. Versión 0.8.4 (tarjetas de plantilla anchas en móvil, una por fila con metadatos apilados; sobre la 0.8.3 barra inferior móvil en el flujo del layout, sin tapar contenido, y tarjetas de plantilla que no truncan «Trap latino» en pantallas angostas; sobre la 0.8.2 enlaces internos reales, texto simple y más aire bajo la barra móvil; sobre la 0.8.1 SEO/preparación IA: H1 único, meta descripción, canonical, JSON-LD WebApplication/Organization, `llms.txt`, texto introductorio en el HTML inicial y padding inferior seguro en móvil; sobre la 0.8): **EAZY VOICE ♥**, el plugin vocal de Eazy Money Records insertable dentro de EAZY LAB (ventana propia rosa neón con perillas táctiles, presets Melódico/Agresivo/Ad-lib/Mi Voz, bypass y cadena completa puerta → pasa-altos → afinación con escala → EQ → de-esser → compresor → saturación → delay a tempo → reverb → mezcla/salida, guardada por pista y proyecto; la misma cadena en reproducción, monitoreo y exportación). Y todo lo de la 0.7: todo lo de la 0.6 (DAW, plantillas trap/reguetón, autotune, sampler, respaldo, MP3, inicio tipo BandLab y comunidad Supabase) más el paquete «que suene terminado»: limitador master «Pegada EAZY» con techo de -1 dBFS, luz de clip y normalización al exportar; 808 con drive/glide/mono y sidechain de un toque; delay por división musical que sigue el BPM; Drum Machine 2.0 (swing, velocity por paso, rolls ×2/×3/×4 y patrones de 1/2/4 compases); grabación con cuenta de entrada, latencia guardada por dispositivo, tomas elegibles y monitoreo opcional con efectos; Voz EAZY en tres sabores (Melódico, Agresivo, Ad-lib) con puerta de ruido y de-esser, más **«Mi Voz EAZY»** (v0.7.2): cadena vocal personal que se ajusta a tu voz con **«Analizar mi voz»** — eliges una grabación de referencia y la app mide en el navegador (sin subir nada) nivel, graves, brillo y dinámica para fijar corte de graves, EQ, compresión, puerta y de-esser; el ajuste se guarda en el dispositivo y persiste entre proyectos, con botón para restablecer; botón único Exportar con Compartir; validación completa de respaldos/comunidad con pantalla de recuperación; MP3 sin conexión; y controles pensados para el pulgar (≥44 px, fader del mixer de 120 px).

**En vivo (gratis, GitHub Pages):** https://zpmpg4whh4-ux.github.io/eazy-lab/

Cada push a `main` republica la página automáticamente (`.github/workflows/deploy.yml`): compila la exportación estática con base `/eazy-lab` y genera los iconos PNG desde el diseño SVG (`scripts/generate-icons.py`).

## Instalación y ejecución

Requiere Node.js 20 o superior y pnpm.

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

Producción (necesaria para el modo sin conexión):

```bash
pnpm build && pnpm start
```

### Usarlo en el celular

El micrófono y la instalación como app **exigen HTTPS** (o `localhost`). Abrir `http://IP-de-tu-compu:3000` desde el teléfono no permitirá grabar. La versión publicada en GitHub Pages ya tiene HTTPS. En local, `pnpm dev --experimental-https` sirve para probar en tu red.

Instalar: Chrome/Edge → «Instalar app»; iPhone (Safari) → Compartir → «Añadir a pantalla de inicio».

## EAZY VOICE ♥ (0.8)

Plugin vocal insertable en cualquier pista de audio: botón **♥ VOICE** en la cabecera de la pista o **♥ EAZY VOICE** en su canal del mixer. Se abre su ventana propia (rosa neón sobre negro) con perillas grandes: puerta de ruido, pasa-altos, afinación (cantidad + escala Proyecto/Mayor/Menor/Cromática sobre la tonalidad del proyecto), EQ graves/presencia/brillo, de-esser, compresor (umbral/ratio/ganancia), saturación, delay a tempo (1/4, 1/8·, 1/8, 1/16 + mezcla/eco), reverb (mezcla/tamaño), mezcla dry/wet y salida. Presets **Melódico**, **Agresivo**, **Ad-lib** y **Mi Voz** (usa el ajuste guardado de «Analizar mi voz» si existe). Todo se guarda por pista dentro del proyecto (respaldo y comunidad incluidos) y suena igual en reproducción, monitoreo y exportación WAV/MP3.

Encendido, EAZY VOICE reemplaza la cadena FX de la pista; en **bypass** vuelven los FX sueltos, que quedan guardados. Al insertarlo por primera vez en una pista con FX vocales, las perillas nacen de esos FX para no cambiar el sonido de golpe; las plantillas ya traen la pista Voz con EAZY VOICE en Melódico. La afinación sigue siendo casera (sin calidad Antares/Melodyne).

## Qué hace

- Proyectos: crear, abrir, renombrar, duplicar, eliminar; guardado automático en IndexedDB.
- BPM, tonalidad (dato informativo), metrónomo, loop por compases.
- Pistas: crear, renombrar, duplicar, eliminar, color, mute, solo, bloqueo, volumen, paneo.
- Clips: importar (WAV, MP3, OGG, FLAC según navegador), arrastrar entre pistas, recortar, cortar, duplicar, eliminar, ganancia, deshacer/rehacer, zoom y cuadrícula.
- Grabación con micrófono, selección de dispositivo, escuchar/repetir toma, compensación de latencia.
- Mixer con medidores, master y efectos por pista: filtro, distorsión, EQ de 3 bandas, compresor, delay, reverb.
- Exportación WAV (44.1 kHz, 16 bits, estéreo) y MP3 (192 kbps) con `OfflineAudioContext`; avisa si la mezcla satura.

## Beats y melodías (0.2)

- **Drum machine** (`+ Batería`): 16 pasos, 7 sonidos sintetizados (kick, snare, clap, hi-hat, open hat, tom, rim), volumen y mute por sonido, varios patrones y biblioteca compartida entre proyectos. `+ Al timeline` coloca el patrón; estirar el clip lo repite. Editar un patrón cambia todos sus clips.
- **Piano Roll** (`+ Synth`, o `Keys` en la pista): tocar para crear, arrastrar para mover, borde derecho para alargar, velocity, semitonos, cuantización, resaltado de la tonalidad del proyecto. Doble clic en el carril de un instrumento crea un clip.
- **Sintetizador** (pestaña `Sonido`): 2 osciladores, 4 formas de onda, desafinación, octava, ADSR, filtro paso bajo y volumen.
- Batería y synth pasan por el mixer, los efectos y la exportación WAV. Los proyectos de la 0.1 se actualizan solos al abrirlos; una vez actualizados no conviene volver a la 0.1.

## Trap y reguetón (0.3)

Pensado para producir trap y reguetón sin salir de EAZY LAB. Todo es sintetizado: sin samples ni melodías de terceros; los patrones son los genéricos del género con arreglos originales.

- **Plantillas de proyecto** (botón de proyectos → «Plantillas trap / reguetón»): `+ Reguetón` (dembow clásico, 95 BPM, F menor), `+ Trap` (half-time, 140 BPM, C# menor) y `+ Trap latino` (híbrido dembow + hats de trap, 98 BPM, D menor). Cada una crea un loop de 4 compases listo para sonar con cuatro pistas: **Batería** con el patrón en el timeline, **808 / Bajo** (senoidal grave con decay largo y filtro bajo, notas sobre la raíz siguiendo al kick), **Melodía** menor sencilla con delay y reverb, y **Voz** vacía para grabar encima. Todo editable: cambia el patrón, las notas o el BPM como en cualquier proyecto.
- **Presets de batería** (en la drum machine, selector «Preset trap/reguetón», también visible si aún no hay patrón): *Dembow clásico* 95 BPM (kick en 1, 5, 9, 13; snare sincopado en 4, 7, 12, 15; hats en corcheas), *Dembow perreo* 92 BPM (clap en vez de snare, hats en semicorcheas, rim y open hat de adorno), *Trap* 140 BPM (snare/clap solo en el paso 9, kick en 1, 8, 11, redoble de hats al final del compás) y *Trap latino* 98 BPM. Al elegir uno se añade como patrón nuevo y el BPM del proyecto se ajusta al del preset; después puedes editarlo paso a paso o colocarlo con `+ Al timeline`.

## Inicio y comunidad (0.6)

La app abre en una **pantalla de inicio** tipo BandLab, con identidad EAZY: «Iniciar nuevo proyecto», plantillas Reguetón/Trap/Trap latino, tarjetas de **Importar archivo** y **Grabar voz**, **Proyectos recientes** con portada generada (corazón neón, fecha, BPM y tonalidad), **Comunidad** y **Herramientas** (Voz EAZY, banco de synths, sampler y respaldo, que abren el estudio en el lugar correcto). Barra inferior Inicio · Crear · Estudio · Proyectos en móvil y navegación equivalente en escritorio; el logo del estudio vuelve a Inicio sin perder el proyecto actual.

**Comunidad (proyectos de todos, en la nube):** con Supabase conectado, cualquiera puede tocar **Publicar** en un proyecto local (con confirmación y nombre de artista) y el proyecto aparece en «Comunidad» para que cualquier persona lo **abra** como proyecto nuevo en su dispositivo, sin pisar nada. Se sube el respaldo `.eazylab` completo (proyecto + audios), con límite de 8 MB por proyecto y validación al publicar y al descargar. Sin conectar, la sección muestra «Comunidad por conectar» y no finge datos.

### Conectar la comunidad (Supabase gratis, una sola vez)

1. Crea una cuenta y un proyecto gratis en [supabase.com](https://supabase.com) (plan Free).
2. En el panel del proyecto ve a **SQL Editor**, pega todo el archivo [`supabase/setup.sql`](supabase/setup.sql) y ejecútalo. Crea la tabla `community_projects` con seguridad por filas (RLS): lectura pública, publicación pública con límites (título ≤ 80, artista ≤ 40, BPM 40–300, payload `.eazylab` ≤ 8 MB) y **sin** edición ni borrado desde la app.
3. Ve a **Project Settings → API** y copia la **Project URL** y la clave pública **anon** (publishable). Nunca uses la clave `service_role` en la app.
4. Pega esos dos valores en `lib/community/config.ts` (`SUPABASE_URL` y `SUPABASE_ANON_KEY`) y vuelve a publicar (push a `main`).

El SQL completo es el de `supabase/setup.sql`; en resumen:

```sql
create table public.community_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  artist text not null check (char_length(btrim(artist)) between 1 and 40),
  bpm integer not null default 120 check (bpm between 40 and 300),
  musical_key text not null default '' check (char_length(musical_key) <= 20),
  payload jsonb not null,          -- respaldo .eazylab completo
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 8388608),
  created_at timestamptz not null default now()
);
alter table public.community_projects enable row level security;
-- Políticas: select público e insert público con límites; sin update/delete.
```

**Riesgos honestos:** no hay cuentas, así que cualquiera con el link puede publicar: puede entrar spam o contenido que no quieras. Tú lo administras desde el panel de Supabase (**Table Editor → community_projects**, ahí sí puedes borrar filas). El plan gratis de Supabase tiene límites de base de datos (500 MB) y de ancho de banda, y pausa proyectos sin actividad tras un tiempo; con proyectos de hasta 8 MB la comunidad es para la crew, no para miles de personas. Publicar es compartir de verdad: quien abre tu proyecto puede descargarlo y quedárselo.

## Rediseño pro (0.5)

Interfaz de DAW profesional con la identidad neón rosa sobre negro, sin cambios de formato: los proyectos anteriores se abren igual.

- **Transporte**: play/stop/grabar grandes y centrados, pantalla LED con compás.tiempo.semicorchea, reloj, BPM y tonalidad; loop y metrónomo con estado evidente.
- **Mixer como consola**: canales verticales con fader y escala en dB, medidor con retención de pico, paneo en perilla, mute ámbar / solo verde y master distinguido.
- **Perillas (knobs)** en efectos y sintetizador: arrastre vertical (Shift = precisión), flechas del teclado, doble clic para restablecer y valor siempre visible.
- **Cabeceras de pista** con icono por tipo (batería, 808/bajo, melodía, voz, audio), franja de color y medidor mini.
- **Regla de compases** con números, zona de loop pintada y **minimapa** del proyecto (clips, ventana visible y cabezal; tocar para moverte).
- **Móvil**: barra inferior tipo app nativa (Proyectos, Mixer, Pista, Ajustes) con área segura del iPhone, animaciones suaves y estados vacíos con guía.
- Arreglos incluidos: el «Tiempo» del Delay ya se muestra redondeado (0.47) y al cambiar de proyecto se liberan los buffers de audio del anterior.

## Voz, sampler y respaldo (0.4)

- **Autotune** (FX de cada pista): corrección de tono hacia la **tonalidad del proyecto** (selector de arriba), con velocidad (retune), cantidad de corrección y mezcla. Funciona en reproducción y en exportación WAV/MP3 vía AudioWorklet. Botón **«💖 Voz EAZY»** en el editor FX: cadena vocal completa de un toque (autotune + filtro paso alto + EQ + compresor + delay a corchea con puntillo según el BPM + reverb). Las plantillas ya traen la pista Voz con este preset. *Limitaciones honestas:* es un autotune casero (autocorrelación + desplazamiento granular): en voces limpias y monofónicas pega la nota a la escala con el efecto robótico del género, pero no tiene la transparencia ni la precisión de un autotune comercial; con ruido, armonías o notas muy graves puede fallar la detección, y en navegadores sin AudioWorklet la señal pasa sin corregir.
- **Respaldo de proyectos**: en el gestor de proyectos, **«⬇ Respaldo .eazylab»** descarga el proyecto con todos sus audios en un solo archivo, y **«⬆ Importar respaldo»** lo restaura como proyecto nuevo (nunca pisa el actual), validando el archivo. Cada proyecto de la lista también tiene su botón «Respaldo». Úsalo para guardar copias fuera del navegador o pasar el proyecto a otro dispositivo.
- **Sampler**: en la drum machine, cada pad tiene botón **«Sample»** para cargar un audio propio (kick, 808, percusión…) que sustituye al sonido sintetizado en reproducción y exportación; **↺** vuelve al sintetizado. El sample se guarda en IndexedDB y viaja en el respaldo .eazylab.
- **Banco de presets del synth** (editor del sintetizador, selector «Preset»): 22 sonidos propios estilo rompler/wavetable por categorías — campanas (Campana Trap, Cristal, Caja Musical), pads (Oscuro, Neón, Coro de Aire, Cuerdas), plucks y keys (Pluck Neón/Madera, Keys Suave, Piano Eléctrico, Arpa), leads (Sierra, Cuadrado, Flauta, Brass, Órgano), bajos (808, Reese, Pluck) y ambiente (Drone, Guitarra Nylon). El synth suma **unison** (hasta 5 voces), **vibrato** y **sub-oscilador**. Son sonidos sintetizados en casa: los plugins comerciales tipo rompler/wavetable no pueden correr en una PWA del navegador ni sus sonidos se pueden copiar, así que este banco es la alternativa propia.
- **Fades y estirado**: al seleccionar un clip de audio aparecen **Fade in / Fade out** (segundos) y **«Estirar a 1/2/4 compases»**, que ajusta el clip a esa duración al BPM actual sin cambiar el tono (WSOLA) como asset nuevo. Estirar más de ×2.5 se rechaza para no destrozar el audio; el resultado es de calidad práctica, no de estudio.
- **Exportación MP3** (botón MP3, 192 kbps) además de WAV, con el encoder lamejs local (LGPL-3.0): funciona sin conexión una vez cargada la app y no depende de ningún CDN.

## Atajos

`Espacio` play/pausa · `Enter` detener · `R` grabar · `S` cortar · `L` loop · `M` metrónomo · `Supr` eliminar clip · `Ctrl/⌘+D` duplicar · `Ctrl/⌘+Z` / `+Shift` deshacer/rehacer

En pantallas táctiles: un toque selecciona el clip; con él seleccionado se arrastra o se recorta.

## No implementado todavía

Ninguno de estos puntos tiene botones en la interfaz:

- Controladores externos (Web MIDI), importar/exportar archivos `.mid`, swing, compases distintos de 4/4, patrones de más de 16 pasos, velocity por paso de batería.
- Automatizaciones, biblioteca de samples, favoritos y loops de audio (fase 5). Los presets de batería trap/reguetón ya están en la 0.3.
- Cuentas de usuario y colaboración en tiempo real (la comunidad 0.6 comparte proyectos sin cuentas). Plugins VST/AU (no pueden correr en el navegador).
- Reordenar pistas. Cambiar el BPM mueve el inicio de los clips pero no estira el audio solo: usa «Estirar a… compases» en el clip.

## Limitaciones técnicas

- **Los proyectos locales viven solo en ese navegador y dispositivo** (los publicados en la comunidad viven en Supabase). Borrar los datos del sitio elimina los locales. Se pide almacenamiento persistente, pero el navegador puede negarlo (iOS puede borrar datos de sitios no instalados tras un periodo sin uso).
- Una toma se guarda al detener: si el navegador se cierra o el sistema mata la pestaña mientras grabas, se pierde.
- La latencia de grabación varía según el equipo y es mayor con Bluetooth; ajústala en Configuración. Usa audífonos por cable.
- Los audios se decodifican completos en memoria (~21 MB por minuto estéreo a 44.1 kHz; más a 48 kHz). En móviles, proyectos con muchos audios largos pueden cerrarse.
- En iPhone, el modo silencio puede silenciar el audio web.
- Editar clips durante la reproducción reprograma el audio y puede oírse un salto breve; las colas de delay/reverb no se reinician.
- El compresor del navegador añade unos milisegundos de retardo en su pista y aplica ganancia de compensación automática.
- No abras el mismo proyecto en dos pestañas: la última escritura gana.

- Los cambios en un patrón o en notas se oyen con hasta un cuarto de segundo de margen. Con la pestaña en segundo plano puede haber cortes en los instrumentos.
- El synth no tiene límite de voces: muchos acordes largos pueden saturar un móvil.
- La biblioteca de patrones vive en el navegador, como los proyectos, y todavía no permite borrar entradas (guardar de nuevo el mismo patrón la actualiza).

## Arquitectura

```
lib/audio/    engine (transporte), mixer (grafo compartido), scheduler y edit (lógica pura),
              recorder, exporter, wav, assets
lib/effects/  cadena de efectos
lib/instruments/ batería sintetizada y sintetizador
lib/presets.ts   presets y plantillas de trap/reguetón
lib/midi/     teoría para el Piano Roll
lib/db/       Dexie (projects, assets)
lib/store/    Zustand: proyecto/historial y acciones
lib/community/ comunidad Supabase por REST (config.ts = claves)
supabase/     setup.sql para crear la tabla de la comunidad
components/   interfaz
```

Decisiones que se apartan de la especificación:

- **Tone.js no se usa.** El transporte y los efectos usan Web Audio directamente, así reproducción y exportación comparten exactamente el mismo grafo. Se puede evaluar en la fase 4 para instrumentos.
- **WaveSurfer.js no se usa.** Cada clip se dibuja en canvas con picos precalculados, más ligero que una instancia por clip.
- **AudioWorklet no hizo falta**: todo el procesado actual usa nodos nativos.
- La comunidad usa Supabase por REST con `fetch` (sin SDK): el respaldo `.eazylab` viaja como `jsonb` y la seguridad la ponen las políticas RLS de `supabase/setup.sql`. Sin claves en `lib/community/config.ts` la app funciona igual, solo sin nube.

## Pruebas

```bash
pnpm typecheck
pnpm test                 # lógica de edición, planificador y WAV
# Extremo a extremo (Python + Playwright + ffmpeg), con `pnpm start` activo:
python3 e2e/smoke.py
python3 e2e/extra.py
python3 e2e/instruments.py
python3 e2e/genres.py     # plantillas y presets trap/reguetón
# e2e/upgrade.py: compatibilidad con proyectos 0.1 (ver instrucciones en el archivo)
```

Probado solo en Chromium (Linux) con micrófono simulado. Falta probar en Safari/iPhone, Android, Firefox, Windows y macOS reales, y medir a oído la sincronía de grabación.
