// Every Open Graph card on the site, keyed by page. Layout.astro looks up the card for the current page,
// src/pages/og/[...key].jpg.ts renders them all at build time.
import { data } from "./data.ts";
import { BRAND } from "./brand.ts";
import { TYPE_COLORS } from "./core/discord.ts";
import { TIER_LABELS } from "./core/premier.ts";
import { weeklySlots } from "./stores.ts";
import { fee } from "./ui.ts";
import type { OgCard } from "./og.tsx";
import type { PremierTier } from "./core/types.ts";
import { areaCities, clock, list, premierDates, premierSlug, premierTitle, shortDate, TIER_INFO, TIER_SLUGS, TYPE_INFO, TYPE_SLUGS } from "./seo.ts";

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const accent = (k: string) => hex(TYPE_COLORS[k] ?? TYPE_COLORS.BRAND!);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export const ogPath = (key: string) => `/og/${key}.jpg`;

export function buildOgCards(): Record<string, OgCard> {
  const { events, stores, premier, meta } = data;
  const tz = meta.timezone;
  const now = Date.now();
  const upcoming = events.filter((e) => Date.parse(e.startsAt) > now);
  const today = new Date().toISOString().slice(0, 10);
  const premierUp = premier.filter((p) => p.endDate >= today);
  const storeById = new Map(stores.map((s) => [s.id, s]));
  const cities = list(areaCities(stores, 3));
  const cards: Record<string, OgCard> = {};

  cards.home = {
    eyebrow: "Riftbound events near Charleston",
    accent: accent("BRAND"),
    title: `Every Riftbound event in ${BRAND.region.replace(/^the /, "the ")}`,
    subtitle: `Nexus Nights, Skirmishes and Pre-Rifts in ${cities}, plus Showdowns and Regionals.`,
    chips: [plural(upcoming.length, "upcoming event"), plural(stores.length, "store"), "Live ticket alerts"],
    art: "hero",
  };
  cards.premier = {
    eyebrow: "Premier events",
    accent: accent("REGIONAL_CHAMPIONSHIP"),
    title: "Showdowns, Regionals, Championships and Worlds",
    subtitle: "Dates, venues and badge on-sale dates, US and worldwide.",
    chips: [plural(premierUp.length, "upcoming event"), "US & international", "Badge alerts"],
    art: "premier",
  };
  cards.stores = {
    eyebrow: "Where to play",
    accent: accent("NEXUS_NIGHT"),
    title: `Riftbound stores around ${BRAND.city}`,
    subtitle: `Weekly Nexus Nights and calendars for every store in ${cities}.`,
    chips: [plural(stores.length, "store"), "Weekly schedules", "Calendar feeds"],
    art: "hero",
  };
  cards.announcements = {
    eyebrow: "Live announcements",
    accent: accent("TICKET"),
    title: "Riftbound ticket and badge alerts",
    subtitle: "Organized Play news and badge sales, as they're posted.",
    chips: ["Updated every 5 minutes", "RSS", "Browser alerts"],
    art: "crier",
  };
  cards.feeds = {
    eyebrow: "Feeds & API",
    accent: accent("BRAND"),
    title: "Riftbound events in your calendar",
    subtitle: "Calendar subscriptions, RSS feeds and a JSON API.",
    chips: ["Google & Apple Calendar", "RSS", "Open JSON API"],
    art: "footer",
  };
  cards.discord = {
    eyebrow: "Discord bot",
    accent: "#8b9cff",
    title: "Riftbound events in your Discord",
    subtitle: "Slash commands plus automatic event, premier and ticket alerts.",
    chips: ["/next", "/week", "/premier", "/tickets"],
    art: "crier",
  };

  for (const [type, slug] of Object.entries(TYPE_SLUGS)) {
    const info = TYPE_INFO[type]!;
    const list = upcoming.filter((e) => e.type === type);
    const storeCount = new Set(list.map((e) => e.storeId)).size;
    cards[slug] = {
      eyebrow: `${info.label} · ${BRAND.city}`,
      accent: accent(type),
      title: `Riftbound ${info.label} near ${BRAND.city}, SC`,
      subtitle: info.short,
      chips: list.length ? [plural(list.length, "upcoming event"), plural(storeCount, "store"), info.facts[0]!] : ["Schedule", info.facts[0]!],
      art: "hero",
    };
  }

  for (const s of stores) {
    const mine = upcoming.filter((e) => e.storeId === s.id);
    const slots = weeklySlots(events, s.id, tz);
    cards[`stores/${s.slug}`] = {
      eyebrow: `Riftbound store · ${s.city}, ${s.state}`,
      accent: accent(slots.length ? "NEXUS_NIGHT" : "BRAND"),
      title: s.name,
      subtitle: slots.length ? `Nexus Night ${slots[0]!.replace(" · ", " at ")}` : "Riftbound events, schedule and calendar feed.",
      chips: [plural(mine.length, "upcoming event"), ...[...new Set(mine.map((e) => e.typeLabel))].slice(0, 2)],
      art: "hero",
    };
  }

  for (const e of events) {
    const s = storeById.get(e.storeId);
    cards[`events/${e.id}`] = {
      eyebrow: `${e.typeLabel} · ${e.city}, ${e.state}`,
      accent: accent(e.type),
      title: e.name.length > 70 ? e.name.slice(0, 68).trimEnd() + "…" : e.name,
      subtitle: s ? `at ${s.name}` : undefined,
      chips: [shortDate(e.startsAt, tz), clock(e.startsAt, tz), fee(e), e.capacity ? `${e.registered}/${e.capacity} registered` : e.format],
      art: "hero",
    };
  }

  for (const p of premier) {
    cards[`premier/${premierSlug(p)}`] = {
      eyebrow: `${TIER_LABELS[p.tier]} · ${p.international ? p.country : "USA"}`,
      accent: accent(p.tier),
      title: premierTitle(p),
      subtitle: [p.venue, p.city].filter(Boolean).join(", "),
      chips: [premierDates(p), ...(p.onSaleDate ? [`Badges on sale ${premierDates({ ...p, startDate: p.onSaleDate, endDate: p.onSaleDate }).replace(/, \d{4}$/, "")}`] : []), ...(p.organizer ? [p.organizer] : [])],
      art: "premier",
    };
  }

  for (const [tier, slug] of Object.entries(TIER_SLUGS) as [PremierTier, string][]) {
    const all = premier.filter((p) => p.tier === tier);
    if (!all.length) continue;
    const up = all.filter((p) => p.endDate >= today);
    const us = up.filter((p) => !p.international).length;
    cards[slug] = {
      eyebrow: "Premier events",
      accent: accent(tier),
      title: TIER_INFO[tier].title,
      subtitle: TIER_INFO[tier].short,
      chips: [plural(up.length, "upcoming event"), `${us} in the US`, up[0] ? `Next: ${up[0].city.split(",")[0]}` : "Schedule"],
      art: "premier",
    };
  }
  return cards;
}

let cached: Record<string, OgCard> | undefined;
export const ogCards = () => (cached ??= buildOgCards());
