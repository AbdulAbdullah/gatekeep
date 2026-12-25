import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { execSync } from "node:child_process";
import { sentryVitePlugin } from "@sentry/vite-plugin";

const release =
  process.env.VITE_SENTRY_RELEASE ||
  (() => {
    try {
      return execSync("git rev-parse --short HEAD").toString().trim();
    } catch {
      return "dev";
    }
  })();

// https://vite.dev/config/
export default defineConfig({
  build: {
    sourcemap: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    sentryVitePlugin({
      org: "flow-forge",
      project: "gatekeep",
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: release },
      telemetry: false,
      sourcemaps: { delete: true },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
