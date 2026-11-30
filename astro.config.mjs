// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

// The public URL, used for canonical links, Open Graph images and the sitemap. SITE_URL overrides it (e.g. for local previews).
const site = process.env.SITE_URL || "https://riftboundevents.com";

const daily = /\/($|events\/|stores\/|nexus-night|summoner-skirmish|pre-rift|nexus-cup|challenge-series|premier)/;

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [
    react(),
    sitemap({
      filter: (page) => !/\/404\/?$/.test(page),
      serialize(item) {
        item.lastmod = new Date().toISOString();
        item.changefreq = daily.test(item.url) ? /** @type {any} */ ("daily") : /** @type {any} */ ("weekly");
        return item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
