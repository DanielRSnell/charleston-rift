import type { RbEvent, RbStore } from "./core/types.ts";

export const TYPE_STYLE: Record<string, { label: string; dot: string; chip: string; bar: string }> = {
  SUMMONER_SKIRMISH: {
    label: "Summoner Skirmish",
    dot: "bg-skirmish",
    chip: "text-skirmish bg-skirmish/12 border-skirmish/25",
    bar: "bg-skirmish",
  },
  PRE_RIFT: { label: "Pre-Rift", dot: "bg-prerift", chip: "text-prerift bg-prerift/12 border-prerift/25", bar: "bg-prerift" },
  NEXUS_CUP: { label: "Nexus Cup", dot: "bg-nexuscup", chip: "text-nexuscup bg-nexuscup/12 border-nexuscup/25", bar: "bg-nexuscup" },
  CHALLENGE_SERIES: {
    label: "Challenge Series",
    dot: "bg-challenge",
    chip: "text-challenge bg-challenge/12 border-challenge/25",
    bar: "bg-challenge",
  },
  NEXUS_NIGHT: {
    label: "Nexus Night",
    dot: "bg-nexusnight",
    chip: "text-nexusnight bg-nexusnight/12 border-nexusnight/25",
    bar: "bg-nexusnight",
  },
  RELEASE: { label: "Release", dot: "bg-primary", chip: "text-primary bg-primary/12 border-primary/25", bar: "bg-primary" },
};
export const typeStyle = (t: string) =>
  TYPE_STYLE[t] ?? { label: t, dot: "bg-muted-foreground", chip: "text-muted-foreground bg-muted border-border", bar: "bg-muted-foreground" };

export const fee = (e: RbEvent) => (e.fee ? `$${e.fee.amount % 1 ? e.fee.amount.toFixed(2) : e.fee.amount}` : "Free");

export function dayKey(iso: string, tz: string) {
  // en-CA gives YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export const fmt = (iso: string, tz: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts }).format(new Date(iso));

export const timeOf = (iso: string, tz: string) => fmt(iso, tz, { hour: "numeric", minute: "2-digit" });

export function relative(iso: string, now = Date.now()) {
  const diff = (Date.parse(iso) - now) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}

export const initials = (name: string) =>
  name
    .replace(/,?\s*(llc|inc)\.?$/i, "")
    .split(/\s+/)
    .filter((w) => /^[a-z0-9]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export const storeLink = (s: RbStore) => s.website ?? s.social[0] ?? s.mapsUrl ?? null;

export function googleCalendarUrl(e: RbEvent, store?: RbStore) {
  const start = new Date(e.startsAt);
  const end = new Date(start.getTime() + (e.type === "PRE_RIFT" ? 5 : 4) * 3600_000);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${e.name} @ ${store?.name ?? "store"}`,
    dates: `${f(start)}/${f(end)}`,
    details: `${e.typeLabel} · ${e.format} · ${fee(e)}\nRegister: ${e.url}`,
    location: e.address ?? store?.address ?? "",
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
