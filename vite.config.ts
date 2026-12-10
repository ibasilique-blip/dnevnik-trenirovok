import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/dnevnik-trenirovok/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"],
      manifest: {
        name: "Дневник тренировок",
        short_name: "Дневник",
        description: "Личный дневник тренировок: программа, подходы, прогрессия",
        lang: "ru",
        dir: "ltr",
        display: "standalone",
        orientation: "portrait",
        background_color: "#121214",
        theme_color: "#121214",
        start_url: "/dnevnik-trenirovok/",
        scope: "/dnevnik-trenirovok/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
        navigateFallback: "/dnevnik-trenirovok/index.html",
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
