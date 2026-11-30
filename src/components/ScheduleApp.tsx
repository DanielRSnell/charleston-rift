import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Globe2, List, RefreshCw, Search, Trophy, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { dayKey, relative, timeOf, typeStyle } from "@/lib/ui";
import type { Meta, PremierEvent, PremierTier, RbEvent, RbStore } from "@/lib/core/types";
import { EventCard } from "./EventCard";
import { StoreAvatar } from "./StoreAvatar";
import { PremierCard, TIER_STYLE } from "./PremierApp";

interface Props {
  events: RbEvent[];
  stores: RbStore[];
  premier: PremierEvent[];
  meta: Meta;
  region: string;
  /** Rendered beside the list on wide screens (and above it on small ones). Passed from Astro as slot="sidebar". */
  sidebar?: React.ReactNode;
  /** Store page mode: only this store's events, no premier or store filters, filters not remembered. */
  lockStoreId?: string;
  /** Event type page mode: only this type, no premier or type filters, filters not remembered. */
  lockType?: string;
  initialView?: View;
}

type View = "list" | "calendar";
type Region = "all" | "us" | "intl";
type Item = { kind: "local"; day: string; sort: string; e: RbEvent } | { kind: "premier"; day: string; sort: string; p: PremierEvent };

const LS_KEY = "charleston-rift:filters";
const LOCAL_ORDER = ["NEXUS_NIGHT", "SUMMONER_SKIRMISH", "PRE_RIFT", "NEXUS_CUP", "CHALLENGE_SERIES", "TOPDECK_EVENT"];
const TIER_ORDER: PremierTier[] = ["SHOWDOWN", "REGIONAL", "REGIONAL_CHAMPIONSHIP", "CONTINENTAL", "WORLDS", "OPEN"];
const TIER_SHORT: Record<PremierTier, string> = {
  SHOWDOWN: "Showdowns",
  REGIONAL: "Regionals / RQ",
  REGIONAL_CHAMPIONSHIP: "Championships",
  CONTINENTAL: "Continentals",
  WORLDS: "Worlds",
  OPEN: "Major Opens",
};

const chipBase = "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition";
const chipOff = "text-muted-foreground hover:bg-accent hover:text-foreground";

export default function ScheduleApp(props: Props) {
  const tz = props.meta.timezone;
  const [events, setEvents] = useState(props.events);
  const [stores, setStores] = useState(props.stores);
  const [premier, setPremier] = useState(props.premier);
  const [updatedAt, setUpdatedAt] = useState(props.meta.eventsUpdatedAt);
  const [refreshing, setRefreshing] = useState(false);
  const [types, setTypes] = useState<string[]>([]);
  const [tiers, setTiers] = useState<PremierTier[]>([]);
  const [region, setRegion] = useState<Region>("all");
  const [storeIds, setStoreIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [view, setView] = useState<View>(props.initialView ?? "list");
  const persist = !props.lockStoreId && !props.lockType;
  const locked = !!props.lockStoreId || !!props.lockType;
  const [now, setNow] = useState(() => Date.now());
  // The sidebar sticks just under the sticky toolbar, so track the toolbar's height.
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarH, setToolbarH] = useState(200);
  useEffect(() => {
    const el = toolbarRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setToolbarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Restore per-viewer filters.
  useEffect(() => {
    if (!persist) return;
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      if (s.types) setTypes(s.types);
      if (s.tiers) setTiers(s.tiers);
      if (s.region) setRegion(s.region);
      if (s.storeIds) setStoreIds(s.storeIds);
      if (s.view) setView(s.view);
      if (s.freeOnly) setFreeOnly(s.freeOnly);
    } catch {}
  }, []);
  useEffect(() => {
    if (!persist) return;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ types, tiers, region, storeIds, view, freeOnly }));
    } catch {}
  }, [types, tiers, region, storeIds, view, freeOnly]);

  // Live data from the Worker (refreshed there on a schedule); re-fetched every 5 minutes while open.
  async function refresh() {
    setRefreshing(true);
    try {
      const [ev, st, pr] = await Promise.all([
        fetch("/api/events.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/stores.json", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/premier.json", { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (Array.isArray(ev.events)) setEvents(ev.events);
      if (Array.isArray(st.stores)) setStores(st.stores);
      if (Array.isArray(pr.events) && pr.events.length) setPremier(pr.events);
      if (ev.updatedAt) setUpdatedAt(ev.updatedAt);
    } catch {
    } finally {
      setRefreshing(false);
      setNow(Date.now());
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 5 * 60_000);
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearInterval(id);
      clearInterval(tick);
    };
  }, []);

  const isNew = useMemo(() => {
    const baseline = events.reduce((m, e) => (e.firstSeen < m ? e.firstSeen : m), events[0]?.firstSeen ?? "");
    const cutoff = Date.parse(baseline) + 3600_000;
    return (e: RbEvent) => Date.parse(e.firstSeen) > cutoff && now - Date.parse(e.firstSeen) < 3 * 86400_000;
  }, [events, now]);
  const storeById = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores]);
  const today = dayKey(new Date(now).toISOString(), tz);

  const upcoming = useMemo(
    () =>
      events.filter(
        (e) =>
          Date.parse(e.startsAt) > now - 4 * 3600_000 &&
          (!props.lockStoreId || e.storeId === props.lockStoreId) &&
          (!props.lockType || e.type === props.lockType),
      ),
    [events, now, props.lockStoreId, props.lockType],
  );
  const upcomingPremier = useMemo(() => premier.filter((p) => p.endDate >= today), [premier, today]);
  const inRegion = (p: PremierEvent) => region === "all" || (region === "us" ? !p.international : p.international);

  const typeCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of upcoming) m.set(e.type, (m.get(e.type) ?? 0) + 1);
    return m;
  }, [upcoming]);
  const tierCounts = useMemo(() => {
    const m = new Map<PremierTier, number>();
    for (const p of upcomingPremier) if (inRegion(p)) m.set(p.tier, (m.get(p.tier) ?? 0) + 1);
    return m;
  }, [upcomingPremier, region]);

  // Nothing selected: store events only. Premier chips add premier events; picking only premier chips
  // shows only premier events, so "Showdowns" on its own means just Showdowns.
  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase();
    const showLocal = types.length > 0 || tiers.length === 0;
    const out: Item[] = [];
    if (showLocal) {
      for (const e of upcoming) {
        if (types.length && !types.includes(e.type)) continue;
        if (storeIds.length && !storeIds.includes(e.storeId)) continue;
        if (freeOnly && !e.free) continue;
        if (q && !`${e.name} ${e.typeLabel} ${e.format} ${e.city} ${storeById.get(e.storeId)?.name ?? ""}`.toLowerCase().includes(q)) continue;
        out.push({ kind: "local", day: dayKey(e.startsAt, tz), sort: e.startsAt, e });
      }
    }
    for (const p of upcomingPremier) {
      if (!tiers.includes(p.tier) || !inRegion(p)) continue;
      if (q && !`${p.name} ${p.city} ${p.country} ${p.organizer ?? ""} ${p.venue ?? ""}`.toLowerCase().includes(q)) continue;
      const day = p.startDate < today ? today : p.startDate; // a multi-day event already underway lists under today
      out.push({ kind: "premier", day, sort: day + "T00:00", p });
    }
    return out.sort((a, b) => a.sort.localeCompare(b.sort));
  }, [upcoming, upcomingPremier, types, tiers, region, storeIds, freeOnly, query, storeById, tz, today]);

  const toggle = <T extends string>(list: T[], set: (v: T[]) => void, v: T) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const activeFilters = types.length + tiers.length + storeIds.length + (freeOnly ? 1 : 0) + (query ? 1 : 0);
  const allTiers = TIER_ORDER.filter((t) => tierCounts.get(t));
  const allTiersOn = allTiers.length > 0 && allTiers.every((t) => tiers.includes(t));
  const localCount = items.filter((i) => i.kind === "local").length;
  const premierCount = items.length - localCount;

  return (
    <section className="min-w-0 space-y-5">
      {/* Toolbar */}
      <div ref={toolbarRef} className="relative z-20 -mx-4 space-y-3 border-b bg-background/80 px-4 py-3 backdrop-blur-xl sm:sticky sm:top-[118px] sm:mx-0 sm:rounded-xl sm:border sm:bg-card sm:px-4 sm:before:pointer-events-none sm:before:absolute sm:before:inset-x-[-1px] sm:before:-top-[13px] sm:before:h-3 sm:before:bg-background lg:top-[76px]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events, stores, cities" className="h-9 pl-8" />
          </div>
          <div className="flex items-center gap-2 [&>*:first-child]:flex-1 sm:[&>*:first-child]:flex-none">
            <Segmented
              value={view}
              onChange={(v) => setView(v as View)}
              options={[
                { value: "list", label: "List", icon: <List className="size-3.5" /> },
                { value: "calendar", label: "Calendar", icon: <CalendarDays className="size-3.5" /> },
              ]}
            />
            <button
              onClick={refresh}
              title={`Updated ${relative(updatedAt, now)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs whitespace-nowrap text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-prerift opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-prerift" />
              </span>
              <span className="hidden sm:inline">Live · {relative(updatedAt, now)}</span>
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
            </button>
          </div>
        </div>

        {/* Store events */}
        <FilterRow label="Local">
          {!props.lockType && [...typeCounts.entries()].sort((a, b) => LOCAL_ORDER.indexOf(a[0]) - LOCAL_ORDER.indexOf(b[0])).map(([t, n]) => {
            const s = typeStyle(t);
            return (
              <button key={t} onClick={() => toggle(types, setTypes, t)} className={cn(chipBase, types.includes(t) ? s.chip : chipOff)}>
                <span className={cn("size-1.5 rounded-full", s.dot)} />
                {s.label}
                <span className="tabular opacity-60">{n}</span>
              </button>
            );
          })}
          <button onClick={() => setFreeOnly(!freeOnly)} className={cn(chipBase, freeOnly ? "border-prerift/30 bg-prerift/12 text-prerift" : chipOff)}>
            Free entry
          </button>
        </FilterRow>

        {/* Premier events */}
        {!locked && (
        <FilterRow label="Premier">
          <button
            onClick={() => setTiers(allTiersOn ? [] : allTiers)}
            className={cn(chipBase, allTiersOn ? "border-primary/40 bg-primary/12 text-primary" : chipOff)}
          >
            <Trophy className="size-3" /> All
          </button>
          {allTiers.map((t) => {
            const s = TIER_STYLE[t];
            return (
              <button key={t} onClick={() => toggle(tiers, setTiers, t)} className={cn(chipBase, tiers.includes(t) ? s.chip : chipOff)}>
                <span className={cn("size-1.5 rounded-full", s.dot)} />
                {TIER_SHORT[t]}
                <span className="tabular opacity-60">{tierCounts.get(t)}</span>
              </button>
            );
          })}
          <div className="inline-flex h-7 items-center rounded-full border p-0.5 text-xs whitespace-nowrap">
            {(
              [
                ["us", "🇺🇸 US"],
                ["all", "All"],
                ["intl", "Intl"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setRegion(v)}
                className={cn(
                  "inline-flex h-full items-center gap-1 rounded-full px-2.5 font-medium transition",
                  region === v ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v === "intl" && <Globe2 className="size-3" />}
                {label}
              </button>
            ))}
          </div>
        </FilterRow>
        )}

        {!props.lockStoreId && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [mask-image:linear-gradient(to_right,black_calc(100%-48px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {stores.map((s) => {
            const on = storeIds.includes(s.id);
            const n = upcoming.filter((e) => e.storeId === s.id).length;
            return (
              <button
                key={s.id}
                onClick={() => toggle(storeIds, setStoreIds, s.id)}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border py-1 pr-2.5 pl-1 text-xs whitespace-nowrap transition",
                  on ? "border-primary/40 bg-primary/10 text-foreground" : chipOff,
                )}
              >
                <StoreAvatar store={s} size={22} className="rounded-md p-0.5" />
                <span className="max-w-40 truncate font-medium">{s.name}</span>
                <span className="tabular opacity-60">{n}</span>
              </button>
            );
          })}
        </div>
        )}
      </div>

      <div className={cn("grid min-w-0 gap-8", props.sidebar && "xl:grid-cols-[minmax(0,1fr)_360px]")}>
      <div className="min-w-0 space-y-5">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <p className="min-w-0 truncate">
          <span className="font-medium text-foreground tabular">{localCount}</span> store event{localCount === 1 ? "" : "s"}
          {premierCount > 0 && (
            <>
              {" · "}
              <span className="font-medium text-foreground tabular">{premierCount}</span> premier
            </>
          )}
          <span className="hidden text-muted-foreground/70 sm:inline"> · Eastern time</span>
        </p>
        {activeFilters > 0 && (
          <button
            onClick={() => {
              setTypes([]);
              setTiers([]);
              setStoreIds([]);
              setFreeOnly(false);
              setQuery("");
            }}
            className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-xs whitespace-nowrap hover:text-foreground"
          >
            <X className="size-3" /> Clear filters
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">No events match these filters.</div>
      ) : view === "list" ? (
        <ListView items={items} storeById={storeById} tz={tz} today={today} isNew={isNew} />
      ) : (
        <CalendarView items={items} storeById={storeById} tz={tz} today={today} isNew={isNew} byType={!!props.lockStoreId} />
      )}
      </div>
      {props.sidebar && (
        <aside className="min-w-0 xl:sticky xl:self-start" style={{ top: 76 + toolbarH + 16 }}>
          {props.sidebar}
        </aside>
      )}
      </div>
    </section>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-1.5 w-[60px] shrink-0 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground/80 uppercase">{label}</span>
      <div className="-my-1 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-1 [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:[mask-image:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
    </div>
  );
}

function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; icon?: React.ReactNode }[];
}) {
  return (
    <div className="inline-flex h-8 items-center rounded-lg bg-muted p-[3px] whitespace-nowrap">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition",
            value === o.value ? "bg-background text-foreground shadow-sm dark:bg-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const dayDate = (day: string) => new Date(day + "T12:00:00Z");
const dayFmt = (day: string, o: Intl.DateTimeFormatOptions) => dayDate(day).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });

function ItemCard({ item, storeById, tz, isNew }: { item: Item; storeById: Map<string, RbStore>; tz: string; isNew: (e: RbEvent) => boolean }) {
  return item.kind === "local" ? (
    <EventCard event={item.e} store={storeById.get(item.e.storeId)} tz={tz} isNew={isNew(item.e)} />
  ) : (
    <PremierCard e={item.p} inSchedule />
  );
}

function ListView({
  items,
  storeById,
  tz,
  today,
  isNew,
}: {
  items: Item[];
  storeById: Map<string, RbStore>;
  tz: string;
  today: string;
  isNew: (e: RbEvent) => boolean;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const it of items) m.set(it.day, [...(m.get(it.day) ?? []), it]);
    return [...m.entries()];
  }, [items]);

  let lastMonth = "";
  return (
    <div className="space-y-6">
      {groups.map(([day, list]) => {
        const month = dayFmt(day, { month: "long", year: "numeric" });
        const showMonth = month !== lastMonth;
        lastMonth = month;
        const until = Math.round((dayDate(day).getTime() - dayDate(today).getTime()) / 86400_000);
        return (
          <div key={day}>
            {showMonth && (
              <h2 className="mb-4 flex items-center gap-3 text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                {month}
                <span className="h-px flex-1 bg-border" />
              </h2>
            )}
            <div className="grid gap-3 md:grid-cols-[104px_minmax(0,1fr)]">
              <div className="flex items-baseline gap-2 md:flex-col md:gap-0">
                <span className="text-3xl font-semibold tracking-tight tabular">{dayFmt(day, { day: "numeric" })}</span>
                <span className="text-sm font-medium">{dayFmt(day, { weekday: "long" })}</span>
                <span className={cn("text-xs", until <= 7 ? "text-primary" : "text-muted-foreground")}>
                  {until === 0 ? "Today" : until === 1 ? "Tomorrow" : `in ${until} days`}
                </span>
              </div>
              <div className="grid gap-3">
                {list.map((it) => (
                  <ItemCard key={it.kind === "local" ? it.e.id : it.p.id} item={it} storeById={storeById} tz={tz} isNew={isNew} />
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({
  items,
  storeById,
  tz,
  today,
  isNew,
  byType,
}: {
  items: Item[];
  storeById: Map<string, RbStore>;
  tz: string;
  today: string;
  isNew: (e: RbEvent) => boolean;
  /** Label calendar chips with the event type instead of the store (store pages). */
  byType?: boolean;
}) {
  // Premier events span several days: put them on every day of their range.
  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>();
    const add = (d: string, it: Item) => map.set(d, [...(map.get(d) ?? []), it]);
    for (const it of items) {
      if (it.kind === "local") add(it.day, it);
      else
        for (let d = it.p.startDate; d <= it.p.endDate; d = new Date(Date.parse(d + "T12:00:00Z") + 86400_000).toISOString().slice(0, 10))
          add(d, it);
    }
    return map;
  }, [items]);

  const months = useMemo(() => {
    const set = new Set([...byDay.keys()].filter((d) => d >= today.slice(0, 7)).map((d) => d.slice(0, 7)));
    set.add(today.slice(0, 7));
    return [...set].sort();
  }, [byDay, today]);
  const [idx, setIdx] = useState(() => Math.max(0, months.indexOf(items[0]?.day.slice(0, 7) ?? "")));
  const [selected, setSelected] = useState<string | null>(null);
  const ym = months[Math.min(idx, months.length - 1)]!;
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysIn }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  const selectedItems = selected ? byDay.get(selected) ?? [] : [];

  const chipFor = (it: Item) => {
    if (it.kind === "local") {
      const s = typeStyle(it.e.type);
      const who = byType ? s.label : (storeById.get(it.e.storeId)?.name.split(/\s/)[0] ?? "");
      return { cls: s.chip, dot: s.dot, label: `${timeOf(it.e.startsAt, tz).replace(":00", "")} ${who}` };
    }
    const s = TIER_STYLE[it.p.tier];
    return { cls: s.chip, dot: s.dot, label: `🏆 ${it.p.city.split(",")[0]}` };
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">{dayFmt(`${ym}-15`, { month: "long", year: "numeric" })}</h2>
        <div className="flex gap-1">
          <button
            disabled={idx === 0}
            onClick={() => setIdx(idx - 1)}
            className="inline-flex size-8 items-center justify-center rounded-lg border transition hover:bg-accent disabled:opacity-40"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            disabled={idx >= months.length - 1}
            onClick={() => setIdx(idx + 1)}
            className="inline-flex size-8 items-center justify-center rounded-lg border transition hover:bg-accent disabled:opacity-40"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card/70">
        <div className="grid grid-cols-7 border-b text-center text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const list = d ? byDay.get(d) ?? [] : [];
            const past = d !== null && d < today;
            return (
              <button
                key={i}
                disabled={!d || !list.length}
                onClick={() => setSelected(d === selected ? null : d)}
                className={cn(
                  "relative flex min-h-20 flex-col items-stretch justify-start border-r border-b p-1.5 text-left transition sm:min-h-28 sm:p-2 [&:nth-child(7n)]:border-r-0",
                  !d && "bg-muted/30",
                  past && "opacity-45",
                  list.length > 0 && "hover:bg-accent/60",
                  d !== null && d === selected && "bg-primary/10 ring-1 ring-primary/40 ring-inset",
                )}
              >
                {d && (
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center self-start rounded-full text-xs whitespace-nowrap tabular",
                      d === today ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                )}
                <div className="mt-1 hidden space-y-1 sm:block">
                  {list.slice(0, 3).map((it) => {
                    const c = chipFor(it);
                    return (
                      <div key={it.kind === "local" ? it.e.id : it.p.id} className={cn("truncate rounded border px-1.5 py-0.5 text-[10px] leading-tight", c.cls)}>
                        {c.label}
                      </div>
                    );
                  })}
                  {list.length > 3 && <div className="px-1 text-[10px] text-muted-foreground">+{list.length - 3} more</div>}
                </div>
                <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                  {list.map((it) => (
                    <span key={it.kind === "local" ? it.e.id : it.p.id} className={cn("size-1.5 rounded-full", chipFor(it).dot)} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {selected ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">{dayFmt(selected, { weekday: "long", month: "long", day: "numeric" })}</h3>
          <div className="grid gap-3">
            {selectedItems.map((it) => (
              <ItemCard key={it.kind === "local" ? it.e.id : it.p.id} item={it} storeById={storeById} tz={tz} isNew={isNew} />
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Select a day to see its events.</p>
      )}
    </div>
  );
}
