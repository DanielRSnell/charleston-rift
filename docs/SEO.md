# SEO notes

Keyword data: DataForSEO, Google US monthly search volume, pulled 2026-11-30. Local (Charleston, SC) volumes are
under 10 a month for almost everything, so the plan is to rank for the national phrase pattern plus the area, and
to own the long tail ("nexus night charleston", "riftbound summerville", store names).

## What people search

| Query | US / month | Page that targets it |
|---|---:|---|
| riftbound events / riftbound event | 27,100 each | `/` (home) |
| riftbound event locator | 6,600 | `/`, `/stores/` |
| riftbound near me | 3,600 | `/`, `/stores/` |
| riftbound store locator | 2,400 | `/stores/` |
| nexus night | 2,400 | `/nexus-night/` |
| riftbound tournament(s) | 1,900 | `/`, `/summoner-skirmish/` |
| riftbound regionals | 1,600 | `/regionals/` |
| riftbound events near me | 1,600 | `/` |
| riftbound nexus night(s) | 1,300 | `/nexus-night/` |
| riftbound stores | 1,300 | `/stores/` |
| riftbound prerelease | 880 | `/pre-rift/` (Pre-Rift is the prerelease) |
| riftbound regional qualifier | 590 | `/regionals/` |
| nexus night riftbound | 590 | `/nexus-night/` |
| riftbound vegas | 590 | `/premier/north-american-regional-championship-2026-12/` |
| riftbound summoner skirmish | 480 | `/summoner-skirmish/` |
| riftbound skirmish | 480 | `/summoner-skirmish/` |
| riftbound organized play | 480 | `/announcements/`, `/premier/` |
| riftbound showdown / showdown series | 390 each | `/showdowns/` |
| riftbound pre rift | 390 | `/pre-rift/` |
| riftbound regional qualifiers | 390 | `/regionals/` |
| riftbound locals | 320 | `/`, store pages |
| riftbound rq | 260 | `/regionals/` |
| riftbound worlds | 260 | `/worlds/` |
| nexus night packs / promos | 260 / 210 | `/nexus-night/` copy |
| riftbound regional qualifier schedule | 170 | `/regionals/` |
| riftbound regional championship | 140 | `/regional-championships/` |
| riftbound regional qualifier los angeles | 140 | premier event pages ("<tier> <city>" pattern) |
| where to play riftbound | 110 | `/stores/` |
| riftbound schedule | 90 | `/` |
| nexus night locator / finder | 90 / 50 | `/nexus-night/`, `/stores/` |

Seasonal: Pre-Rift and prerelease searches spike in the weeks before each set (1,900 in Oct 2026). Showdown searches
grew from about 10 to 1,000 a month over summer 2026.

## What ranks today (SERP for "riftbound nexus night near me", Charleston)

Individual event pages (playriftbound, the old UVS locator, store sites) and per-store pages like
"Store, City: Riftbound Events" with a sentence about the usual night. No site owns Charleston. Related searches
include "riftbound nexus night near charleston, sc" and "near mt pleasant, sc".

## What the site does

- Every page: title, description, canonical, Open Graph and Twitter tags, a generated 1200x630 card
  (`src/lib/og-cards.ts`, rendered by `src/pages/og/[...key].jpg.ts`), BreadcrumbList JSON-LD.
- `/events/<id>/`: one page per store event with `Event` JSON-LD (offers, capacity, place, geo). Titles follow
  "Nexus Night at Gonzo Collectibles, Charleston · Dec 1".
- `/stores/<slug>/`: `HobbyShop` JSON-LD with upcoming events; title "Store, City SC: Riftbound Nexus Night & Events".
- Landing pages for each event type and premier tier (`src/pages/[landing].astro`) with copy in `src/lib/seo.ts`.
- `/premier/<name>-<yyyy-mm>/`: one page per premier event with `Event` JSON-LD.
- `sitemap-index.xml` (via `@astrojs/sitemap`) and `robots.txt`.
- Internal links: card titles go to event/premier pages, store names to store pages, the footer links the landing pages.

## Needs doing at deploy

- Set `SITE_URL` as a Cloudflare **build** variable. Without it there are no canonical URLs, absolute og:image URLs
  or sitemap.
- Static pages only change on deploy. `.github/workflows/rebuild.yml` redeploys daily once the repo has
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and a `SITE_URL` variable. Until then, events listed after
  the last deploy redirect from `/events/<id>/` to playriftbound.
- Submit the sitemap in Google Search Console and Bing Webmaster Tools.
- Ask the stores to link their store page (best local signal we can get).
