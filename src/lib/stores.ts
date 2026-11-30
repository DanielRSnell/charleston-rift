import type { RbEvent } from "./core/types.ts";

/** Weekly Nexus Night pattern for a store: its most common weekday + time, up to two slots. */
export function weeklySlots(events: RbEvent[], storeId: string, tz: string) {
  const counts = new Map<string, number>();
  for (const e of events) {
    if (e.storeId !== storeId || e.type !== "NEXUS_NIGHT" || Date.parse(e.startsAt) < Date.now()) continue;
    const d = new Date(e.startsAt);
    const k = `${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(d)}s · ${new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d)}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 2);
}

export const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/** Feed paths for one store (served live by the Worker, with static fallbacks). */
export const storeFeeds = (slug: string) => ({
  ics: `/cal/store/${slug}.ics`,
  rss: `/rss/store/${slug}.xml`,
});
