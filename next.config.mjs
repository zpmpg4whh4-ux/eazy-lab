// Para GitHub Pages el workflow define STATIC_EXPORT=1 y
// NEXT_PUBLIC_BASE_PATH=/eazy-lab (la app vive en una subcarpeta).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const staticExport = process.env.STATIC_EXPORT === "1";

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  basePath,
  ...(staticExport
    ? { output: "export", trailingSlash: true, images: { unoptimized: true } }
    : {}),
};
