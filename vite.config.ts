/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages julkaisee alipolkuun /<repo>/. Julkaisutyönkulku asettaa BASE_PATH-muuttujan.
const base = process.env.BASE_PATH ?? "/";

// Sisältöturvakäytäntö (TS-01). GitHub Pages ei salli omia HTTP-otsakkeita, joten CSP
// lisätään index.html:ään meta-tagina. Vain tuotantokäännökseen: kehityspalvelin
// käyttää inline-skriptejä (React Refresh), jotka CSP estäisi.
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

function cspMeta(): Plugin {
  return {
    name: "csp-meta",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: csp }, injectTo: "head-prepend" },
    ],
  };
}

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  base,
  // Sovelluksen versio vientitiedostoon (SIIR-01).
  define: { __APP_VERSION__: JSON.stringify(version) },
  // pdfmake (~770 kt) ladataan vasta PDF:n luonnissa dynaamisella import()-kutsulla, joten varoitusraja nostetaan sen verran.
  build: { chunkSizeWarningLimit: 800 },
  plugins: [
    react(),
    cspMeta(),
    VitePWA({
      registerType: "prompt", // OFF-02: päivitys vasta käyttäjän luvalla
      injectRegister: false, // rekisteröinti virtual:pwa-register/react -moduulilla, ei inline-skriptiä
      manifest: {
        name: "Kandikertomus",
        short_name: "Kandikertomus",
        description: "Kandikertomusten kirjoittaminen ja PDF-vienti ilman verkkoa",
        lang: "fi",
        display: "standalone",
        theme_color: "#0f857a",
        background_color: "#ffffff",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        cacheId: "kandikertomus",
        globPatterns: ["**/*.{js,css,html,woff2,ttf,svg,png}"],
        // Pohjat hoitaa pohjamoottori (POH-03), skeemoja ei tarvita ajon aikana.
        globIgnores: ["pohjat/**", "schema/**"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
