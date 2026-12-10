import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { devApi } from "./dev/api-plugin.ts";
import type { Plugin } from "vite";
import { readdirSync } from "node:fs";

/** lists every built file so the service worker can keep the whole app on the phone (opens offline) */
function precacheList(): Plugin {
  return {
    name: "ourcoin-precache",
    apply: "build",
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => f.startsWith("assets/") && !f.endsWith(".map")).map((f) => `/${f}`);
      // wallet logos too, so wallets look the same offline
      const logos = readdirSync("public/brands").map((f) => `/brands/${f}`);
      const files = [...built, ...logos];
      this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(files) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), precacheList(), devApi(loadEnv(mode, process.cwd(), ""))],
  build: { target: "es2020" },
  // the PostgreSQL tests share one database: run test files one at a time
  test: { fileParallelism: false },
}));
