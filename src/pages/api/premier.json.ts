import { data } from "@/lib/data";
import { upcomingPremier } from "@/lib/core/premier";
export const GET = () => Response.json({ updatedAt: data.meta.premierUpdatedAt, events: upcomingPremier(data.premier) });
