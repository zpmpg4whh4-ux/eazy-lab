import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "EAZY LAB",
    short_name: "EAZY LAB",
    description: "Estudio musical de Eazy Money Records",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#0A0A0A",
    theme_color: "#0A0A0A",
    icons: [
      { src: `${base}/icons/icon-192.png?v=corazon`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icons/icon-512.png?v=corazon`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icons/icon-maskable-512.png?v=corazon`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
