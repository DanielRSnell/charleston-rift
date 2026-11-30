import { data } from "@/lib/data";
export const GET = () => Response.json({ updatedAt: data.meta.announcementsUpdatedAt, announcements: data.announcements });
