# Expansion notes: nationwide, per-city and per-state

Status: notes only, nothing built yet. Charleston stays the "home edition" and works as it does today.

## 1. What the data looks like (measured 2026-11-30)

- The playriftbound.com search (`CompeteTournamentSearch`) seems to stop at about 100 miles. From Summerville,
  100, 250, 500 and 1000 miles all return the same 150 events. One 1800-mile search from Kansas returns 26.
- So "the whole country" is a grid of roughly 150 to 200 overlapping 100-mile circles, deduped by event id.
- Density varies a lot: 45 upcoming events within 50 mi of Summerville, 1,275 within 100 mi of Los Angeles
  (26 pages of 50). Rough national guess: 10k to 20k upcoming events, a few thousand stores. Measure before
  committing to a design.
- The search results already include coordinates and the formatted address. Event pages (HTML) are only needed for
  format, notes and store contact, so fetch them for new events only, or lazily when an event is opened.
- Premier events (`premier.ts`) are already nationwide. No change needed.

## 2. Data pipeline

| Piece | Today | Nationwide |
|---|---|---|
| Search | One point, 50 mi | A grid of points (precompute in `src/data/grid.json`), each searched with pagination |
| Runner | Worker cron, free plan (50 subrequests per run) | Workers paid plan ($5/mo) and a Queue: the cron enqueues grid cells, consumers fetch a few cells each. Or a GitHub Action every 15 to 30 min that writes to D1 |
| Storage | `src/data/*.json` plus KV snapshot | Cloudflare D1: `events`, `stores`, `cities`, with lat/lng columns and a bounding-box query, then exact distance in code |
| Event pages | Scraped for every event | Only new events, capped per run; backfill over several runs |
| Favicons | Downloaded at build into `public/favicons/` | Download on first sight into R2, serve from `/favicons/<slug>` |

API shape: `/api/events.json?lat=&lng=&r=50`, `/api/stores.json?lat=&lng=&r=`, `/api/where`, `/api/cities.json`.

Risks:
- At 200+ requests every refresh we're much more visible to Riot than one search. Spread the grid across runs,
  cache hard, send an honest User-Agent, and back off on errors.
- If the persisted query hash changes, everything goes stale at once. Add `/api/health` (last successful
  refresh per source) and alert on it.

## 3. Location on the site

1. First visit: `/api/where` answers from `request.cf` (city, regionCode, latitude, longitude, postalCode). Free,
   no permission prompt, the IP is never stored. Better: the Worker injects that guess into the HTML with
   HTMLRewriter, so the first paint is already filtered.
2. Save it in localStorage as `{ label, lat, lng, r, source: "ip" | "picked" | "gps" }`. A picked or GPS
   location is never overwritten by a later IP guess.
3. A visible bar: "Events near **Summerville, SC** · 50 mi · Change". IP guesses can be badly wrong on mobile
   data or VPNs, so the bar must always be visible.
4. Change: type a city or ZIP (match our `cities` table first, a small ZIP centroid file for the rest),
   "Use my location" (browser geolocation, only on click), and a radius picker (25, 50, 100 mi).
5. `?near=<city-slug>&r=` and `/<state>/<city>` pages override localStorage, so shared links show the same area
   to everyone. The city pages also help search engines.
6. Calendar and RSS subscriptions must carry the area in the URL (`/events.ics?near=summerville-sc&r=50`),
   because Google Calendar's servers fetch the feed, not the user.
7. Discord: `/subscribe` saves a location per channel (`/subscribe near:<city> radius:<mi>`), and the notifier
   filters per subscription.

## 4. Art for every major city, then every state

### Style rules (same as the Charleston art)

- Model: BFL `flux-2-max` via `~/Projects/Personal/riftbound-art/art/bfl.sh`, with
  `input_image` = the Baron Pit marker card (`baron-pit-marker-full-art-2x.png`) for style and
  `input_image_2` = our approved Charleston kaiju hero (`art-src/hero-kaiju-v1.png`), so the monster stays
  on-model across cities.
- Hand-made look: dark ink outlines, alcohol-marker coloring with visible streaks, watercolor washes past the
  lines, textured paper, funny.
- The monster: colossal purple armored void serpent-worm, spike crest, glowing green eyes, two ivory tusks.
  Always written as **NO arms, NO hands, NO legs, not holding anything**. Kaiju scale, bigger than the
  buildings, wrecking things in a cartoonish, no-one-gets-hurt way.
- Never put "League of Legends", "Riot", "Riftbound" or champion names (including "Baron Nashor") in prompts.
  Describe the creature instead.
- Always end with: "No text, no letters, no signs with words, no logos, no border, no frame, no card layout,
  no watermark."
- Composition: wide 1584x1184, monster center-right, keep the bottom-left calm (the hero copy sits there).

### Prompt template

Each city or state is one entry in `art-src/places.json`:

```json
{
  "slug": "chicago-il",
  "kind": "city",
  "scene": "the Chicago riverfront with the steel drawbridges, the river dyed green, and tall art-deco towers",
  "landmark": "it coils around a bascule bridge that is stuck halfway up",
  "locals": "a startled hot dog vendor, pigeons scattering, a tour boat backing away",
  "palette": "steel blue, brick red, river green",
  "caption": "Objective spawned on the Riverwalk. Nobody contested."
}
```

The script fills one shared prompt:

> A funny giant-monster movie moment in {scene}. The exact same purple monster as in the reference images
> [creature description, NO arms...] bursts out of a huge cracked pit of swirling glowing purple goo; {landmark}.
> {locals}. Palette leaning {palette}. [style block] [no-text block]

Write `scene` and `landmark` about real, recognizable places, but no trademarked logos or team mascots
(a mascot would be someone else's character).

### Pipeline (`scripts/art-places.ts`, to build)

1. Read `art-src/places.json`, skip slugs that already have an approved image.
2. Generate 2 candidates per place with different seeds into `art-src/places/<slug>-v<n>.png` (PNGs stay
   gitignored like today).
3. Build a contact sheet (`art-src/places/sheet-<batch>.png`) for a quick look at a batch of 12.
4. Approve by writing the chosen file into `art-src/places/approved.json`. Fix rejects with a
   `flux-pro-1.0-fill` mask, or regenerate, the same way the Charleston hero was fixed (arm, held cards).
5. Export `public/art/places/<slug>.webp` (1584 wide) and `<slug>-880.webp`, and log the cost per image.
6. Fallback order on a page: city art, then state art, then the Charleston hero.

Check every image for the usual problems: arms or claws, holding things, text or fake signs, the monster too
small, the composition crowding the bottom-left.

### Rollout and cost

- One `flux-2-max` image at this size cost 19 credits (about $0.19). Plan on 2 to 3 tries per place plus the
  occasional fill: roughly $0.50 to $0.75 per finished image.
- Phase 1: the top 25 metros by event count from the national data, not by population, so art goes where the
  players are. About $15 to $20.
- Phase 2: all 50 states plus DC, a statewide landmark or landscape scene each (state fair, coastline,
  mountains, capitol). About $30 to $40.
- Phase 3: the next 50 to 75 cities as event counts grow.
- Captions are hand-written per place, in the Charleston style ("Baron spawned on Rainbow Row. Nobody
  contested."). The captions are site copy, not prompts, so the creature's name is fine there.

## 5. Branding

- Keep "Charleston Rift" as the Charleston edition. For national, either a neutral umbrella name with
  "Charleston Rift" as one city, or keep the name and treat other cities as guests. Decide before building
  city pages, since it changes URLs and the Discord bot name.
- The hero swaps to the visitor's city art and city name; nav, footer and the premier art stay shared.

## 6. Suggested order

1. Grid scraper into D1, measure real national numbers.
2. Location-aware API, `/api/where`, `/api/health`.
3. Location bar, picker and localStorage on the schedule and store pages.
4. Area-aware calendar/RSS URLs and Discord subscriptions.
5. City and state pages, then art phases 1 to 3.
