// Premier events: Showdowns, Regionals / RQs, Regional Championships, Continentals, Worlds.
// Sources, merged and de-duplicated by date + city:
//   1. src/data/premier-seed.json  (official roadmap, hand maintained)
//   2. riftboundop.com event pages (Riftbound Organized Play: dates, on-sale date, badge link, sold out)
//   3. riftboundop.com Showdown Series table
//   4. TopDeck.gg API (big Riftbound events run outside the official software), when a key is set
import type { PremierEvent, PremierTier, RbEvent, RbStore, ScraperConfig } from "./types.ts";
import { decodeEntities, get, pool, slugify } from "./events.ts";

const OP = "https://riftboundop.com";
const TOPDECK = "https://topdeck.gg/api";

export const TIER_LABELS: Record<PremierTier, string> = {
  SHOWDOWN: "Showdown",
  REGIONAL: "Regional",
  REGIONAL_CHAMPIONSHIP: "Regional Championship",
  CONTINENTAL: "Continental",
  WORLDS: "Worlds",
  OPEN: "Major Open",
};

// ------------------------------------------------------------------ helpers

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "November 6-8, 2026", "February 27-March 1, 2026", "July 4, 2026" -> [start, end] as YYYY-MM-DD */
export function parseDateRange(s: string): [string, string] | null {
  const t = s.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  const m = t.match(/^([A-Za-z]+)\s+(\d{1,2})(?:\s*-\s*(?:([A-Za-z]+)\s+)?(\d{1,2}))?,?\s*(\d{4})$/);
  if (!m) return null;
  const m1 = MONTHS.indexOf(m[1]!.toLowerCase()) + 1;
  const m2 = m[3] ? MONTHS.indexOf(m[3].toLowerCase()) + 1 : m1;
  if (!m1 || !m2) return null;
  const y = Number(m[5]);
  const y2 = m2 < m1 ? y + 1 : y;
  return [`${y}-${pad(m1)}-${pad(Number(m[2]))}`, `${y2}-${pad(m2)}-${pad(Number(m[4] ?? m[2]))}`];
}

const US_STATES =
  /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;
const COUNTRIES = [
  "USA", "United States", "Canada", "Mexico", "United Kingdom", "UK", "Germany", "France", "Spain", "Italy", "Poland", "Sweden",
  "Netherlands", "Belgium", "Hungary", "Australia", "New Zealand", "Singapore", "China", "Japan", "Korea", "Brazil", "Portugal",
  "Denmark", "Norway", "Finland", "Austria", "Switzerland", "Ireland", "Czechia", "Philippines",
];

/** Split "Fort Worth, TX, USA" / "Australia, Carlton" / "Speyer, Germany" into city + country. */
export function splitPlace(place: string): { city: string; country: string } {
  const parts = place.split(",").map((p) => p.trim()).filter(Boolean);
  const countryIdx = parts.findIndex((p) => COUNTRIES.some((c) => c.toLowerCase() === p.toLowerCase()));
  let country = countryIdx >= 0 ? parts[countryIdx]! : "";
  const rest = parts.filter((_, i) => i !== countryIdx);
  if (!country && rest.some((p) => US_STATES.test(p))) country = "USA";
  if (/^(united states|us)$/i.test(country)) country = "USA";
  if (/^uk$/i.test(country)) country = "United Kingdom";
  const city = rest.slice(0, 2).join(", ") || place;
  return { city: city.replace(/\p{Lu}{3,}/gu, (w) => w[0] + w.slice(1).toLowerCase()), country: country || "Unknown" };
}

const isUS = (country: string) => country === "USA";
const cityKey = (city: string) => slugify(city.split(",")[0]!.replace(/\bcity\b/i, "")).replace(/-/g, "");
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000;

function tierFrom(text: string): PremierTier {
  const t = text.toLowerCase();
  if (/world/.test(t)) return "WORLDS";
  if (/regional championship|regional-championship/.test(t)) return "REGIONAL_CHAMPIONSHIP";
  if (/continental/.test(t)) return "CONTINENTAL";
  if (/regional|\brq\b/.test(t)) return "REGIONAL";
  if (/showdown/.test(t)) return "SHOWDOWN";
  return "OPEN";
}

function blank(partial: Partial<PremierEvent> & Pick<PremierEvent, "name" | "startDate" | "city" | "country">): PremierEvent {
  return {
    id: "",
    tier: "OPEN",
    endDate: partial.startDate,
    venue: null,
    international: !isUS(partial.country),
    organizer: null,
    url: null,
    ticketUrl: null,
    onSaleDate: null,
    soldOut: false,
    registered: null,
    capacity: null,
    description: null,
    sources: [],
    firstSeen: "",
    ...partial,
  };
}

// ------------------------------------------------------------------ riftboundop.com

async function opEventPages(previous: PremierEvent[]): Promise<PremierEvent[]> {
  const res = await get(`${OP}/events-sitemap.xml`);
  if (!res.ok) throw new Error(`riftboundop sitemap ${res.status}`);
  const entries = [...(await res.text()).matchAll(/<url>[\s\S]*?<loc>([^<]+)<\/loc>(?:[\s\S]*?<lastmod>([^<]+)<\/lastmod>)?[\s\S]*?<\/url>/g)].map(
    (m) => ({ url: m[1]!, lastmod: m[2] ?? "" }),
  );
  const prevByUrl = new Map(previous.filter((p) => p.url?.startsWith(OP)).map((p) => [p.url!, p]));
  const out = await pool(entries, 4, async ({ url, lastmod }) => {
    const prev = prevByUrl.get(url);
    if (prev && lastmod && prev.sourceModified === lastmod) return { ...prev, sources: ["riftboundop.com"] };
    try {
      const html = await (await get(url, {}, 2)).text();
      const body = html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/g, "");
      const lines = decodeEntities(body.replace(/<[^>]+>/g, "\n"))
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const at = (label: string) => lines.indexOf(label);
      const locIdx = at("Location:");
      const dateIdx = at("Event Date:");
      const saleIdx = at("On-Sale Date:");
      if (dateIdx < 0) return null;
      const range = parseDateRange(lines[dateIdx + 1] ?? "");
      if (!range) return null;
      const loc = locIdx >= 0 ? lines.slice(locIdx + 1, dateIdx) : [];
      const title = decodeEntities(html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? url)
        .replace(/\s*-\s*Riftbound Organized Play$/i, "")
        .replace(/\s+SCHEDULE$/i, "");
      // Location block: venue, street, ("70629 Stuttgart" | "City, ST 12345"), (country), (hall)
      const country =
        COUNTRIES.find((c) => loc.some((l) => l.toLowerCase() === c.toLowerCase())) ?? (loc.some((l) => US_STATES.test(l)) ? "USA" : "Unknown");
      let city = "";
      for (const l of loc) {
        const us = l.match(/,\s*([^,]+?),?\s+[A-Z]{2}\s+\d{5}/);
        const eu = l.match(/^\d{4,5}\s+(.+)$/);
        if (us) city = us[1]!;
        else if (eu) city = eu[1]!;
        if (city) break;
      }
      if (!city) city = title.split(/[:\-]/).pop()!.trim();
      const ticketUrl = [...body.matchAll(/href="([^"]+)"/g)].map((m) => decodeEntities(m[1]!)).find((l) => /eventbrite|tixr|swoogo/i.test(l)) ?? null;
      const onSale = saleIdx >= 0 ? parseDateRange(lines[saleIdx + 1] ?? "")?.[0] ?? null : null;
      const nice = title
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .replace(/Rq/g, "RQ");
      return blank({
        name: nice,
        tier: tierFrom(url + " " + title),
        startDate: range[0],
        endDate: range[1],
        venue: loc[0] ?? null,
        city: city.trim(),
        country: country === "United States" ? "USA" : country,
        organizer: "Riftbound Organized Play",
        url,
        ticketUrl,
        onSaleDate: onSale,
        soldOut: lines.some((l) => /sold out/i.test(l)),
        sources: ["riftboundop.com"],
        sourceModified: lastmod,
      });
    } catch {
      return null;
    }
  });
  return out.filter((x): x is PremierEvent => !!x);
}

async function opShowdowns(): Promise<PremierEvent[]> {
  const res = await get(`${OP}/showdown-series/`);
  if (!res.ok) throw new Error(`riftboundop showdowns ${res.status}`);
  const html = await res.text();
  const table = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]).find((t) => /Organizer/i.test(t));
  if (!table) return [];
  return [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)]
    .map((r) => {
      const cells = [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => decodeEntities(c[1]!.replace(/<[^>]+>/g, "")).trim());
      const link = r[0].match(/href="([^"]+)"/)?.[1];
      const range = parseDateRange(cells[0] ?? "");
      if (!range || cells.length < 4) return null;
      const place = splitPlace(cells[3]!);
      return blank({
        name: `Showdown ${place.city.split(",")[0]}`,
        tier: "SHOWDOWN",
        startDate: range[0],
        endDate: range[1],
        venue: cells[2] || null,
        city: place.city,
        country: place.country,
        organizer: cells[1] || null,
        url: link ? decodeEntities(link) : null,
        sources: ["riftboundop.com"],
      });
    })
    .filter((x): x is PremierEvent => !!x);
}

// ------------------------------------------------------------------ TopDeck.gg

interface TdTournament {
  tid: string;
  name: string;
  game: string;
  format?: string;
  startDate: number;
  endDate?: number | null;
  location?: { name?: string; city?: string; state?: string; country?: string; lat?: number; lng?: number } | null;
  registeredCount?: number;
  capacity?: number | null;
  repeats?: string;
  distanceKm?: number;
  organizer?: { name?: string } | string | null;
  [k: string]: unknown;
}

export async function topdeckSearch(apiKey: string, params: Record<string, string | number | boolean>, maxPages = 6): Promise<TdTournament[]> {
  const out: TdTournament[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const qs = new URLSearchParams({ game: "Riftbound", perPage: "50", page: String(page) });
    for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
    const res = await get(`${TOPDECK}/v2/tournaments?${qs}`, { headers: { Authorization: apiKey } }, 2);
    if (!res.ok) throw new Error(`TopDeck ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = (await res.json()) as { found: number; tournaments: TdTournament[] };
    out.push(...body.tournaments);
    if (out.length >= body.found || !body.tournaments.length) break;
  }
  return out;
}

const tdDate = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10);
const tdOrganizer = (t: TdTournament) => (typeof t.organizer === "string" ? t.organizer : t.organizer?.name) ?? null;

async function topdeckPremier(apiKey: string): Promise<PremierEvent[]> {
  // Big events only: a player cap of 128+ matches Showdown Tier III and up.
  const list = await topdeckSearch(apiKey, { minCapacity: 128, repeats: "none", online: false });
  return list.map((t) => {
    const loc = t.location ?? {};
    const country = /^(united states|usa|us)$/i.test(loc.country ?? "") ? "USA" : loc.country || "Unknown";
    return blank({
      name: t.name.trim(),
      tier: tierFrom(t.name),
      startDate: tdDate(t.startDate),
      endDate: t.endDate ? tdDate(t.endDate) : tdDate(t.startDate),
      venue: loc.name ?? null,
      city: [loc.city, country === "USA" ? loc.state : null].filter(Boolean).join(", ") || "Unknown",
      country,
      organizer: tdOrganizer(t),
      url: `https://topdeck.gg/event/${t.tid}`,
      registered: t.registeredCount ?? null,
      capacity: t.capacity ?? null,
      sources: ["topdeck.gg"],
    });
  });
}

/** Local TopDeck events near the configured location, as store events for the main schedule. */
export async function topdeckLocal(apiKey: string, config: ScraperConfig, now = new Date().toISOString()): Promise<RbEvent[]> {
  const end = Math.floor(Date.now() / 1000) + config.monthsAhead * 31 * 86400;
  const list = await topdeckSearch(apiKey, {
    lat: config.location.latitude,
    lng: config.location.longitude,
    radiusKm: Math.min(500, Math.round(config.radiusMiles * 1.609)),
    end,
    online: false,
  });
  return list
    .filter((t) => (t.repeats ?? "none") === "none") // weekly locals are noise for this schedule
    .map((t) => {
      const n = t.name.toLowerCase();
      const type = /pre-?rift|prerelease/.test(n)
        ? "PRE_RIFT"
        : /skirmish/.test(n)
          ? "SUMMONER_SKIRMISH"
          : /nexus cup/.test(n)
            ? "NEXUS_CUP"
            : /challenge/.test(n)
              ? "CHALLENGE_SERIES"
              : "TOPDECK_EVENT";
      const loc = t.location ?? {};
      const organizer = tdOrganizer(t) ?? loc.name ?? "TopDeck organizer";
      return {
        id: `td-${t.tid}`,
        name: t.name.trim(),
        type,
        typeLabel: type === "TOPDECK_EVENT" ? "Tournament" : TYPE_LABEL_LOCAL[type]!,
        format: t.format || "Riftbound",
        playerFormat: null,
        startsAt: new Date(t.startDate * 1000).toISOString(),
        storeId: `td-${slugify(organizer)}`,
        city: loc.city ?? null,
        state: loc.state ?? null,
        address: loc.name ?? null,
        mapsUrl: loc.lat ? `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}` : null,
        distanceMiles: t.distanceKm != null ? +(t.distanceKm / 1.609).toFixed(1) : 0,
        fee: null,
        free: false,
        capacity: t.capacity ?? null,
        waitlist: null,
        registered: t.registeredCount ?? 0,
        details: [],
        description: null,
        url: `https://topdeck.gg/event/${t.tid}`,
        source: "topdeck",
        firstSeen: now,
      } satisfies RbEvent;
    });
}
const TYPE_LABEL_LOCAL: Record<string, string> = {
  PRE_RIFT: "Pre-Rift",
  SUMMONER_SKIRMISH: "Summoner Skirmish",
  NEXUS_CUP: "Nexus Cup",
  CHALLENGE_SERIES: "Challenge Series",
};

// ------------------------------------------------------------------ merge

function mergeInto(a: PremierEvent, b: PremierEvent): PremierEvent {
  return {
    ...a,
    tier: a.tier === "OPEN" ? b.tier : a.tier,
    venue: a.venue ?? b.venue,
    organizer: a.organizer ?? b.organizer,
    url: a.url ?? b.url,
    ticketUrl: a.ticketUrl ?? b.ticketUrl,
    onSaleDate: a.onSaleDate ?? b.onSaleDate,
    soldOut: a.soldOut || b.soldOut,
    registered: a.registered ?? b.registered,
    capacity: a.capacity ?? b.capacity,
    description: a.description ?? b.description,
    endDate: a.endDate > b.endDate ? a.endDate : b.endDate,
    sources: [...new Set([...a.sources, ...b.sources])],
  };
}

export async function refreshPremier(
  seed: Omit<PremierEvent, "id" | "international" | "sources" | "firstSeen" | "organizer" | "ticketUrl" | "onSaleDate" | "soldOut" | "registered" | "capacity">[] &
    Partial<PremierEvent>[],
  previous: PremierEvent[],
  opts: { topdeckKey?: string } = {},
): Promise<{ events: PremierEvent[]; errors: string[] }> {
  const errors: string[] = [];
  const safe = async (label: string, fn: () => Promise<PremierEvent[]>) => {
    try {
      return await fn();
    } catch (e) {
      errors.push(`${label}: ${(e as Error).message}`);
      return [];
    }
  };
  const [pages, showdowns, td] = await Promise.all([
    safe("riftboundop events", () => opEventPages(previous)),
    safe("riftboundop showdowns", opShowdowns),
    opts.topdeckKey ? safe("topdeck", () => topdeckPremier(opts.topdeckKey!)) : Promise.resolve([]),
  ]);

  // Seed first so official names win; then riftboundop.com pages, the Showdown table, then TopDeck.
  const seeded = seed.map((s) =>
    blank({ ...(s as PremierEvent), international: !isUS(s.country!), sources: ["playriftbound.com"] }),
  );
  const merged: PremierEvent[] = [];
  for (const e of [...seeded, ...pages, ...showdowns, ...td]) {
    const match = merged.find((m) => dayDiff(m.startDate, e.startDate) <= 1 && cityKey(m.city) === cityKey(e.city));
    if (match) Object.assign(match, mergeInto(match, e));
    else merged.push({ ...e });
  }

  const firstSeen = new Map(previous.map((p) => [p.id, p.firstSeen]));
  const now = new Date().toISOString();
  for (const e of merged) {
    e.id = `${e.startDate}-${slugify(e.city.split(",")[0]!)}`;
    e.international = !isUS(e.country);
    e.firstSeen = firstSeen.get(e.id) ?? now;
  }
  merged.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return { events: merged, errors };
}

export const upcomingPremier = (list: PremierEvent[], today = new Date().toISOString().slice(0, 10)) =>
  list.filter((e) => e.endDate >= today);

/** Add TopDeck store events that the official finder doesn't already list (same day + same store name). */
export function mergeLocalTopdeck(official: { events: RbEvent[]; stores: RbStore[] }, td: RbEvent[], previous: RbEvent[] = []) {
  const prevSeen = new Map(previous.map((e) => [e.id, e.firstSeen]));
  const norm = (s: string) => slugify(s).replace(/-(llc|inc|games?|cards?|shop)$/g, "").split("-").slice(0, 2).join("-");
  const storeNames = new Map(official.stores.map((s) => [s.id, s.name]));
  const day = (iso: string) => iso.slice(0, 10);
  const events = [...official.events];
  const stores = [...official.stores];
  for (const e of td) {
    const tdStore = e.address ?? e.storeId;
    const dup = events.some((o) => day(o.startsAt) === day(e.startsAt) && norm(storeNames.get(o.storeId) ?? "") === norm(tdStore));
    if (dup) continue;
    e.firstSeen = prevSeen.get(e.id) ?? e.firstSeen;
    events.push(e);
    if (!stores.some((s) => s.id === e.storeId)) {
      stores.push({
        id: e.storeId,
        slug: e.storeId,
        name: e.address ?? "TopDeck event",
        city: e.city,
        state: e.state,
        address: e.address,
        latitude: null,
        longitude: null,
        distanceMiles: e.distanceMiles,
        mapsUrl: e.mapsUrl,
        website: null,
        social: [],
        email: null,
        phone: null,
        favicon: null,
      });
    }
  }
  events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return { events, stores };
}
