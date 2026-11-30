import { data } from "@/lib/data";
export const GET = () => Response.json({ updatedAt: data.meta.eventsUpdatedAt, events: data.events });
