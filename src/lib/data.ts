// Build-time data, written by scripts/scrape.ts. The deployed Worker serves fresher copies at /api/*.
import events from "../data/events.json";
import stores from "../data/stores.json";
import announcements from "../data/announcements.json";
import meta from "../data/meta.json";
import windows from "../data/windows.json";
import premier from "../data/premier.json";
import type { Announcement, Meta, PremierEvent, RbEvent, RbStore } from "./core/types.ts";

export const data = {
  events: events as RbEvent[],
  stores: stores as RbStore[],
  announcements: announcements as Announcement[],
  meta: meta as Meta,
  premier: premier as PremierEvent[],
  windows: windows as { id: string; label: string; set: string; type: string; start: string; end: string; source: string }[],
};
