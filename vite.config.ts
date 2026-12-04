import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Plain client-side SPA build, no server needed. dist/ deploys to any static host
// (Vercel, Netlify, Cloudflare Pages). VITE_HASH_ROUTER=1 builds a relative,
// hash-routed copy for hosts without SPA rewrites.
export default defineConfig({
  base: process.env["VITE_HASH_ROUTER"] === "1" ? "./" : "/",
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router"] },
  build: { chunkSizeWarningLimit: 1500 },
});
