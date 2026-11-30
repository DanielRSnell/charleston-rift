import { premierHref, premierSlug } from "@/lib/seo";
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, ExternalLink, Globe2, MapPin, Search, Ticket, Trophy, Users, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { relative } from "@/lib/ui";
import type { PremierEvent, PremierTier } from "@/lib/core/types";

export const TIER_STYLE: Record<PremierTier, { label: string; chip: string; bar: string; dot: string; rank: number }> = {
  WORLDS: { label: "Worlds", chip: "text-primary bg-primary/12 border-primary/30", bar: "bg-primary", dot: "bg-primary", rank: 0 },
  CONTINENTAL: { label: "Continental", chip: "text-challenge bg-challenge/12 border-challenge/25", bar: "bg-challenge", dot: "bg-challenge", rank: 1 },
  REGIONAL_CHAMPIONSHIP: {
    label: "Regional Championship",
    chip: "text-nexuscup bg-nexuscup/12 border-nexuscup/25",
    bar: "bg-nexuscup",
    dot: "bg-nexuscup",
    rank: 2,
  },
  REGIONAL: { label: "Regional / RQ", chip: "text-skirmish bg-skirmish/12 border-skirmish/25", bar: "bg-skirmish", dot: "bg-skirmish", rank: 3 },
  SHOWDOWN: { label: "Showdown", chip: "text-prerift bg-prerift/12 border-prerift/25", bar: "bg-prerift", dot: "bg-prerift", rank: 4 },
  OPEN: { label: "Major Open", chip: "text-muted-foreground bg-muted border-border", bar: "bg-muted-foreground", dot: "bg-muted-foreground", rank: 5 },
};

const FLAGS: Record<string, string> = {
  USA: "🇺🇸", Canada: "🇨🇦", Mexico: "🇲🇽", "United Kingdom": "🇬🇧", Germany: "🇩🇪", France: "🇫🇷", Spain: "🇪🇸", Italy: "🇮🇹",
  Poland: "🇵🇱", Sweden: "🇸🇪", Netherlands: "🇳🇱", Hungary: "🇭🇺", Australia: "🇦🇺", "New Zealand": "🇳🇿", Singapore: "🇸🇬",
  China: "🇨🇳", Japan: "🇯🇵", Brazil: "🇧🇷", Belgium: "🇧🇪", Denmark: "🇩🇰",
};

type Region = "all" | "us" | "intl";
const LS_KEY = "charleston-rift:premier-filters";

const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const todayStr = () => new Date().toISOString().slice(0, 10);
const daysUntil = (d: string) => Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(todayStr() + "T12:00:00Z")) / 86400_000);

export default function PremierApp({ events: initial, updatedAt: initialUpdated }: { events: PremierEvent[]; updatedAt: string }) {
  const [events, setEvents] = useState(initial);
  const [updatedAt, setUpdatedAt] = useState(initialUpdated);
  const [region, setRegion] = useState<Region>("all");
  const [tiers, setTiers] = useState<PremierTier[]>([]);
  const [query, setQuery] = useState("");
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      if (s.region) setRegion(s.region);
      if (s.tiers) setTiers(s.tiers);
    } catch {}
    fetch("/api/premier.json", { cache: "no-store" })
      .then((r) => r.json())
      .then((r) => {
        if (Array.isArray(r.events) && r.events.length) setEvents(r.events);
        if (r.updatedAt) setUpdatedAt(r.updatedAt);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ region, tiers }));
    } catch {}
  }, [region, tiers]);

  const today = todayStr();
  const pool = useMemo(() => events.filter((e) => (showPast ? true : e.endDate >= today)), [events, showPast, today]);
  const counts = useMemo(() => {
    const m = new Map<PremierTier, number>();
    for (const e of pool) if (region === "all" || (region === "us") === !e.international) m.set(e.tier, (m.get(e.tier) ?? 0) + 1);
    return m;
  }, [pool, region]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool.filter((e) => {
      if (region === "us" && e.international) return false;
      if (region === "intl" && !e.international) return false;
      if (tiers.length && !tiers.includes(e.tier)) return false;
      if (q && !`${e.name} ${e.city} ${e.country} ${e.organizer ?? ""} ${e.venue ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [pool, region, tiers, query]);

  const grouped = useMemo(() => {
    const m = new Map<string, PremierEvent[]>();
    for (const e of list) {
      const k = e.startDate.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [list]);

  const usCount = pool.filter((e) => !e.international).length;
  const intlCount = pool.length - usCount;
  const filtersOn = tiers.length + (query ? 1 : 0) + (region !== "all" ? 1 : 0);

  return (
    <section className="min-w-0 space-y-6">
      <div className="relative z-20 space-y-3 rounded-xl border bg-card p-3 sm:sticky sm:top-[118px] lg:top-[76px] sm:before:pointer-events-none sm:before:absolute sm:before:inset-x-[-1px] sm:before:-top-[13px] sm:before:h-3 sm:before:bg-background sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex h-9 items-center rounded-lg bg-muted p-[3px] sm:inline-flex whitespace-nowrap">
            {(
              [
                ["all", "All", pool.length],
                ["us", "🇺🇸 US", usCount],
                ["intl", "Intl", intlCount],
              ] as const
            ).map(([v, label, n]) => (
              <button
                key={v}
                onClick={() => setRegion(v)}
                className={cn(
                  "inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition",
                  region === v ? "bg-background text-foreground shadow-sm dark:bg-card" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v === "intl" && <Globe2 className="size-3.5" />}
                {v === "all" ? <><span className="sm:hidden">All</span><span className="hidden sm:inline">Everywhere</span></> : v === "intl" ? <><span className="sm:hidden">Intl</span><span className="hidden sm:inline">International</span></> : label}
                <span className="text-xs tabular opacity-60">{n}</span>
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search city, country, organizer" className="h-9 pl-8" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(TIER_STYLE) as PremierTier[])
            .filter((t) => counts.get(t))
            .map((t) => {
              const s = TIER_STYLE[t];
              const on = tiers.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => setTiers(on ? tiers.filter((x) => x !== t) : [...tiers, t])}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition whitespace-nowrap",
                    on ? s.chip : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <span className={cn("size-1.5 rounded-full", s.dot)} />
                  {s.label}
                  <span className="tabular opacity-60">{counts.get(t)}</span>
                </button>
              );
            })}
          <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} className="accent-[var(--primary)]" />
            Show past
          </label>
          {filtersOn > 0 && (
            <button
              onClick={() => {
                setTiers([]);
                setQuery("");
                setRegion("all");
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap"
            >
              <X className="size-3" /> Clear
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground tabular">{list.length}</span> {showPast ? "" : "upcoming "}premier event
        {list.length === 1 ? "" : "s"} · updated {relative(updatedAt)}
      </p>

      {grouped.length === 0 && (
        <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">No events match these filters.</div>
      )}

      {grouped.map(([ym, items]) => (
        <div key={ym}>
          <h2 className="mb-4 flex items-center gap-3 text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
            {fmtDay(ym + "-15", { month: "long", year: "numeric" })}
            <span className="h-px flex-1 bg-border" />
          </h2>
          <div className="grid gap-3">
            {items.map((e) => (
              <PremierCard key={e.id} e={e} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/** `inSchedule`: shown inside the main schedule, which already has a day column, so the date block is dropped. */
export function PremierCard({ e, compact, inSchedule }: { e: PremierEvent; compact?: boolean; inSchedule?: boolean }) {
  const s = TIER_STYLE[e.tier];
  const today = todayStr();
  const past = e.endDate < today;
  const live = e.startDate <= today && e.endDate >= today;
  const until = daysUntil(e.startDate);
  const saleUntil = e.onSaleDate ? daysUntil(e.onSaleDate) : null;
  const sameMonth = e.startDate.slice(0, 7) === e.endDate.slice(0, 7);
  const dateLabel =
    e.startDate === e.endDate
      ? fmtDay(e.startDate, { month: "short", day: "numeric" })
      : sameMonth
        ? `${fmtDay(e.startDate, { month: "short", day: "numeric" })} to ${fmtDay(e.endDate, { day: "numeric" })}`
        : `${fmtDay(e.startDate, { month: "short", day: "numeric" })} to ${fmtDay(e.endDate, { month: "short", day: "numeric" })}`;

  return (
    <article className={cn("group relative overflow-hidden rounded-xl border bg-card/80 backdrop-blur transition hover:border-foreground/15 hover:bg-card", past && "opacity-60")}>
      <span className={cn("absolute inset-y-0 left-0 w-1", s.bar)} aria-hidden />
      <div
        className={cn(
          "grid gap-4 p-4 pl-5",
          inSchedule
            ? "lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center lg:gap-6"
            : !compact && "sm:grid-cols-[88px_minmax(0,1fr)] lg:grid-cols-[88px_minmax(0,1fr)_230px] lg:items-center lg:gap-6",
        )}
      >
        <div className={cn("flex items-baseline gap-2", !compact && "sm:flex-col sm:gap-0.5", inSchedule && "hidden")}>
          <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {fmtDay(e.startDate, { weekday: "short" })} · {fmtDay(e.startDate, { month: "short" })}
          </span>
          <span className={cn("leading-none font-semibold tracking-tight tabular", compact ? "order-first text-xl" : "order-first text-2xl sm:order-none")}>
            {fmtDay(e.startDate, { day: "numeric" })}
          </span>
          <span className={cn("text-xs whitespace-nowrap", compact ? "ml-auto" : "ml-auto sm:ml-0", live ? "font-semibold text-prerift" : until <= 21 && !past ? "text-primary" : "text-muted-foreground")}>
            {live ? "Live now" : past ? "Ended" : until === 0 ? "Today" : `in ${until} days`}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", s.chip)}>
              <Trophy className="size-3" />
              {s.label}
            </span>
            <span className="inline-flex h-6 items-center rounded-full border px-2.5 text-xs text-muted-foreground whitespace-nowrap">
              {FLAGS[e.country] ?? "🌐"} {e.international ? e.country : "US"}
            </span>
            {inSchedule && (live || until <= 21) && (
              <span className={cn("text-xs whitespace-nowrap", live ? "font-semibold text-prerift" : "text-primary")}>
                {live ? "Live now" : `${e.endDate > e.startDate ? "Starts " : ""}in ${until} days`}
              </span>
            )}
            {e.soldOut && (
              <span className="inline-flex h-6 items-center rounded-full bg-ticket/15 px-2.5 text-xs font-semibold text-ticket whitespace-nowrap">Sold out</span>
            )}
          </div>
          <h3 className={cn("mt-2 text-lg leading-snug font-semibold", compact ? "truncate" : "text-balance")} title={e.name}>
            <a href={premierHref(e)} style={{ viewTransitionName: `pr-${premierSlug(e)}` }} className="hover:text-primary hover:underline decoration-primary/40 underline-offset-4">
              {e.name}
            </a>
          </h3>
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{[e.city, e.venue].filter(Boolean).join(" · ")}</span>
          </p>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            <span className="tabular">{dateLabel}</span>
            {e.organizer && <span> · {e.organizer}</span>}
          </p>
          {e.description && !compact && (
            <div className="prose prose-sm mt-2 max-w-prose prose-rift">
              <p>{e.description}</p>
            </div>
          )}
        </div>

        <div className={cn("flex flex-col gap-2.5", !compact && !inSchedule && "sm:col-start-2 lg:col-start-auto")}>
          {e.onSaleDate && !past && (
            <div
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs",
                saleUntil !== null && saleUntil > 0 ? "border-ticket/30 bg-ticket/[0.06] text-ticket" : "text-muted-foreground",
              )}
            >
              <CalendarClock className="size-3.5 shrink-0" />
              {saleUntil !== null && saleUntil > 0
                ? `Badges on sale ${fmtDay(e.onSaleDate, { month: "short", day: "numeric" })}`
                : `Badges went on sale ${fmtDay(e.onSaleDate, { month: "short", day: "numeric" })}`}
            </div>
          )}
          {e.capacity != null && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="size-3.5" />
              <span className="tabular">
                <span className="font-medium text-foreground">{e.registered ?? 0}</span> / {e.capacity} registered
              </span>
            </div>
          )}
          <div className="flex gap-2">
            {e.ticketUrl && !past && (
              <a
                href={e.ticketUrl}
                target="_blank"
                rel="noopener"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 whitespace-nowrap"
              >
                <Ticket className="size-3.5" /> Badges
              </a>
            )}
            {e.url && (
              <a
                href={e.url}
                target="_blank"
                rel="noopener"
                className={cn(
                  "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition whitespace-nowrap",
                  e.ticketUrl && !past ? "border text-muted-foreground hover:bg-accent hover:text-foreground" : "bg-primary font-semibold text-primary-foreground hover:bg-primary/90",
                )}
              >
                Event info <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
          {!compact && <p className="text-[11px] text-muted-foreground/80">Source: {e.sources.join(" + ")}</p>}
        </div>
      </div>
    </article>
  );
}
