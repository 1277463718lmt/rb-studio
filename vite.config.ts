import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import vue from "@vitejs/plugin-vue"
import { formatVersion } from "./desktop/src/core/project/document.js"
import { studioChangelog } from "./scripts/releases.js"

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const desktopDir = path.join(rootDir, "desktop")

export default defineConfig({
  root: desktopDir,
  base: "./",
  plugins: [vue(), {
    name: "studio-changelog",
    config(_, { command, mode }) {
      return { define: { __STUDIO_CHANGELOG__: JSON.stringify(studioChangelog(command, mode, formatVersion)) } }
    },
  }],
  resolve: {
    alias: {
      "@": path.resolve(desktopDir, "src"),
      "@shared": path.resolve(rootDir, "shared"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    fs: {
      allow: [rootDir],
    },
  },
  build: {
    outDir: path.join(rootDir, "output/renderer"),
    emptyOutDir: true,
  },
})
