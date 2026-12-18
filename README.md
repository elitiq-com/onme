# ONME – outfit builder MVP

Pick a budget and colors; ONME puts together a complete 5-piece outfit in your saved sizes, within budget (shipping included). If an item is sold out in your exact size it is swapped automatically for the next-best item and the swap is explained.

**Data:** mock data by default (stores, products, prices and stock are invented). Phase 2 adds an importer for affiliate product feeds (Awin, Impact). It switches on once you join a network and add the feed URL as a GitHub secret; see `docs/phase2-feeds.md`. The app makes no network calls of its own and has no account or backend. Everything you enter stays in your browser's `localStorage`.

## Run it locally

Needs Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build (static files in `dist/`):

```bash
npm run build
npm run preview    # serves dist/ locally
```

## Tests

```bash
npm test           # Vitest, engine unit tests
npm run looks:check  # release gate: 1,000 random looks on the shipped catalog
```

`npm run looks:check` (`scripts/check-looks.mjs`) builds 1,000 seeded random looks (department, sizes or guest mode, budget, mode, colors, only/prefer) on `catalog.feed.json` if present, else the mock catalog. It exits 1 if any look, or any alternative, is over budget with shipping included, has a size without stock, or has an item outside the chosen colors in "only" mode. Options: `--seed N`, `--n N`. CI runs it before every deploy, including the nightly one, so a failure keeps the last good site live. `test/check-looks.test.js` tests the checker itself.

`test/feed-normalize.test.js` and `test/feed-import.test.js` cover the feed importer: CSV parsing, color, category, department and size mapping, grouping, dropped rows and click-out links. `test/outfit-engine.test.js` covers exact budget, tight budget (including 150 random requests that must never exceed the budget), missing size and automatic swap, the spec's XL / 46 / XXL / 44 acceptance case, re-validation after a stock or price change, no valid combination (budget, size, color), color filtering, basic mode and "another look".

## Affiliate feeds (phase 2)

```bash
npm run feeds:sample   # build the catalog from synthetic sample feeds (no account needed)
npm run feeds:import   # real feeds: enabled sources in feeds/sources.json whose FEED_URL_* env var is set
npm run feeds:clear    # remove the feed catalog, back to mock data
```

Full setup, including the steps that need your accounts, is in `docs/phase2-feeds.md`.

## Update the mock catalog

The catalog is `src/data/catalog.json`. It is bundled into the app at build time.

- **Small edits:** edit the JSON directly, then run `npm run catalog:validate`.
- **Bigger changes:** edit the tables in `scripts/generate-catalog.mjs` and run `npm run catalog:generate` (deterministic, overwrites the JSON), then `npm run catalog:validate`.

Item shape:

```json
{
  "id": "m-shoes-01",
  "name": "Leather derby shoes",
  "nameHe": "נעלי דרבי מעור",
  "category": "shoes",            // top | bottom | shoes | outerwear | accessory
  "department": "men",            // men | women
  "merchantId": "urbano",         // must exist in "merchants"
  "priceMinor": 39890,            // agorot (₪398.90), integer > 0
  "currency": "ILS",
  "colors": ["black"],            // first = main color; see COLORS in src/outfit-engine/constants.js
  "fit": null,                    // slim | regular | relaxed | null
  "styles": ["business", "evening"],
  "sizes": { "43": 6, "44": 0 },  // size → stock; accessories use { "ONE": n }
  "image": "images/placeholders/shoes.svg",
  "sourceUrl": "https://example.com/urbano/p/m-shoes-01"
}
```

Stores (`merchants`) have `shippingMinor` and `freeShippingOverMinor`; shipping is added per store to the outfit total.

## Project layout

```
src/outfit-engine/   pure selection logic (no DOM): buildOutfit, revalidateOutfit, nextLook
src/feed-import/     pure feed importer: adapters (Awin, Impact), normalizers, item builder
src/data/            catalog.json (mock), catalog.feed.json (built from feeds, not committed)
feeds/sources.json   which store feeds to import, and each store's shipping rules
src/ui/              strings (he/en) and localStorage
src/main.js          the page
test/                Vitest tests
scripts/             catalog generator and validator
docs/                requirements, decisions, research, roadmap and costs
```

## Deploy (free static hosting, needs your account)

The build is plain static files with relative paths, so any static host works.

**GitHub Pages**
1. Create a new GitHub repository and push this folder as its root (branch `main`).
2. Repo → Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Push. `.github/workflows/deploy.yml` runs the tests, builds and publishes. The URL appears in the Actions run (`https://<user>.github.io/<repo>/`). Free for public repositories.

**Netlify / Cloudflare Pages** (no workflow needed): connect the repo, build command `npm run build`, output folder `dist`. Or drag the `dist/` folder into Netlify's "Deploy manually" page.

## Known limitations

- Until a network account and feed secret exist, the site runs on the mock catalog (90 items, 2 departments, 3 invented stores). Stock does not change by itself; use "simulate sold out" to see a swap.
- Sizes are matched by label only (exact size, never a neighbouring one). There are no brand size charts yet, so body measurements are stored but not used for size choice.
- Adults only (men / women). Kids and baby profiles from the prototype are deferred.
- No dresses or jumpsuits replacing top + bottom yet.
- Occasion is a soft ranking signal (10 of 100 points, spec §04), so a casual item can still appear in a business look when it wins on color and price.
- One profile per browser; no sync between devices. Clearing browser data deletes it.
- Images are tinted category silhouettes, not product photos. Feed photos stay off for every store until a person has read its programme's image terms and set `imageRights: "allowed"` in `feeds/sources.json` (D33, `docs/phase2-feeds.md`).
- Hebrew and English only; Arabic is planned.
- "Go to store" links are not shown: the stores are fictional. The Zara link opens the Zara Israel home page for manual checks only. Zara Israel's terms allow linking only to the home page.
- No service worker yet, so the app needs a connection on first load (it is installable via the web manifest in browsers that allow it).

## Docs

- `docs/requirements-summary.md`: what the three source files require, and where they conflict
- `docs/decisions.md`: defaults chosen where the spec was silent
- `docs/integration-feasibility.md`: official routes to real price / size / stock data (Zara/Inditex and others)
- `docs/3d-tryon-estimate.md`: 3D and virtual try-on options, timeline and costs (not part of the MVP)
- `docs/roadmap-and-costs.md`: timeline and expected costs per phase
- `docs/phase2-feeds.md`: how the feed import works and the sign-up steps
