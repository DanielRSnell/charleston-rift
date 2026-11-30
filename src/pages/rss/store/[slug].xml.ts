import type { APIContext } from "astro";
import { data } from "@/lib/data";
import { eventsRss } from "@/lib/core/feeds";

export const getStaticPaths = () => data.stores.map((s) => ({ params: { slug: s.slug } }));
export const GET = ({ params, site, url }: APIContext) => {
  const origin = (site ?? url).origin;
  const store = data.stores.find((s) => s.slug === params.slug)!;
  const list = data.events.filter((e) => e.storeId === store.id);
  const body = eventsRss(list, data.stores, {
    site: `${origin}/stores/${store.slug}/`,
    self: `${origin}/rss/store/${store.slug}.xml`,
    tz: data.meta.timezone,
    title: `${store.name}: Riftbound events`,
    description: `New Riftbound events at ${store.name}, ${store.city}.`,
  });
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
};
