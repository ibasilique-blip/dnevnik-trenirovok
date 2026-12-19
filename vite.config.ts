import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const base = "/dnevnik-trenirovok/";

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png"],
      manifest: {
        name: "Дневник тренировок",
        short_name: "Дневник",
        description: "Личный дневник тренировок с программой, прогрессией и нагрузкой за неделю",
        lang: "ru",
        dir: "ltr",
        display: "standalone",
        orientation: "portrait",
        background_color: "#141717",
        theme_color: "#141717",
        start_url: "/dnevnik-trenirovok/",
        scope: "/dnevnik-trenirovok/",
        icons: [
          { src: "icon-192.png?icon-rev=2", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png?icon-rev=2", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        // Resolve versioned icon URLs to the precached files when offline.
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^icon-rev$/],
        globPatterns: ["**/*.{js,css,html,svg,ttf,png,ico,webmanifest}"],
        globIgnores: ["**/node_modules/**/*", "sw.js", "workbox-*.js", "**/media/**"],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/\/media\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith("/dnevnik-trenirovok/media/"),
            handler: "CacheFirst",
            options: {
              cacheName: "technique-media",
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
