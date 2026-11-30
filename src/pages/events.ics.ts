import { data } from "@/lib/data";
import { eventsIcs } from "@/lib/core/feeds";
export const GET = () => new Response(eventsIcs(data.events, data.stores), { headers: { "content-type": "text/calendar; charset=utf-8" } });
