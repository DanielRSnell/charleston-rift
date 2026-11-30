// Event scraping shared by the build script (Node) and the Cloudflare Worker.
// Uses only fetch and string parsing so it runs in both runtimes.
import type { RbEvent, RbStore, ScraperConfig } from "./types.ts";

export const SITE = "https://playriftbound.com";
// Persisted query ID for CompeteTournamentSearch. If Riot redeploys and this stops working,
// open the event finder in a browser and read the sha256Hash from its /api/gql request.
export const SEARCH_HASH = "868030f676276bec926c740aada7129713d4097f6e2dd7c3a0451c4fb43852eb";
export const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const MILE = 1609.344;

export const TYPE_LABELS: Record<string, string> = {
  SUMMONER_SKIRMISH: "Summoner Skirmish",
  PRE_RIFT: "Pre-Rift",
  NEXUS_CUP: "Nexus Cup",
  CHALLENGE_SERIES: "Challenge Series",
  NEXUS_NIGHT: "Nexus Night",
  SHOWDOWN_SERIES: "Showdown Series",
  LEARN_TO_PLAY: "Learn to Play",
  OPEN_PLAY: "Open Play",
  SIDE_EVENT: "Side Event",
  CONVENTION_EVENT: "Convention Event",
  REGIONAL: "Regional",
  CONTINENTAL: "Continental",
  WORLD_CHAMPIONSHIP: "World Championship",
};
const FORMAT_LABELS: Record<string, string> = {
  CONSTRUCTED: "Constructed",
  LIMITED_SEALED: "Sealed",
  LIMITED_DRAFT: "Draft",
};
const SOCIAL = /(facebook|fb)\.com|instagram\.com|discord\.(gg|com)|twitter\.com|\/\/x\.com|tiktok\.com|linktr\.ee|youtube\.com|twitch\.tv/i;
const FREE_MAIL = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton|protonmail|msn|comcast|att)\./i;

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const decodeEntities = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n] ?? NAMED[n.toLowerCase()] ?? m);

// Named entities seen on organizer sites (accented city names and typography).
const NAMED: Record<string, string> = Object.fromEntries(
  Object.entries({
    aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", Aacute: "Á", Eacute: "É", Oacute: "Ó", Uacute: "Ú",
    auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", ntilde: "ñ", Ntilde: "Ñ", ccedil: "ç",
    agrave: "à", egrave: "è", ograve: "ò", aring: "å", Aring: "Å", oslash: "ø", aelig: "æ",
    rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "-", hellip: "…", amp: "&", copy: "©", trade: "™", reg: "®",
  }),
);

export async function get(url: string, init: RequestInit = {}, tries = 3): Promise<Response> {
  for (let i = 1; ; i++) {
    try {
      return await fetch(url, {
        ...init,
        headers: { "user-agent": UA, ...((init.headers as Record<string, string>) || {}) },
        signal: AbortSignal.timeout(20000),
        redirect: "follow",
      });
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 800 * i));
    }
  }
}

export async function pool<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    }),
  );
  return out;
}

// ------------------------------------------------------------------ search API

interface SearchNode {
  distanceMeters: number;
  organizer: { id: string; name: string };
  tournament: {
    id: string;
    name: string;
    startsAt: string;
    tournamentLocation?: {
      city?: string;
      adminArea1?: string;
      formattedAddress?: string;
      latitude?: number;
      longitude?: number;
    };
    pricing?: string;
    entryFee?: { currency: string; minorUnits: number } | null;
    registrantCounts?: { status: string; count: number }[];
    config?: {
      tournamentType: string;
      format: string;
      playerFormat?: string;
      participantCapacity?: number;
      waitlistCapacity?: number;
    };
  };
}

export async function searchEvents(config: ScraperConfig): Promise<SearchNode[]> {
  const results: SearchNode[] = [];
  let after: string | undefined;
  for (let page = 0; page < 20; page++) {
    const variables = {
      sport: "rb",
      first: 50,
      filter: {
        rb: {
          coords: { latitude: config.location.latitude, longitude: config.location.longitude },
          startDate: new Date(Date.now() - 3600_000).toISOString(),
          distanceMeters: Math.round(config.radiusMiles * MILE),
          types: config.types,
        },
      },
      sortBy: { rb: "DATE" },
      ...(after ? { after } : {}),
    };
    const qs = new URLSearchParams({
      operationName: "CompeteTournamentSearch",
      variables: JSON.stringify(variables),
      extensions: JSON.stringify({
        clientLibrary: { name: "@apollo/client", version: "4.1.9" },
        persistedQuery: { version: 1, sha256Hash: SEARCH_HASH },
      }),
    });
    const res = await get(`${SITE}/api/gql?${qs}`, {
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "apollographql-client-name": "web",
        "apollographql-client-version": "1",
        referer: `${SITE}/en-US/events/`,
      },
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || !body.data) {
      throw new Error(`Event search failed (${res.status}): ${JSON.stringify(body.errors || body).slice(0, 300)}`);
    }
    const conn = body.data.competeTournamentSearch;
    results.push(...conn.edges.map((e: any) => e.node));
    if (!conn.pageInfo.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  const horizon = Date.now() + config.monthsAhead * 31 * 86400_000;
  const weekly = new Set(config.weeklyTypes ?? []);
  const weeklyHorizon = Date.now() + (config.weeklyHorizonDays ?? 42) * 86400_000;
  return results.filter((n) => {
    const t = new Date(n.tournament.startsAt).getTime();
    return t <= (weekly.has(n.tournament.config?.tournamentType ?? "") ? weeklyHorizon : horizon);
  });
}

// ------------------------------------------------------------------ event page

export interface EventPage {
  address: string | null;
  mapsUrl: string | null;
  details: string[];
  description: string | null;
  contact: { website: string | null; social: string[]; email: string | null; phone: string | null };
}

export async function scrapeEventPage(id: string): Promise<EventPage | null> {
  const res = await get(`${SITE}/en-US/events/${id}`);
  if (!res.ok) return null;
  const html = await res.text();
  const start = html.indexOf("<main");
  if (start < 0) return null;
  const main = html.slice(start, html.indexOf("</main>", start));
  const body = main.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "");
  const lines = decodeEntities(body.replace(/<[^>]+>/g, "\n"))
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const links = [...body.matchAll(/<a[^>]+href="([^"]+)"/g)].map((m) => decodeEntities(m[1]));

  const contactIdx = lines.indexOf("Contact");
  const detailsIdx = lines.indexOf("Event Details");
  const playersIdx = lines.indexOf("Registered Players");
  let address: string | null = null;
  let details: string[] = [];
  let description: string | null = null;
  if (detailsIdx >= 0) {
    const end = contactIdx > detailsIdx ? contactIdx : playersIdx > detailsIdx ? playersIdx : lines.length;
    // Block: [type label, ...optional description lines, address, format, •, 1v1, ...]
    const labels = new Set(Object.values(TYPE_LABELS));
    const block = lines.slice(detailsIdx + 1, end);
    const mapsText = body.match(/<a[^>]+href="[^"]*google\.com\/maps[^"]*"[^>]*>([^<]+)</)?.[1];
    let a = mapsText ? block.indexOf(decodeEntities(mapsText).trim()) : -1;
    if (a < 0) a = block.findIndex((l) => /\b[A-Z]{2} \d{5}\b|, USA$/.test(l));
    if (a >= 0) {
      address = block[a]!;
      description = block.slice(0, a).filter((l) => !labels.has(l)).join("\n").trim() || null;
      details = block.slice(a + 1).filter((l) => l !== "•" && !/^\$\d|^free$/i.test(l));
    } else {
      details = block.filter((l) => l !== "•" && !/^\$\d|^free$/i.test(l));
    }
  }

  const contact: EventPage["contact"] = { website: null, social: [], email: null, phone: null };
  for (const l of links) {
    if (l.startsWith("mailto:")) contact.email ||= l.slice(7);
    else if (l.startsWith("tel:")) contact.phone ||= l.slice(4);
    else if (/^https?:/.test(l) && !/riotgames\.com|playriftbound\.com|google\.com\/maps/.test(l)) {
      if (SOCIAL.test(l)) contact.social.push(l);
      else contact.website ||= l;
    }
  }
  return { address, mapsUrl: links.find((l) => l.includes("google.com/maps")) || null, details, description, contact };
}

// ------------------------------------------------------------------ assemble

const cleanName = (name: string) => name.trim().replace(/,?\s+(LLC|L\.L\.C\.|Inc\.?)$/i, "");

// Rebuild the page-derived fields from a previously scraped event, so refreshes can skip known pages.
function pageFromEvent(e: RbEvent): EventPage {
  return {
    address: e.address,
    mapsUrl: e.mapsUrl,
    details: e.details,
    description: e.description,
    contact: { website: null, social: [], email: null, phone: null },
  };
}

export function buildEventData(
  found: SearchNode[],
  pages: (EventPage | null)[],
  previous: { events: RbEvent[]; stores: RbStore[] },
  now = new Date().toISOString(),
): { events: RbEvent[]; stores: RbStore[] } {
  const prevEvents = new Map(previous.events.map((e) => [e.id, e]));
  const firstSeen = new Map(previous.events.map((e) => [e.id, e.firstSeen]));
  const prevStores = new Map(previous.stores.map((s) => [s.id, s]));
  const stores = new Map<string, RbStore>();

  const events: RbEvent[] = found.map((n, i) => {
    const t = n.tournament;
    const cfg = t.config!;
    const prevEvent = prevEvents.get(t.id);
    const page = pages[i] ?? (prevEvent ? pageFromEvent(prevEvent) : null);
    const loc = t.tournamentLocation || {};
    const storeId = n.organizer.id;
    const counts = Object.fromEntries((t.registrantCounts || []).map((c) => [c.status, c.count]));
    const distanceMiles = +(n.distanceMeters / MILE).toFixed(1);

    let s = stores.get(storeId);
    if (!s) {
      const prev = prevStores.get(storeId);
      s = {
        id: storeId,
        slug: slugify(cleanName(n.organizer.name)),
        name: cleanName(n.organizer.name),
        city: loc.city ?? null,
        state: loc.adminArea1 ?? null,
        address: page?.address || loc.formattedAddress || prev?.address || null,
        latitude: loc.latitude ?? null,
        longitude: loc.longitude ?? null,
        distanceMiles,
        mapsUrl: page?.mapsUrl || prev?.mapsUrl || null,
        website: prev?.website ?? null,
        social: [...(prev?.social ?? [])],
        email: prev?.email ?? null,
        phone: prev?.phone ?? null,
        favicon: prev?.favicon ?? null,
      };
      stores.set(storeId, s);
    }
    if (page) {
      s.website ||= page.contact.website;
      s.email ||= page.contact.email;
      s.phone ||= page.contact.phone;
      for (const x of page.contact.social) if (!s.social.includes(x)) s.social.push(x);
    }

    const fee = t.entryFee && t.entryFee.minorUnits > 0 ? { amount: t.entryFee.minorUnits / 100, currency: t.entryFee.currency } : null;
    return {
      id: t.id,
      name: t.name.trim(),
      type: cfg.tournamentType,
      typeLabel: TYPE_LABELS[cfg.tournamentType] || cfg.tournamentType,
      format: FORMAT_LABELS[cfg.format] || cfg.format,
      playerFormat: cfg.playerFormat ?? null,
      startsAt: t.startsAt,
      storeId,
      city: loc.city ?? null,
      state: loc.adminArea1 ?? null,
      address: page?.address || loc.formattedAddress || null,
      mapsUrl: page?.mapsUrl || null,
      distanceMiles,
      fee,
      free: !fee,
      capacity: cfg.participantCapacity ?? null,
      waitlist: cfg.waitlistCapacity ?? null,
      registered: counts.REGISTERED ?? 0,
      details: page?.details ?? [],
      description: page?.description && page.description !== t.name.trim() ? page.description : null,
      url: `${SITE}/en-US/events/${t.id}`,
      source: "playriftbound",
      firstSeen: firstSeen.get(t.id) || now,
    };
  });

  // A store email on its own domain usually means the store has a website there.
  for (const s of stores.values()) {
    if (!s.website && s.email) {
      const domain = s.email.split("@")[1];
      if (domain && !FREE_MAIL.test(domain)) s.website = `https://${domain}`;
    }
  }

  events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return { events, stores: [...stores.values()].sort((a, b) => a.distanceMiles - b.distanceMiles) };
}

/**
 * Full refresh. `maxPages` caps how many event pages are fetched (Workers limit subrequests);
 * events already known from `previous` reuse their scraped details unless `allPages` is set.
 */
export async function refreshEvents(
  config: ScraperConfig,
  previous: { events: RbEvent[]; stores: RbStore[] },
  opts: { allPages?: boolean; maxPages?: number } = {},
) {
  const found = await searchEvents(config);
  const known = new Set(previous.events.filter((e) => e.address).map((e) => e.id));
  let budget = opts.maxPages ?? Infinity;
  const pages = await pool(found, 4, async (n) => {
    if (!opts.allPages && known.has(n.tournament.id)) return null;
    if (budget-- <= 0) return null;
    return scrapeEventPage(n.tournament.id).catch(() => null);
  });
  return buildEventData(found, pages, previous);
}
