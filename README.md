# Charleston Rift

Riftbound store events (Nexus Night, Summoner Skirmish, Pre-Rift, Nexus Cup, Challenge Series) near Summerville, SC,
plus live Organized Play announcements and ticket alerts. Astro + React + Tailwind (shadcn styling),
deployed as a Cloudflare Worker with static assets.

## Local setup (new machine)

    git clone https://github.com/DanielRSnell/charleston-rift.git && cd charleston-rift
    pnpm install                 # Node >= 22.23.4 (see package.json engines)
    npx wrangler login           # needed for `pnpm deploy` and `wrangler dev`

Secrets live in `.dev.vars` (git-ignored, read by `pnpm scrape` and `pnpm discord:register`).
Copy it over from the old machine or recreate it with the keys listed under
"Deploy on Cloudflare" below (`TOPDECK_API_KEY`, `DISCORD_*`). Everything works without it;
TopDeck events and the Discord bot are just skipped.

The full-size art PNGs in `art-src/` are not in git either. Only the web copies in `public/art/` are,
so bring `art-src/*.png` over from a backup if you plan to re-export art.

## How data flows

- `scripts/scrape.ts` pulls events from the playriftbound.com event finder API, scrapes each event page
  (address, format, store contact), downloads store favicons into `public/favicons/`, fetches the
  announcement feeds, and writes `src/data/*.json`. The static site is built from these files.
- `worker/index.ts` serves the static build and answers `/api/*`, `/rss*` and `/events.ics` live.
  A cron runs every 5 minutes (announcements) and refreshes events at the top of each hour, storing
  results in KV. Pages fetch `/api/*` on load, so they show live data without a rebuild.
- Shared logic lives in `src/lib/core/` and runs in both Node and Workers.

## Config

- `scraper.config.json`: location, radius, event types, months ahead. Copied into the build.
- `store-overrides.json`: per-store fixes keyed by slug (for example a better website for favicons).
- `src/data/windows.json`: official play windows shown on the home page (edit by hand).

## Commands

    pnpm scrape                         # refresh src/data and favicons
    node scripts/scrape.ts --all-pages  # re-scrape every event page, not just new ones
    node scripts/scrape.ts --refresh-favicons
    pnpm dev                            # Astro dev server (static fallbacks for /api and feeds)
    pnpm build && npx wrangler dev --test-scheduled   # run the Worker locally
    pnpm deploy                         # scrape + build + wrangler deploy

## Endpoints

| Path | What |
|---|---|
| `/rss.xml`, `/rss/<type>.xml` | New events, all or per type (`summoner-skirmish`, `pre-rift`, `nexus-cup`, ...) |
| `/rss/announcements.xml`, `/rss/tickets.xml` | Announcements, or ticket posts only |
| `/events.ics` | Calendar subscription |
| `/api/events.json`, `/api/stores.json`, `/api/announcements.json`, `/api/meta.json` | JSON (CORS open) |

## If the event search breaks

The search uses Riot's persisted GraphQL query ID (`SEARCH_HASH` in `src/lib/core/events.ts`).
If Riot redeploys and the scrape fails with `PERSISTED_QUERY_NOT_IN_LIST`, open the event finder in
a browser and copy the new `sha256Hash` from the `/api/gql?operationName=CompeteTournamentSearch` request.

## Deploy on Cloudflare (Git integration)

1. Cloudflare dashboard: **Workers & Pages > Create > Import a repository**, pick this repo.
2. Worker name: `charleston-rift` (must match `name` in `wrangler.jsonc`).
3. Build settings:
   - Build command: `pnpm scrape && pnpm build` (refreshes data and favicons on every deploy; `pnpm build` alone also works)
   - Deploy command: `npx wrangler deploy`
4. The `RB` KV namespace has no id in `wrangler.jsonc`, so Cloudflare creates it on the first deploy.
5. The public URL (`https://riftboundevents.com`) is set in `astro.config.mjs` and `wrangler.jsonc`. Change both if the domain changes.
6. After the first deploy, under the Worker's **Settings > Variables and Secrets**:
   - `TOPDECK_API_KEY` (secret, optional): enables TopDeck events. Also add it as a **build** variable so the build-time scrape uses it.
   - `DISCORD_APP_ID`, `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN` (secrets, optional): the Discord bot. Then run
     `pnpm discord:register` locally and set the app's Interactions Endpoint URL to `https://riftboundevents.com/discord/interactions`.
   - `DISCORD_WEBHOOKS` (secret, optional): comma-separated webhook URLs that get every update.

The cron trigger (every 5 minutes) is in `wrangler.jsonc` and is set up by the deploy.

## SEO

Every page has its own title, description, Open Graph card (generated at build into `/og/`), and JSON-LD. There are pages per
event (`/events/<id>/`), per store, per event type (`/nexus-night/`, `/pre-rift/`, ...), per premier tier (`/showdowns/`,
`/regionals/`, ...) and per premier event. Keyword research and the page plan are in `docs/SEO.md`.
`.github/workflows/rebuild.yml` redeploys daily so new events get pages (needs Cloudflare secrets, see the file).

## Discord bot

Slash commands (`/next`, `/week`, `/premier`, `/tickets`, `/store`, `/subscribe`, `/unsubscribe`) are served by the Worker at
`/discord/interactions`. Subscriptions live in KV. See `worker/discord.ts` and `src/lib/core/discord-commands.ts`.

## Art

Illustrations are made with BFL FLUX (`flux-2-max`) in the style of the riftbound-art Baron Pit card. Prompts are in
`art-src/body-*.json`; the full-size PNGs are not committed, only the web copies in `public/art/`.

Unofficial fan site, not affiliated with or endorsed by Riot Games.
