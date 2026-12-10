import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Polling also detects edits made by external coding tools on macOS.
  server: { watch: { usePolling: true, interval: 500 } },
});
