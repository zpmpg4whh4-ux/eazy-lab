import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EAZY LAB · Eazy Money Records",
  description: "Estación de trabajo de audio digital de Eazy Money Records",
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
