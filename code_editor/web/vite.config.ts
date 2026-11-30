import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset URLs: ingress serves the app under a per-install path
  // (/api/hassio_ingress/<token>/), so absolute paths would break.
  base: "./",
  build: {
    target: "es2022",
    cssCodeSplit: false,
  },
  server: {
    proxy: { "/api": "http://localhost:8099" },
  },
});
