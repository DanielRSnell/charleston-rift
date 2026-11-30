// Search metadata: page titles, slugs, structured data (JSON-LD) and landing page copy.
// Keyword choices come from DataForSEO US volumes (Nov 2026), see docs/SEO.md.
import type { PremierEvent, PremierTier, RbEvent, RbStore } from "./core/types.ts";
import { TIER_LABELS } from "./core/premier.ts";
import { slugify } from "./core/events.ts";
import { BRAND } from "./brand.ts";

export const SITE_URL = (import.meta.env.SITE ?? "").replace(/\/$/, "");
/** Absolute URL when the site URL is known at build time, otherwise root-relative. */
export const abs = (path: string) => (path.startsWith("http") ? path : `${SITE_URL}${path}`);

/** Cities our stores are in, nearest first, for copy like "Summerville, North Charleston and Goose Creek". */
export function areaCities(stores: RbStore[], max = 5) {
  const seen = new Set<string>();
  for (const s of [...stores].sort((a, b) => a.distanceMiles - b.distanceMiles)) if (s.city) seen.add(s.city);
  return [...seen].slice(0, max);
}
export const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

// ------------------------------------------------------------------ dates

export const fmtIn = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o }).format(new Date(iso));
export const shortDate = (iso: string, tz: string) => fmtIn(iso, tz, { weekday: "short", month: "short", day: "numeric" });
export const longDate = (iso: string, tz: string) => fmtIn(iso, tz, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const clock = (iso: string, tz: string) => fmtIn(iso, tz, { hour: "numeric", minute: "2-digit" }).replace(":00", "");
const dayOnly = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(d + "T12:00:00Z"));
export function premierDates(p: PremierEvent, long = false) {
  const o: Intl.DateTimeFormatOptions = { month: long ? "long" : "short", day: "numeric" };
  const year = p.startDate.slice(0, 4);
  if (p.startDate === p.endDate) return `${dayOnly(p.startDate, o)}, ${year}`;
  const sameMonth = p.startDate.slice(0, 7) === p.endDate.slice(0, 7);
  return `${dayOnly(p.startDate, o)} to ${sameMonth ? dayOnly(p.endDate, { day: "numeric" }) : dayOnly(p.endDate, o)}, ${year}`;
}

// ------------------------------------------------------------------ local event types

export const TYPE_SLUGS: Record<string, string> = {
  NEXUS_NIGHT: "nexus-night",
  SUMMONER_SKIRMISH: "summoner-skirmish",
  PRE_RIFT: "pre-rift",
  NEXUS_CUP: "nexus-cup",
  CHALLENGE_SERIES: "challenge-series",
};

/** Landing page copy per local event type. `keyword` is the phrase the page targets. */
export const TYPE_INFO: Record<string, { label: string; keyword: string; short: string; intro: string[]; facts: string[] }> = {
  NEXUS_NIGHT: {
    label: "Nexus Night",
    keyword: "Riftbound Nexus Night",
    short: "Weekly casual play at your local game store, usually with a promo pack while supplies last.",
    intro: [
      "Nexus Night is the weekly, casual Riftbound night at local game stores. Bring a deck, play a few rounds, and pick up the Nexus Night promo pack while the store's supply lasts.",
      "Most stores near Charleston run it on the same night every week. The table below shows each store's usual night and time, and the list under it has every upcoming Nexus Night with fees and open seats.",
    ],
    facts: ["Weekly, casual", "Usually Constructed, Best of 1", "Promo packs while supplies last"],
  },
  SUMMONER_SKIRMISH: {
    label: "Summoner Skirmish",
    keyword: "Riftbound Summoner Skirmish",
    short: "A competitive 1v1 Constructed store tournament, held a couple of times per set.",
    intro: [
      "Summoner Skirmish is the competitive store tournament: 1v1 Constructed, usually Swiss rounds, Best of 3. Stores hold them a couple of times per set.",
      "In the 2026 season a Skirmish win earned a first-round bye at a future Regional Qualifier. From 2027 the Challenge Series takes over that first rung of the competitive ladder.",
    ],
    facts: ["Competitive, 1v1 Constructed", "Usually Best of 3, Swiss", "A step toward Regionals"],
  },
  PRE_RIFT: {
    label: "Pre-Rift",
    keyword: "Riftbound Pre-Rift (prerelease)",
    short: "The Riftbound prerelease: Sealed play with the new set the week before it launches.",
    intro: [
      "Pre-Rift is the Riftbound prerelease. In the week before a new set comes out, stores run Sealed events: you get a Pre-Rift kit with new-set boosters and a promo, build a deck on the spot, and play.",
      "Seats are limited and fill early, so register as soon as your store lists theirs. Every Pre-Rift around Charleston is below.",
    ],
    facts: ["Once per set, the week before release", "Sealed, with a Pre-Rift kit", "Fills up fast"],
  },
  NEXUS_CUP: {
    label: "Nexus Cup",
    keyword: "Riftbound Nexus Cup",
    short: "A store championship that crowns a local champion each set season.",
    intro: [
      "Nexus Cup is a store championship that crowns a local champion each set season. Formats vary by store, from Constructed to Draft, and some run 2v2.",
      "It's a bigger night than a regular Nexus Night but isn't part of the qualification ladder, so it's a good first tournament.",
    ],
    facts: ["Store championship", "Format varies by store", "Not a qualifier"],
  },
  CHALLENGE_SERIES: {
    label: "Challenge Series",
    keyword: "Riftbound Challenge Series",
    short: "The first rung of the competitive ladder from 2027, at selected stores.",
    intro: [
      "Challenge Series events start in 2027 at selected stores and replace Summoner Skirmish as the first rung of the competitive ladder. Winners earn a token toward Regionals.",
      "As stores near Charleston announce them, they'll show up here.",
    ],
    facts: ["Competitive", "Selected stores", "Winners earn a Regionals token"],
  },
};

// ------------------------------------------------------------------ premier

export const TIER_SLUGS: Record<PremierTier, string> = {
  SHOWDOWN: "showdowns",
  REGIONAL: "regionals",
  REGIONAL_CHAMPIONSHIP: "regional-championships",
  CONTINENTAL: "continentals",
  WORLDS: "worlds",
  OPEN: "opens",
};

export const TIER_INFO: Record<PremierTier, { title: string; keyword: string; short: string; intro: string[] }> = {
  SHOWDOWN: {
    title: "Riftbound Showdowns",
    keyword: "Riftbound Showdown Series",
    short: "Open Showdown Series tournaments run by partner organizers in the US and worldwide.",
    intro: [
      "The Showdown Series is a run of open Riftbound tournaments hosted by partner organizers in cities across the US and around the world. Anyone can enter.",
      "Prizes scale with attendance, and top finishers can earn Regional Championship invitations and Regional Qualifier passes. Dates, venues, organizers and badge links for every Showdown are below.",
    ],
  },
  REGIONAL: {
    title: "Riftbound Regionals and Regional Qualifiers (RQ)",
    keyword: "Riftbound Regional Qualifier",
    short: "Large open tournaments: Regional Qualifiers (RQs) in 2026, renamed Regionals in 2027.",
    intro: [
      "Regional Qualifiers, or RQs, are large open Riftbound tournaments. In 2026 a Top 64 finish qualified for a Regional Championship, and Summoner Skirmish winners started with a bye.",
      "From 2027 they're called Regionals and qualify players for Continentals. Every RQ and Regional on the calendar, with venues and badge on-sale dates, is below.",
    ],
  },
  REGIONAL_CHAMPIONSHIP: {
    title: "Riftbound Regional Championships",
    keyword: "Riftbound Regional Championship",
    short: "Invitation-only championships, with Top 8 qualifying for Worlds.",
    intro: [
      "Regional Championships are invitation-only 1v1 Constructed events with cash prizes. The Top 8 at each one qualify for Worlds.",
      "Players qualify through RQs and the Showdown Series. Upcoming and recent Regional Championships are listed below.",
    ],
  },
  CONTINENTAL: {
    title: "Riftbound Continentals",
    keyword: "Riftbound Continental",
    short: "The marquee events of the 2027 season, four a year, with an open Day 1.",
    intro: [
      "Continentals arrive in 2027 as the successor to Regional Championships: four marquee events a year, with an open Day 1 and qualification paths through Regionals.",
      "Every announced Continental, with dates and venues, is below.",
    ],
  },
  WORLDS: {
    title: "Riftbound Worlds",
    keyword: "Riftbound World Championship",
    short: "The annual invitation-only world championship at the top of the ladder.",
    intro: [
      "Worlds is the annual, invitation-only Riftbound world championship at the top of the competitive ladder. Regional Championship Top 8s earn their invitations.",
    ],
  },
  OPEN: {
    title: "Riftbound Major Opens",
    keyword: "Riftbound Open",
    short: "Large independent open tournaments.",
    intro: ["Large independent Riftbound open tournaments, mostly from TopDeck.gg."],
  },
};

/** Stable, readable slug for a premier event page, from the event alone: "showdown-fort-worth-2026-07". */
export const premierSlug = (p: PremierEvent) => `${slugify(p.name.replace(/:/g, ""))}-${p.startDate.slice(0, 7)}`;
export const premierHref = (p: PremierEvent) => `/premier/${premierSlug(p)}/`;

/** "Showdown Fort Worth" -> "Riftbound Showdown Fort Worth". */
export const premierTitle = (p: PremierEvent) => (/riftbound/i.test(p.name) ? p.name : `Riftbound ${p.name.replace(":", "")}`);

// ------------------------------------------------------------------ JSON-LD

type LD = Record<string, unknown>;

/** "937 Wappoo Rd, Charleston, SC 29407, USA" -> PostalAddress. */
export function postalAddress(address: string | null, fallback: { city?: string | null; state?: string | null } = {}): LD {
  const parts = (address ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length > 2 && /^(USA|United States)$/i.test(parts.at(-1)!)) parts.pop();
  const stateZip = parts.length > 2 ? parts.pop()! : "";
  const m = stateZip.match(/^([A-Z]{2})\s*(\d{5})?/);
  const city = parts.length > 1 ? parts.pop() : fallback.city;
  return {
    "@type": "PostalAddress",
    ...(parts.length && { streetAddress: parts.join(", ") }),
    ...(city && { addressLocality: city }),
    ...((m?.[1] ?? fallback.state) && { addressRegion: m?.[1] ?? fallback.state }),
    ...(m?.[2] && { postalCode: m[2] }),
    addressCountry: "US",
  };
}

export function eventLd(e: RbEvent, store: RbStore | undefined, page: string, image: string): LD {
  const full = e.capacity != null && e.registered >= e.capacity;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: `${e.name} (Riftbound ${e.typeLabel})`,
    url: abs(page),
    startDate: e.startsAt,
    endDate: new Date(Date.parse(e.startsAt) + 3 * 3600_000).toISOString().replace(".000", ""),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    description:
      e.description?.slice(0, 500) ??
      `Riftbound ${e.typeLabel} at ${store?.name ?? "a local game store"} in ${e.city}, ${e.state}. ${e.details.join(", ")}.`,
    image: [abs(image)],
    location: {
      "@type": "Place",
      name: store?.name ?? e.city,
      address: postalAddress(e.address ?? store?.address ?? null, { city: e.city, state: e.state }),
      ...(store?.latitude && { geo: { "@type": "GeoCoordinates", latitude: store.latitude, longitude: store.longitude } }),
    },
    offers: {
      "@type": "Offer",
      url: e.url,
      price: e.fee?.amount ?? 0,
      priceCurrency: e.fee?.currency ?? "USD",
      availability: full ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      validFrom: e.firstSeen,
    },
    organizer: { "@type": "Organization", name: store?.name ?? "Local game store", ...((store?.website ?? store?.social[0]) && { url: store?.website ?? store?.social[0] }) },
    ...(e.capacity != null && { maximumAttendeeCapacity: e.capacity, remainingAttendeeCapacity: Math.max(0, e.capacity - e.registered) }),
  };
}

export function premierLd(p: PremierEvent, page: string, image: string): LD {
  const intlCity = p.city.split(",")[0];
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: premierTitle(p),
    url: abs(page),
    startDate: p.startDate,
    endDate: p.endDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    description: p.description ?? `${TIER_LABELS[p.tier]} Riftbound tournament in ${p.city}${p.venue ? ` at ${p.venue}` : ""}. ${TIER_INFO[p.tier].short}`,
    image: [abs(image)],
    location: {
      "@type": "Place",
      name: p.venue ?? p.city,
      address: { "@type": "PostalAddress", addressLocality: intlCity, ...(p.city.includes(",") && { addressRegion: p.city.split(",")[1]!.trim() }), addressCountry: p.country },
    },
    ...(p.organizer && { organizer: { "@type": "Organization", name: p.organizer, ...(p.url && { url: p.url }) } }),
    ...(p.ticketUrl && {
      offers: {
        "@type": "Offer",
        url: p.ticketUrl,
        availability: p.soldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
        ...(p.onSaleDate && { validFrom: p.onSaleDate }),
      },
    }),
  };
}

export function storeLd(s: RbStore, page: string, events: LD[]): LD {
  return {
    "@context": "https://schema.org",
    "@type": "HobbyShop",
    name: s.name,
    url: abs(page),
    ...(s.favicon && { image: abs(s.favicon) }),
    address: postalAddress(s.address, s),
    ...(s.latitude && { geo: { "@type": "GeoCoordinates", latitude: s.latitude, longitude: s.longitude } }),
    ...(s.phone && { telephone: s.phone.replace(/^\+1(1)?/, "+1") }),
    ...(s.email && { email: s.email }),
    sameAs: [s.website, ...s.social].filter(Boolean),
    ...(events.length && { event: events.map(({ "@context": _, ...e }) => e) }),
  };
}

export const itemListLd = (name: string, urls: string[]): LD => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  name,
  itemListElement: urls.map((u, i) => ({ "@type": "ListItem", position: i + 1, url: abs(u) })),
});

export const breadcrumbLd = (crumbs: { name: string; href: string }[]): LD => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.href) })),
});

export const websiteLd = (): LD => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND.name,
  alternateName: `Riftbound events in ${BRAND.city}`,
  url: abs("/"),
  description: `${BRAND.tagline}: Nexus Night, Summoner Skirmish, Pre-Rift and premier events.`,
  inLanguage: "en-US",
});
