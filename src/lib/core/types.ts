export interface ScraperConfig {
  location: { name: string; latitude: number; longitude: number };
  radiusMiles: number;
  timezone: string;
  types: string[];
  monthsAhead: number;
  /** Recurring weekly types (Nexus Night) only look this many days ahead. */
  weeklyTypes?: string[];
  weeklyHorizonDays?: number;
}

export interface RbEvent {
  id: string;
  name: string;
  type: string;
  typeLabel: string;
  format: string;
  playerFormat: string | null;
  startsAt: string;
  storeId: string;
  city: string | null;
  state: string | null;
  address: string | null;
  mapsUrl: string | null;
  distanceMiles: number;
  fee: { amount: number; currency: string } | null;
  free: boolean;
  capacity: number | null;
  waitlist: number | null;
  registered: number;
  details: string[];
  description: string | null;
  url: string;
  source: "playriftbound" | "topdeck";
  firstSeen: string;
}

export interface RbStore {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceMiles: number;
  mapsUrl: string | null;
  website: string | null;
  social: string[];
  email: string | null;
  phone: string | null;
  favicon: string | null;
}

export interface Announcement {
  id: string;
  source: string;
  sourceUrl: string;
  title: string;
  text: string;
  link: string;
  publishedAt: string;
  ticket: boolean;
}

export interface Meta {
  generatedAt: string;
  eventsUpdatedAt: string;
  announcementsUpdatedAt: string;
  location: ScraperConfig["location"];
  radiusMiles: number;
  timezone: string;
  types: string[];
  premierUpdatedAt?: string;
}

export type PremierTier = "SHOWDOWN" | "REGIONAL" | "REGIONAL_CHAMPIONSHIP" | "CONTINENTAL" | "WORLDS" | "OPEN";

export interface PremierEvent {
  id: string;
  name: string;
  tier: PremierTier;
  startDate: string; // YYYY-MM-DD, local to the event
  endDate: string;
  venue: string | null;
  city: string;
  country: string;
  international: boolean;
  organizer: string | null;
  url: string | null; // event site / info page
  ticketUrl: string | null;
  onSaleDate: string | null; // YYYY-MM-DD
  soldOut: boolean;
  registered: number | null;
  capacity: number | null;
  description: string | null;
  sources: string[];
  sourceModified?: string; // riftboundop sitemap lastmod, to skip unchanged pages
  firstSeen: string;
}
