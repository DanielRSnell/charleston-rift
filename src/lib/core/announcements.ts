// Announcement feeds (ticket drops, on-sale times, OP news). Same sources as riftbound-watch.
import type { Announcement } from "./types.ts";
import { decodeEntities, get, pool } from "./events.ts";

export const ANNOUNCEMENT_FEEDS = [
  { source: "@RiftboundOP", url: "https://www.teapawt.org/riftboundop/rss", home: "https://x.com/riftboundop" },
  { source: "@RiftboundReport", url: "https://www.teapawt.org/RiftboundReport/rss", home: "https://x.com/RiftboundReport" },
  { source: "Riftwatch", url: "https://riftwatch.gg/news/feed.xml", home: "https://riftwatch.gg/news/" },
];

const TICKET_RE =
  /on[\s-]?sale|\bbadges?\b|\btickets?\b|go(es)? live|\bwait\s?list|registration|\bregister\b|presale|priority (sale|registration|window)|sold out|eventbrite|tixr|swoogo/i;
// Riftwatch descriptions are whole articles, so only its headlines are checked for ticket words.
const TITLE_ONLY = new Set(["Riftwatch"]);

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  return m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim();
};
const toText = (s: string) =>
  decodeEntities(decodeEntities(s).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
const toXLink = (link: string) => link.replace(/^https?:\/\/(www\.)?teapawt\.org\//, "https://x.com/").split("#")[0];
// Links inside mirrored posts point at the mirror; send them to the real t.co / x.com targets.
const fixLinks = (s: string) =>
  s.replace(/https?:\/\/(www\.)?teapawt\.org\/t\.co\//g, "https://t.co/").replace(/https?:\/\/(www\.)?teapawt\.org\//g, "https://x.com/");

export async function fetchAnnouncements(): Promise<{ items: Announcement[]; errors: string[] }> {
  const errors: string[] = [];
  const lists = await pool(ANNOUNCEMENT_FEEDS, 3, async (feed) => {
    try {
      const res = await get(feed.url, {}, 2);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(([item]) => {
        let title = fixLinks(toText(tag(item, "title")));
        let text = fixLinks(toText(tag(item, "description")));
        // Mirrored X posts use the first ~100 characters of the post as the title: keep one copy.
        const repost = /^RT @\w+( \(by @\w+\))?:\s*/.exec(title);
        const stem = title.slice(repost?.[0].length ?? 0).replace(/(\.\.\.|…)$/, "").trim();
        if (text === title || (stem.length > 20 && text.startsWith(stem))) {
          const first = text.split("\n")[0]!;
          title = repost ? `Repost from ${repost[0].match(/^RT (@\w+)/)![1]}: ${first}` : first;
          text = text.slice(first.length).trim();
        }
        const link = toXLink(tag(item, "link"));
        const guid = tag(item, "guid") || link || title;
        const pub = Date.parse(tag(item, "pubDate"));
        const hay = TITLE_ONLY.has(feed.source) ? title : `${title} ${text}`;
        return {
          id: `${feed.source}:${guid}`,
          source: feed.source,
          sourceUrl: feed.home,
          title: title.replace(/^Pinned:\s*/i, ""),
          text: text.slice(0, 600),
          link,
          publishedAt: new Date(Number.isNaN(pub) ? Date.now() : pub).toISOString(),
          ticket: TICKET_RE.test(hay),
        } satisfies Announcement;
      });
    } catch (e) {
      errors.push(`${feed.source}: ${(e as Error).message}`);
      return [] as Announcement[];
    }
  });
  const seen = new Set<string>();
  const items = lists
    .flat()
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 150);
  return { items, errors };
}

/** Merge a fresh fetch into the stored list so items survive after they scroll off a source feed. */
export function mergeAnnouncements(stored: Announcement[], fresh: Announcement[], keep = 300): Announcement[] {
  const map = new Map(stored.map((a) => [a.id, a]));
  for (const a of fresh) map.set(a.id, a);
  return [...map.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, keep);
}
