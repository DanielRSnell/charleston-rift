// Cloudflare Worker: serves the static Astro build plus live data endpoints.
//
// Cron (every 5 min): refresh announcements. At the top of each hour also refresh store events
// (playriftbound.com + TopDeck); at half past, premier events (riftboundop.com + TopDeck).
// Live data is kept in KV; until the first cron run it falls back to the data bundled at build time.
import { refreshEvents } from "../src/lib/core/events.ts";
import { fetchAnnouncements, mergeAnnouncements } from "../src/lib/core/announcements.ts";
import { mergeLocalTopdeck, refreshPremier, topdeckLocal, upcomingPremier } from "../src/lib/core/premier.ts";
import { announcementsRss, eventsIcs, eventsRss, premierIcs, premierRss, typeSlug } from "../src/lib/core/feeds.ts";
import type { Announcement, Meta, PremierEvent, RbEvent, RbStore, ScraperConfig } from "../src/lib/core/types.ts";
import bundledEvents from "../src/data/events.json";
import bundledStores from "../src/data/stores.json";
import bundledAnnouncements from "../src/data/announcements.json";
import bundledPremier from "../src/data/premier.json";
import premierSeed from "../src/data/premier-seed.json";
import bundledMeta from "../src/data/meta.json";
import config from "../src/data/config.json";
import { handleInteraction, notifyDiscord, type DiscordEnv } from "./discord.ts";

interface Env extends DiscordEnv {
  ASSETS: Fetcher;
  RB: KVNamespace;
  TOPDECK_API_KEY?: string;
}

interface Snapshot {
  events: RbEvent[];
  stores: RbStore[];
  announcements: Announcement[];
  premier: PremierEvent[];
  meta: Meta;
}

async function load(env: Env): Promise<Snapshot> {
  const [events, stores, announcements, premier, meta] = await Promise.all([
    env.RB.get<RbEvent[]>("events", "json"),
    env.RB.get<RbStore[]>("stores", "json"),
    env.RB.get<Announcement[]>("announcements", "json"),
    env.RB.get<PremierEvent[]>("premier", "json"),
    env.RB.get<Meta>("meta", "json"),
  ]);
  const b = bundledMeta as Meta;
  // Prefer KV only when it is newer than the data baked into this deploy.
  const newer = (k: "eventsUpdatedAt" | "announcementsUpdatedAt" | "premierUpdatedAt") => !!meta?.[k] && meta[k]! > (b[k] ?? "");
  return {
    events: (newer("eventsUpdatedAt") && events) || (bundledEvents as RbEvent[]),
    stores: mergeStores((newer("eventsUpdatedAt") && stores) || [], bundledStores as RbStore[]),
    announcements: (newer("announcementsUpdatedAt") && announcements) || (bundledAnnouncements as Announcement[]),
    premier: (newer("premierUpdatedAt") && premier) || (bundledPremier as PremierEvent[]),
    meta: {
      ...b,
      eventsUpdatedAt: newer("eventsUpdatedAt") ? meta!.eventsUpdatedAt : b.eventsUpdatedAt,
      announcementsUpdatedAt: newer("announcementsUpdatedAt") ? meta!.announcementsUpdatedAt : b.announcementsUpdatedAt,
      premierUpdatedAt: newer("premierUpdatedAt") ? meta!.premierUpdatedAt : b.premierUpdatedAt,
    },
  };
}

// Favicons only exist for stores known at build time; keep them when KV has a fresher store list.
function mergeStores(live: RbStore[], bundled: RbStore[]): RbStore[] {
  if (!live.length) return bundled;
  const b = new Map(bundled.map((s) => [s.id, s]));
  return live.map((s) => ({ ...s, favicon: b.get(s.id)?.favicon ?? null, website: b.get(s.id)?.website ?? s.website }));
}

const json = (data: unknown, maxAge = 60) =>
  new Response(JSON.stringify(data), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}`,
      "access-control-allow-origin": "*",
    },
  });
const xml = (body: string) =>
  new Response(body, {
    headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" },
  });
const ics = (body: string) =>
  new Response(body, { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "public, max-age=900" } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/$/, "") || "/";
    const site = env.SITE_URL || url.origin;
    if (p === "/discord/interactions" && req.method === "POST") {
      return handleInteraction(req, env, await load(env), site);
    }
    // Event and premier pages are built at deploy time. Events listed since then redirect to their source.
    const ev = p.match(/^\/events\/(\d+)$/);
    if (ev || p.startsWith("/premier/")) {
      const res = await env.ASSETS.fetch(req);
      if (res.status !== 404) return res;
      if (ev) {
        const e = (await load(env)).events.find((x) => x.id === ev[1]);
        if (e) return Response.redirect(e.url, 302);
      }
      if (p.startsWith("/premier/")) return Response.redirect(new URL("/premier/", url).href, 302);
      return res;
    }
    const isData = p.startsWith("/api/") || p.startsWith("/rss") || p.startsWith("/cal/") || p.endsWith(".ics");
    if (!isData) return env.ASSETS.fetch(req);

    const snap = await load(env);
    const tz = snap.meta.timezone;
    const upcoming = snap.events.filter((e) => Date.parse(e.startsAt) > Date.now() - 6 * 3600_000);
    const premier = upcomingPremier(snap.premier);

    switch (p) {
      case "/api/events.json":
        return json({ updatedAt: snap.meta.eventsUpdatedAt, events: upcoming });
      case "/api/stores.json":
        return json({ updatedAt: snap.meta.eventsUpdatedAt, stores: snap.stores });
      case "/api/premier.json": {
        const region = url.searchParams.get("region");
        const list = region === "us" ? premier.filter((e) => !e.international) : region === "intl" ? premier.filter((e) => e.international) : premier;
        return json({ updatedAt: snap.meta.premierUpdatedAt, events: list });
      }
      case "/api/announcements.json": {
        const tickets = url.searchParams.get("tickets") === "1";
        return json(
          { updatedAt: snap.meta.announcementsUpdatedAt, announcements: tickets ? snap.announcements.filter((a) => a.ticket) : snap.announcements },
          30,
        );
      }
      case "/api/meta.json":
        return json(snap.meta, 30);
      case "/rss.xml":
        return xml(eventsRss(upcoming, snap.stores, { site, self: `${site}/rss.xml`, tz }));
      case "/rss/premier.xml":
        return xml(premierRss(premier, { site, self: `${site}${p}` }));
      case "/rss/announcements.xml":
        return xml(announcementsRss(snap.announcements, { site, self: `${site}${p}` }));
      case "/rss/tickets.xml":
        return xml(announcementsRss(snap.announcements, { site, self: `${site}${p}`, ticketsOnly: true }));
      case "/events.ics":
        return ics(eventsIcs(upcoming, snap.stores));
      case "/premier.ics":
        return ics(premierIcs(premier));
    }
    // Per-store calendar and RSS: /cal/store/<slug>.ics, /rss/store/<slug>.xml
    const sm = p.match(/^\/(cal|rss)\/store\/([a-z0-9-]+)\.(ics|xml)$/);
    if (sm) {
      const store = snap.stores.find((s) => s.slug === sm[2]);
      if (!store) return new Response("Unknown store", { status: 404 });
      const list = upcoming.filter((e) => e.storeId === store.id);
      if (sm[1] === "cal") return ics(eventsIcs(list, snap.stores, `${store.name}: Riftbound events`));
      return xml(
        eventsRss(list, snap.stores, {
          site: `${site}/stores/${store.slug}/`,
          self: `${site}${p}`,
          tz,
          title: `${store.name}: Riftbound events`,
          description: `New Riftbound events at ${store.name}, ${store.city}.`,
        }),
      );
    }
    const m = p.match(/^\/rss\/([a-z-]+)\.xml$/);
    if (m) {
      const list = upcoming.filter((e) => typeSlug(e.type) === m[1]);
      const label = list[0]?.typeLabel ?? m[1];
      return xml(
        eventsRss(list, snap.stores, {
          site,
          self: `${site}${p}`,
          tz,
          title: `Charleston Rift: ${label} events`,
          description: `New ${label} events across the Charleston area.`,
        }),
      );
    }
    return env.ASSETS.fetch(req);
  },

  async scheduled(event: ScheduledController, env: Env) {
    const snap = await load(env);
    const now = new Date().toISOString();
    const meta: Meta = { ...snap.meta };

    const ann = await fetchAnnouncements();
    if (ann.items.length) {
      await env.RB.put("announcements", JSON.stringify(mergeAnnouncements(snap.announcements, ann.items)));
      meta.announcementsUpdatedAt = now;
    }

    const minute = new Date(event.scheduledTime).getUTCMinutes();
    const key = env.TOPDECK_API_KEY?.trim();
    if (minute < 5) {
      try {
        // Keep well under the Workers subrequest limit: only new events get their page fetched.
        let local = await refreshEvents(
          config as ScraperConfig,
          { events: snap.events.filter((e) => e.source !== "topdeck"), stores: snap.stores },
          { maxPages: 20 },
        );
        if (key) local = mergeLocalTopdeck(local, await topdeckLocal(key, config as ScraperConfig).catch(() => []), snap.events);
        await env.RB.put("events", JSON.stringify(local.events));
        await env.RB.put("stores", JSON.stringify(local.stores));
        meta.eventsUpdatedAt = now;
      } catch (e) {
        console.error("event refresh failed", (e as Error).message);
      }
    }
    if (minute >= 30 && minute < 35) {
      try {
        const premier = await refreshPremier(premierSeed as any, snap.premier, { topdeckKey: key });
        for (const err of premier.errors) console.error("premier", err);
        if (premier.events.length) {
          await env.RB.put("premier", JSON.stringify(premier.events));
          meta.premierUpdatedAt = now;
        }
      } catch (e) {
        console.error("premier refresh failed", (e as Error).message);
      }
    }
    await env.RB.put("meta", JSON.stringify(meta));

    // Discord: post anything new to subscribed channels and webhooks.
    try {
      const fresh = await load(env);
      await notifyDiscord(env, fresh, env.SITE_URL || "https://charleston-rift.workers.dev", new Date(event.scheduledTime));
    } catch (e) {
      console.error("discord notify failed", (e as Error).message);
    }
  },
} satisfies ExportedHandler<Env>;
