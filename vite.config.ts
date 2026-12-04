import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Dev only: serve the "Tell your trip" server function at /api/journey-from-voice, reading
// ANTHROPIC_API_KEY from .env.local (never committed). In production the Vercel function in api/ does this.
function voiceApiDev(): Plugin {
  return {
    name: "wanderme-voice-api-dev",
    configureServer(server) {
      const env = { ...process.env, ...loadEnv(server.config.mode, process.cwd(), "") };
      server.middlewares.use("/api/journey-from-voice", (req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", async () => {
          const { handleVoiceRequest } = await server.ssrLoadModule("/server/journey-from-voice.ts");
          const request = new Request("http://localhost/api/journey-from-voice", { method: req.method ?? "POST", headers: { "content-type": "application/json" }, ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}) });
          const response: Response = await handleVoiceRequest(request, env);
          res.statusCode = response.status;
          res.setHeader("content-type", "application/json");
          res.end(await response.text());
        });
      });
    },
  };
}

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
    voiceApiDev(),
  ],
  resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router"] },
  build: { chunkSizeWarningLimit: 1500 },
});
