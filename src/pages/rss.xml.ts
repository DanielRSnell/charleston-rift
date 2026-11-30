import type { APIContext } from "astro";
import { data } from "@/lib/data";
import { eventsRss } from "@/lib/core/feeds";
export const GET = ({ site, url }: APIContext) => {
  const origin = (site ?? url).origin;
  return new Response(eventsRss(data.events, data.stores, { site: origin, self: `${origin}/rss.xml`, tz: data.meta.timezone }), {
    headers: { "content-type": "application/rss+xml; charset=utf-8" },
  });
};
