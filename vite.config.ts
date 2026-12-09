import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import stampSource from "./tools/stamp-source.mjs";

// Plain client-side SPA build, no server needed. dist/ deploys to any static host
// (Vercel, Netlify, Cloudflare Pages). VITE_HASH_ROUTER=1 builds a relative,
// hash-routed copy for hosts without SPA rewrites.
//
// Agent comment toolbar (src/agent-comments): on in local dev, on Vercel preview
// deploys (VERCEL_ENV=preview) and when VITE_AGENT_TOOLS=1. Those builds also skip
// minifying and ship source maps so component names and files decode. Production
// (VERCEL_ENV=production) never gets the toolbar, the data-src stamps or source maps.
export default defineConfig(({ mode }) => {
  const isProd = process.env["VERCEL_ENV"] === "production";
  const agentTools =
    !isProd &&
    (mode === "development" ||
      process.env["VERCEL_ENV"] === "preview" ||
      process.env["VITE_AGENT_TOOLS"] === "1");

  return {
    base: process.env["VITE_HASH_ROUTER"] === "1" ? "./" : "/",
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(agentTools ? { babel: { plugins: [stampSource] } } : {}),
      tailwindcss(),
      tsconfigPaths(),
    ],
    define: {
      __AGENT_TOOLS__: JSON.stringify(agentTools),
      __BUILD_SHA__: JSON.stringify((process.env["VERCEL_GIT_COMMIT_SHA"] ?? "local").slice(0, 7)),
      __BUILD_BRANCH__: JSON.stringify(process.env["VERCEL_GIT_COMMIT_REF"] ?? "local"),
    },
    resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router"] },
    build: {
      chunkSizeWarningLimit: 1500,
      sourcemap: agentTools,
      minify: !agentTools,
    },
  };
});
