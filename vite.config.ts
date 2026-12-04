import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { devApi } from "./dev/api-plugin.ts";

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), devApi(loadEnv(mode, process.cwd(), ""))],
  build: { target: "es2020" },
  // the PostgreSQL tests share one database: run test files one at a time
  test: { fileParallelism: false },
}));
