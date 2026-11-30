import type { APIContext } from "astro";
import { data } from "@/lib/data";
import { eventsIcs } from "@/lib/core/feeds";

export const getStaticPaths = () => data.stores.map((s) => ({ params: { slug: s.slug } }));
export const GET = ({ params }: APIContext) => {
  const store = data.stores.find((s) => s.slug === params.slug)!;
  const list = data.events.filter((e) => e.storeId === store.id);
  return new Response(eventsIcs(list, data.stores, `${store.name}: Riftbound events`), { headers: { "content-type": "text/calendar; charset=utf-8" } });
};
