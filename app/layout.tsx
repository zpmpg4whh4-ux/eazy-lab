import type { Metadata, Viewport } from "next";
import "./globals.css";

const SITE_URL = "https://zpmpg4whh4-ux.github.io/eazy-lab/";
const DESCRIPTION =
  "EAZY LAB es el DAW web gratuito de Eazy Money Records para crear trap y reguetón: graba tu voz, usa EAZY VOICE y comparte proyectos con la comunidad.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "EAZY LAB · DAW web gratuito de trap y reguetón",
  description: DESCRIPTION,
  applicationName: "EAZY LAB",
  authors: [{ name: "Eazy Money Records" }],
  creator: "Eazy Money Records",
  publisher: "Eazy Money Records",
  category: "music",
  keywords: [
    "EAZY LAB",
    "DAW web gratuito",
    "crear trap",
    "crear reguetón",
    "grabar voz en el navegador",
    "EAZY VOICE",
    "Eazy Money Records",
    "estudio musical online",
  ],
  alternates: { canonical: SITE_URL },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "es_MX",
    url: SITE_URL,
    siteName: "EAZY LAB",
    title: "EAZY LAB · DAW web gratuito de trap y reguetón",
    description: DESCRIPTION,
    images: [
      {
        url: `${SITE_URL}icons/icon-512.png`,
        width: 512,
        height: 512,
        alt: "Logo de EAZY LAB: corazón rosa neón de Eazy Money Records",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "EAZY LAB · DAW web gratuito de trap y reguetón",
    description: DESCRIPTION,
    images: [`${SITE_URL}icons/icon-512.png`],
  },
  icons: {
    icon: [
      { url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.ico?v=corazon`, sizes: "any" },
      { url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-192.png?v=corazon`, sizes: "192x192", type: "image/png" },
      { url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-512.png?v=corazon`, sizes: "512x512", type: "image/png" },
    ],
    shortcut: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.ico?v=corazon`,
    apple: [{ url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-180.png?v=corazon`, sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "EAZY LAB", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0A0A0A", width: "device-width", initialScale: 1 };

/** Datos estructurados para buscadores y asistentes de IA (schema.org). */
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}#eazy-lab`,
      name: "EAZY LAB",
      url: SITE_URL,
      description: DESCRIPTION,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web (navegador moderno, teléfono o computadora)",
      browserRequirements: "Requiere JavaScript y un navegador moderno con Web Audio",
      inLanguage: "es",
      softwareVersion: "0.8.4",
      image: `${SITE_URL}icons/icon-512.png`,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "DAW web gratuito orientado a trap y reguetón",
        "Plantillas de reguetón, trap y trap latino",
        "Grabar voz desde el navegador con cuenta de entrada y tomas",
        "EAZY VOICE: plugin vocal con afinación, EQ, de-esser, compresor, delay y reverb",
        "Drum machine, 808 con sidechain, sampler y banco de synths",
        "Comunidad para publicar y abrir proyectos de otros artistas",
        "Exportación WAV y MP3 y respaldo .eazylab",
      ],
      author: { "@id": `${SITE_URL}#eazy-money-records` },
      publisher: { "@id": `${SITE_URL}#eazy-money-records` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}#eazy-money-records`,
      name: "Eazy Money Records",
      url: "https://zpmpg4whh4-ux.github.io/Eazy-Money-Records-/",
      logo: `${SITE_URL}icons/icon-512.png`,
      description:
        "Sello independiente y colectivo creativo underground de trap y reguetón; creador de EAZY LAB.",
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
      </body>
    </html>
  );
}
