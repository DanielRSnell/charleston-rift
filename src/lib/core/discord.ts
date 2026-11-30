// Discord message formatting shared by the Worker's bot and notifier.
import type { Announcement, PremierEvent, RbEvent, RbStore } from "./types.ts";
import { TIER_LABELS } from "./premier.ts";

export interface Embed {
  title?: string;
  url?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  thumbnail?: { url: string };
  timestamp?: string;
  author?: { name: string; url?: string };
}

// Colors match the site's event type colors.
export const TYPE_COLORS: Record<string, number> = {
  NEXUS_NIGHT: 0x4ba3d9,
  SUMMONER_SKIRMISH: 0xa78bfa,
  PRE_RIFT: 0x34d399,
  NEXUS_CUP: 0xf4c15d,
  CHALLENGE_SERIES: 0xf87171,
  SHOWDOWN: 0x34d399,
  REGIONAL: 0xa78bfa,
  REGIONAL_CHAMPIONSHIP: 0xf4c15d,
  CONTINENTAL: 0xf87171,
  WORLDS: 0xf3cf6b,
  OPEN: 0x94a3b8,
  TICKET: 0xf0614f,
  BRAND: 0xf3cf6b,
};

const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);
const fee = (e: RbEvent) => (e.fee ? `$${e.fee.amount % 1 ? e.fee.amount.toFixed(2) : e.fee.amount}` : "Free");
const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const range = (p: PremierEvent) => (p.startDate === p.endDate ? day(p.startDate) : `${day(p.startDate)} to ${day(p.endDate)}`);
const absolute = (site: string, path: string | null) => (!path ? undefined : path.startsWith("http") ? path : `${site}${path}`);

export function eventEmbed(e: RbEvent, store: RbStore | undefined, site: string): Embed {
  const seats = e.capacity ? `${e.registered}/${e.capacity}` : `${e.registered}`;
  return {
    title: e.name,
    url: e.url,
    color: TYPE_COLORS[e.type] ?? TYPE_COLORS.BRAND,
    author: { name: `${e.typeLabel} · ${store?.name ?? "Store"}` },
    // Discord renders <t:unix:F> in each reader's own timezone.
    description: `<t:${unix(e.startsAt)}:F> (<t:${unix(e.startsAt)}:R>)`,
    fields: [
      { name: "Where", value: e.address ?? store?.address ?? e.city ?? "See event page", inline: false },
      { name: "Fee", value: fee(e), inline: true },
      { name: "Registered", value: seats, inline: true },
      { name: "Format", value: [e.format, ...e.details.slice(1, 3)].filter(Boolean).join(" · ") || e.format, inline: true },
    ],
    thumbnail: store?.favicon ? { url: absolute(site, store.favicon)! } : undefined,
  };
}

export function premierEmbed(p: PremierEvent): Embed {
  const fields: Embed["fields"] = [
    { name: "When", value: range(p), inline: true },
    { name: "Where", value: [p.city, p.country].filter(Boolean).join(", "), inline: true },
  ];
  if (p.organizer) fields.push({ name: "Organizer", value: p.organizer, inline: true });
  if (p.onSaleDate) fields.push({ name: "Badges on sale", value: day(p.onSaleDate), inline: true });
  if (p.ticketUrl) fields.push({ name: "Badges", value: `[Buy badges](${p.ticketUrl})${p.soldOut ? " (sold out)" : ""}`, inline: true });
  return {
    title: p.name,
    url: p.ticketUrl ?? p.url ?? undefined,
    color: TYPE_COLORS[p.tier] ?? TYPE_COLORS.BRAND,
    author: { name: `🏆 ${TIER_LABELS[p.tier]}${p.international ? "" : " · US"}` },
    description: [p.venue, p.description].filter(Boolean).join("\n").slice(0, 400) || undefined,
    fields,
  };
}

export function announcementEmbed(a: Announcement): Embed {
  return {
    title: (a.ticket ? "🎟 " : "") + a.title.slice(0, 240),
    url: a.link,
    color: a.ticket ? TYPE_COLORS.TICKET : TYPE_COLORS.BRAND,
    author: { name: a.source, url: a.sourceUrl },
    description: a.text ? a.text.slice(0, 500) : undefined,
    timestamp: a.publishedAt,
  };
}

/** One-line event list for digests and /week. */
export function eventLine(e: RbEvent, store: RbStore | undefined) {
  return `<t:${unix(e.startsAt)}:f> · **[${e.name}](${e.url})** · ${store?.name ?? ""} · ${fee(e)}`;
}

export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
