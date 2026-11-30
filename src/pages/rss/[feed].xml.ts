import type { APIContext } from "astro";
import { data } from "@/lib/data";
import { announcementsRss, eventsRss, premierRss, typeSlug } from "@/lib/core/feeds";
import { upcomingPremier } from "@/lib/core/premier";

export function getStaticPaths() {
  const types = [...new Set(data.events.map((e) => typeSlug(e.type)))];
  return [...types, "announcements", "tickets", "premier"].map((feed) => ({ params: { feed } }));
}

export const GET = ({ params, site, url }: APIContext) => {
  const origin = (site ?? url).origin;
  const self = `${origin}/rss/${params.feed}.xml`;
  let body: string;
  if (params.feed === "premier") {
    body = premierRss(upcomingPremier(data.premier), { site: origin, self });
  } else if (params.feed === "announcements" || params.feed === "tickets") {
    body = announcementsRss(data.announcements, { site: origin, self, ticketsOnly: params.feed === "tickets" });
  } else {
    const list = data.events.filter((e) => typeSlug(e.type) === params.feed);
    const label = list[0]?.typeLabel ?? params.feed!;
    body = eventsRss(list, data.stores, { site: origin, self, tz: data.meta.timezone, title: `Charleston Rift: ${label} events`, description: `New ${label} events across the Charleston area.` });
  }
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
};
