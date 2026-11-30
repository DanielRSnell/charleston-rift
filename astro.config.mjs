// @ts-check
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

// The public URL, used for canonical links, Open Graph images and the sitemap.
// Set SITE_URL as a build variable in Cloudflare (and in .dev.vars locally), e.g. https://charleston-rift.example.workers.dev
const site = process.env.SITE_URL || undefined;
if (!site) console.warn("[seo] SITE_URL is not set: canonical URLs, og:image and the sitemap need it. Set it as a build variable.");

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
