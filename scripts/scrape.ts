// Build-time scrape: events, stores, favicons and announcements into src/data/*.json.
//
//   node scripts/scrape.ts [--all-pages] [--refresh-favicons]
//
// The deployed Worker refreshes events and announcements on its own schedule; this script seeds
// the static build and is the only step that downloads store favicons.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { get, pool, refreshEvents, decodeEntities } from "../src/lib/core/events.ts";
import { fetchAnnouncements, mergeAnnouncements } from "../src/lib/core/announcements.ts";
import { mergeLocalTopdeck, refreshPremier, topdeckLocal } from "../src/lib/core/premier.ts";
import type { Announcement, Meta, PremierEvent, RbEvent, RbStore, ScraperConfig } from "../src/lib/core/types.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "src/data");
const FAVICONS = path.join(ROOT, "public/favicons");
const args = new Set(process.argv.slice(2));
const config: ScraperConfig = JSON.parse(await fs.readFile(path.join(ROOT, "scraper.config.json"), "utf8"));

const readJson = async <T>(f: string, fallback: T): Promise<T> => {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA, f), "utf8"));
  } catch {
    return fallback;
  }
};
const writeJson = (f: string, v: unknown) => fs.writeFile(path.join(DATA, f), JSON.stringify(v, null, 2) + "\n");

// ------------------------------------------------------------------ favicons

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "image/svg+xml": "svg",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

async function faviconCandidates(site: string): Promise<string[]> {
  const out: string[] = [];
  try {
    // Some store sites only have a valid certificate on the www. host.
    const res = await get(site, {}, 1).catch(() => get(site.replace("://", "://www."), {}, 1));
    const base = res.url || site;
    if (res.ok && (res.headers.get("content-type") || "").includes("html")) {
      const html = (await res.text()).slice(0, 300_000);
      const icons = [...html.matchAll(/<link\b[^>]*>/gi)]
        .map((m) => m[0])
        .filter((t) => /rel=["'][^"']*icon[^"']*["']/i.test(t))
        .map((t) => {
          const href = t.match(/href=["']([^"']+)["']/i)?.[1];
          const size = Number(t.match(/sizes=["'](\d+)x\d+["']/i)?.[1] || 32);
          const score = (/apple-touch-icon/i.test(t) ? 180 : 0) + Math.min(size, 256);
          return href ? { url: new URL(decodeEntities(href), base).href, score } : null;
        })
        .filter((x): x is { url: string; score: number } => !!x)
        .sort((a, b) => b.score - a.score);
      out.push(...icons.map((i) => i.url));
    }
    out.push(new URL("/favicon.ico", base).href);
  } catch {}
  // Last resort: Google's favicon service, which knows most small business sites.
  try {
    out.push(`https://www.google.com/s2/favicons?domain=${new URL(site).hostname}&sz=128`);
  } catch {}
  return out;
}

async function downloadFavicon(store: RbStore): Promise<string | null> {
  if (!store.website) return null;
  const files = await fs.readdir(FAVICONS).catch(() => [] as string[]);
  const existing = files.find((f) => f.replace(/\.[a-z]+$/, "") === store.slug);
  if (existing && !args.has("--refresh-favicons")) return `/favicons/${existing}`;
  for (const url of await faviconCandidates(store.website)) {
    try {
      const res = await get(url, {}, 1);
      if (!res.ok) continue;
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      const ext = EXT[type] ?? url.match(/\.(png|ico|svg|jpe?g|webp|gif)(\?|$)/i)?.[1]?.toLowerCase().replace("jpeg", "jpg");
      if (!ext) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      // Google's service returns a 16px generic globe (~700 bytes) for unknown domains.
      if (buf.length < 200 || (url.includes("google.com/s2") && buf.length < 800)) continue;
      if (existing) await fs.rm(path.join(FAVICONS, existing));
      const file = `${store.slug}.${ext}`;
      await fs.writeFile(path.join(FAVICONS, file), buf);
      return `/favicons/${file}`;
    } catch {}
  }
  return null;
}

// ------------------------------------------------------------------ main

await fs.mkdir(DATA, { recursive: true });
await fs.mkdir(FAVICONS, { recursive: true });

const previous = { events: await readJson<RbEvent[]>("events.json", []), stores: await readJson<RbStore[]>("stores.json", []) };
const overrides: Record<string, Partial<RbStore>> = JSON.parse(
  await fs.readFile(path.join(ROOT, "store-overrides.json"), "utf8").catch(() => "{}"),
);
const official = await refreshEvents(config, { events: previous.events.filter((e) => e.source !== "topdeck"), stores: previous.stores }, {
  allPages: args.has("--all-pages") || !previous.events.length,
});

// TopDeck.gg: some stores and organizers run events there instead of the official software.
const TOPDECK_KEY = process.env.TOPDECK_API_KEY?.trim();
let local = official;
if (TOPDECK_KEY) {
  try {
    const td = await topdeckLocal(TOPDECK_KEY, config);
    local = mergeLocalTopdeck(official, td, previous.events);
    console.log(`topdeck: ${td.length} local events, ${local.events.length - official.events.length} added`);
  } catch (e) {
    console.warn(`topdeck local: ${(e as Error).message}`);
  }
} else {
  console.log("topdeck: no TOPDECK_API_KEY set, skipping (add it to .dev.vars)");
}
const { events, stores } = local;

for (const s of stores) if (!s.id.startsWith("td-")) Object.assign(s, overrides[s.slug] ?? {});
await pool(stores, 4, async (s) => {
  s.favicon = await downloadFavicon(s);
  console.log(`  ${s.name.padEnd(30)} ${(s.website || s.social[0] || "no website").padEnd(45)} ${s.favicon ?? "no favicon"}`);
});

const ann = await fetchAnnouncements();
for (const e of ann.errors) console.warn(`announcements: ${e}`);
const announcements = mergeAnnouncements(await readJson<Announcement[]>("announcements.json", []), ann.items);

const premierSeed = JSON.parse(await fs.readFile(path.join(DATA, "premier-seed.json"), "utf8"));
const premier = await refreshPremier(premierSeed, await readJson<PremierEvent[]>("premier.json", []), { topdeckKey: TOPDECK_KEY });
for (const e of premier.errors) console.warn(`premier: ${e}`);

const now = new Date().toISOString();
const meta: Meta = {
  generatedAt: now,
  eventsUpdatedAt: now,
  announcementsUpdatedAt: now,
  premierUpdatedAt: now,
  location: config.location,
  radiusMiles: config.radiusMiles,
  timezone: config.timezone,
  types: config.types,
};

await writeJson("events.json", events);
await writeJson("stores.json", stores);
await writeJson("announcements.json", announcements);
await writeJson("premier.json", premier.events);
await writeJson("meta.json", meta);
await writeJson("config.json", config);

const added = events.filter((e) => !previous.events.some((p) => p.id === e.id)).length;
console.log(
  `events: ${events.length} (${added} new) · stores: ${stores.length} · premier: ${premier.events.length} · announcements: ${announcements.length} (${announcements.filter((a) => a.ticket).length} ticket)`,
);
