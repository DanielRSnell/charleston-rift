import { data } from "@/lib/data";
import { premierIcs } from "@/lib/core/feeds";
import { upcomingPremier } from "@/lib/core/premier";
export const GET = () => new Response(premierIcs(upcomingPremier(data.premier)), { headers: { "content-type": "text/calendar; charset=utf-8" } });
