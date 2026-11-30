// RSS and iCalendar builders. Pure string output so the Worker and the Astro build share them.
import type { Announcement, PremierEvent, RbEvent, RbStore } from "./types.ts";
import { TIER_LABELS } from "./premier.ts";

export const SITE_NAME = "Charleston Rift";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const typeSlug = (type: string) => type.toLowerCase().replace(/_/g, "-");

export function formatWhen(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(iso));
}

const feeLabel = (e: RbEvent) => (e.fee ? `$${e.fee.amount % 1 ? e.fee.amount.toFixed(2) : e.fee.amount}` : "Free");

interface Channel {
  title: string;
  description: string;
  link: string;
  self: string;
}

function channel(c: Channel, items: string[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(c.title)}</title>
<link>${esc(c.link)}</link>
<description>${esc(c.description)}</description>
<language>en-us</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
<atom:link href="${esc(c.self)}" rel="self" type="application/rss+xml"/>
${items.join("\n")}
</channel>
</rss>
`;
}

export function eventsRss(
  events: RbEvent[],
  stores: RbStore[],
  opts: { site: string; self: string; tz: string; title?: string; description?: string },
) {
  const byId = new Map(stores.map((s) => [s.id, s]));
  const items = [...events]
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.startsAt.localeCompare(b.startsAt))
    .map((e) => {
      const store = byId.get(e.storeId);
      const when = formatWhen(e.startsAt, opts.tz);
      const seats = e.capacity ? `${e.registered}/${e.capacity} registered` : `${e.registered} registered`;
      const desc = [
        `${e.typeLabel} · ${e.format} · ${feeLabel(e)}`,
        `${when}`,
        `${store?.name ?? ""}${e.address ? `, ${e.address}` : ""}`,
        seats,
        e.details.length ? e.details.join(" · ") : "",
      ]
        .filter(Boolean)
        .join("<br/>");
      return `<item>
<title>${esc(`${when.split(",").slice(0, 2).join(",")}: ${e.name} @ ${store?.name ?? "store"}`)}</title>
<link>${esc(e.url)}</link>
<guid isPermaLink="false">rb-event-${e.id}</guid>
<pubDate>${new Date(e.firstSeen).toUTCString()}</pubDate>
<category>${esc(e.typeLabel)}</category>
<description>${esc(desc)}</description>
</item>`;
    });
  return channel(
    {
      title: opts.title ?? `${SITE_NAME}: all events`,
      description: opts.description ?? "New Riftbound store events across the Charleston area, from playriftbound.com.",
      link: opts.site,
      self: opts.self,
    },
    items,
  );
}

export function announcementsRss(items: Announcement[], opts: { site: string; self: string; ticketsOnly?: boolean }) {
  const list = opts.ticketsOnly ? items.filter((a) => a.ticket) : items;
  return channel(
    {
      title: `${SITE_NAME}: ${opts.ticketsOnly ? "ticket alerts" : "announcements"}`,
      description: opts.ticketsOnly
        ? "Posts about Riftbound badge and ticket sales, on-sale times and waitlists."
        : "Riftbound Organized Play announcements from @RiftboundOP, @RiftboundReport and Riftwatch.",
      link: `${opts.site}/announcements`,
      self: opts.self,
    },
    list.map(
      (a) => `<item>
<title>${esc(`${a.ticket ? "[Tickets] " : ""}${a.source}: ${a.title.slice(0, 140)}`)}</title>
<link>${esc(a.link)}</link>
<guid isPermaLink="false">${esc(a.id)}</guid>
<pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>
<category>${esc(a.source)}</category>
<description>${esc([a.title, a.text].filter(Boolean).join("\n\n"))}</description>
</item>`,
    ),
  );
}

// ------------------------------------------------------------------ iCalendar

const icsEsc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const fold = (line: string) => {
  const out: string[] = [];
  for (let i = 0; i < line.length; i += 73) out.push((i ? " " : "") + line.slice(i, i + 73));
  return out.join("\r\n");
};

export function eventsIcs(events: RbEvent[], stores: RbStore[], name = `${SITE_NAME}: Riftbound events`) {
  const byId = new Map(stores.map((s) => [s.id, s]));
  const now = icsDate(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//charleston-rift//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEsc(name)}`,
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const e of events) {
    const store = byId.get(e.storeId);
    const start = new Date(e.startsAt);
    const hours = e.type === "PRE_RIFT" ? 5 : 4;
    lines.push(
      "BEGIN:VEVENT",
      `UID:rb-${e.id}@charleston-rift`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(new Date(start.getTime() + hours * 3600_000))}`,
      fold(`SUMMARY:${icsEsc(`${e.name} @ ${store?.name ?? "store"}`)}`),
      fold(`LOCATION:${icsEsc(e.address ?? store?.address ?? "")}`),
      fold(
        `DESCRIPTION:${icsEsc(
          [`${e.typeLabel} · ${e.format} · ${feeLabel(e)}`, e.details.join(" · "), `Register: ${e.url}`].filter(Boolean).join("\n"),
        )}`,
      ),
      `URL:${e.url}`,
      `CATEGORIES:${icsEsc(e.typeLabel)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ premier

const dayLabel = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const rangeLabel = (e: PremierEvent) => (e.startDate === e.endDate ? dayLabel(e.startDate) : `${dayLabel(e.startDate)} to ${dayLabel(e.endDate)}`);

export function premierRss(list: PremierEvent[], opts: { site: string; self: string }) {
  const items = [...list]
    .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.startDate.localeCompare(b.startDate))
    .map((e) => {
      const desc = [
        `${TIER_LABELS[e.tier]} · ${rangeLabel(e)}`,
        [e.venue, e.city, e.country].filter(Boolean).join(", "),
        e.organizer ? `Organizer: ${e.organizer}` : "",
        e.onSaleDate ? `Badges on sale: ${dayLabel(e.onSaleDate)}` : "",
        e.soldOut ? "Sold out" : "",
        e.description ?? "",
      ]
        .filter(Boolean)
        .join("<br/>");
      return `<item>
<title>${esc(`${TIER_LABELS[e.tier]}: ${e.name} (${rangeLabel(e)})`)}</title>
<link>${esc(e.ticketUrl ?? e.url ?? `${opts.site}/premier`)}</link>
<guid isPermaLink="false">rb-premier-${esc(e.id)}</guid>
<pubDate>${new Date(e.firstSeen).toUTCString()}</pubDate>
<category>${esc(TIER_LABELS[e.tier])}</category>
<category>${e.international ? "International" : "US"}</category>
<description>${esc(desc)}</description>
</item>`;
    });
  return channel(
    {
      title: `${SITE_NAME}: premier events`,
      description: "Riftbound Showdowns, Regionals, Regional Championships, Continentals and Worlds, worldwide.",
      link: `${opts.site}/premier`,
      self: opts.self,
    },
    items,
  );
}

export function premierIcs(list: PremierEvent[]) {
  const now = icsDate(new Date());
  const d = (s: string) => s.replace(/-/g, "");
  const next = (s: string) => new Date(Date.parse(s + "T00:00:00Z") + 86400_000).toISOString().slice(0, 10).replace(/-/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//charleston-rift//premier//EN", "METHOD:PUBLISH", `X-WR-CALNAME:${icsEsc(`${SITE_NAME}: premier events`)}`];
  for (const e of list) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:rb-premier-${e.id}@charleston-rift`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${d(e.startDate)}`,
      `DTEND;VALUE=DATE:${next(e.endDate)}`,
      fold(`SUMMARY:${icsEsc(`${TIER_LABELS[e.tier]}: ${e.name}`)}`),
      fold(`LOCATION:${icsEsc([e.venue, e.city, e.country].filter(Boolean).join(", "))}`),
      fold(`DESCRIPTION:${icsEsc([e.description, e.onSaleDate ? `Badges on sale ${e.onSaleDate}` : "", e.url].filter(Boolean).join("\n"))}`),
      ...(e.url ? [`URL:${e.url}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
