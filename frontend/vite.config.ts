import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Im Dev-Modus proxyt Vite /api ans Backend (Port 3000).
// Im Prod-Build liefert das Backend die statischen Dateien aus frontend/dist.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
  build: {
    outDir: "dist",
  },
});
