import { defineConfig } from "vite";

// Client build: React + TypeScript via esbuild (automatic JSX), Tailwind v4
// via PostCSS (postcss.config.mjs), and every picked sound/music/wave MP3
// emitted as a real file under dist-client/assets/ (never inlined as
// base64 — iPhone Safari streams them with range requests).
export default defineConfig({
  root: "client",
  esbuild: { jsx: "automatic" },
  build: {
    outDir: "../dist-client",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4096,
  },
  server: {
    proxy: { "/api": "http://localhost:3000" },
  },
});
