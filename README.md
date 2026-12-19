# ONME – outfit builder MVP

Pick a budget and colors. Use ⊘ next to a color to avoid it. ONME puts together a complete outfit in your saved sizes, within budget (shipping included): 5 pieces, or 4 when a dress or jumpsuit replaces top and bottom. Select "Sale items only" to require a confirmed discount on every piece. Discounted cards show the original price and saving. Save one exact label per size system in each category, such as EU 44 and UK 9 for shoes. If an item is sold out in all your saved sizes it is swapped automatically for the next-best item and the swap is explained.

**Data:** mock data by default (stores, products, prices and stock are invented). Phase 2 adds an importer for affiliate product feeds (Awin, Impact). It switches on once you join a network and add the feed URL as a GitHub secret; see `docs/phase2-feeds.md`. The app makes no network calls of its own and has no account or backend. Everything you enter stays in your browser's `localStorage`.

**Colors to avoid:** the ⊘ button next to a color in the picker keeps that color out of every look. The avoided color is shown struck through (and announced as "avoided" to screen readers). Avoided colors are saved with your preferences. A color cannot be both liked and avoided: marking one clears the other. If the avoided colors rule out every item in a category or every in-stock match for your colors and size, the app says so and offers to clear them (D33).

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
npm run looks:check  # release gate: 1,000 random outfit requests on the shipped catalog
```

`npm run looks:check` (`scripts/check-looks.mjs`) runs 1,000 seeded random outfit requests against the catalog being deployed. It uses `catalog.feed.json` if it lists at least one department and the mock catalog otherwise. Requests vary the department, sizes or guest mode, budget, outfit mode, colors and color mode. Pass `--seed N` or `--n N` after `npm run looks:check --` to change the seed or request count.

For every successful look and each alternative, the gate checks that the total including shipping matches the reported total and stays within budget, that each specified size is in stock, and that every item matches at least one selected color in "only" mode when colors are selected. Guest requests skip the size check. Individual requests may return no outfit. The gate exits with code 1 if any check fails or no request produces a look.

CI runs the gate before every deploy, including the nightly one, so a failure keeps the last good site live. `test/check-looks.test.js` tests the checker itself.

`test/feed-normalize.test.js` and `test/feed-import.test.js` cover the feed importer: CSV parsing, color, category (including dresses and jumpsuits, and "dress shirt" staying a shirt), department and size mapping, grouping, dropped rows and click-out links. `test/storage.test.js` covers saving and loading avoided colors (round-trip, older profiles without the field, no color both liked and avoided). `test/outfit-engine.test.js` covers exact budget, tight budget (including 150 random requests that must never exceed the budget), mixed EU and UK stock, missing size and automatic swap, the spec's XL / 46 / XXL / 44 acceptance case, re-validation after a stock or price change, no valid combination (budget, size, color), color filtering (including avoided colors, re-validation and explanations for exclusions), basic mode and "another look". The same file covers looks with a dress or jumpsuit: budget to the agora with shipping, swaps and re-validation, falling back to top + bottom, and "another look" between the two kinds. `test/i18n.test.js` checks that every category and the piece-count strings exist in Hebrew, English and Arabic. `test/ui-profile.test.js` covers what a kids profile may store and the size order in the profile form. Kids tests cover age labels, shoes, excluded baby and maternity rows, swaps and random budgets.

Run `npm run test:kids` with Chromium at `/usr/bin/chromium` or set `CHROME_PATH`. It renders a synthetic feed outfit, checks for third-party requests and the visual order of Arabic kids size labels at 375px and 1280px, then likes the look, deletes the profile and checks storage after reload. Kids feed images use bundled placeholders and saved kids looks omit sizes.

`test/store-groups.test.js` covers the per-store grouping of a look: one store, several stores, free shipping over the threshold, store totals equal to the look total, a distinct click id per link, and no links for mock stores.

`test/feed-health.test.js` covers the store warnings (48 hours, 30%, exact boundaries) and `test/feed-alert.test.js` the alert issue (create or comment, only safe text).

`test/gate-sample.test.js` checks that the same seed reproduces the draw and that each store contributes at most 30 distinct in-stock item and size pairs.

### Accessibility checks

Run the browser tests with the mock catalog and a local Chromium executable. Set `CHROME_PATH` to its path, for example `CHROME_PATH=/usr/bin/chromium npm run test:a11y`. The tests use Playwright for keyboard navigation and axe-core for automated WCAG 2.1 A/AA checks. They cover Hebrew, English and Arabic at 320 CSS pixels and budget correction as a desktop guest.

Also check speech manually with VoiceOver in Safari, once per language. Enable keyboard navigation and use a fresh browser profile. For English or Arabic, dismiss the initial dialog, switch languages and reopen My sizes.

1. Check that VoiceOver reads the profile title, field groups and labels in the selected language. Tab and Shift+Tab should wrap inside the dialog. Escape should return to My sizes.
2. Fill the example and save. Check the budget and color buttons. Each color should have a visible name, a spoken pressed state and a check mark when selected. Each ⊘ button should be read as "Avoid" plus the color with its pressed state, and an avoided color as "avoided".
3. Choose red only and build a look. Listen for the error, allow other colors and review the total and items. Try another look, simulate sold out and reset. Listen for the swap explanation and check that focus stays visible.
4. Save a look and open Saved. Remove it, check focus on Close and dismiss the dialog. Focus should return to Saved.

## Affiliate feeds (phase 2)

```bash
npm run feeds:sample   # build the catalog from synthetic sample feeds (no account needed)
npm run feeds:import   # real feeds: enabled sources in feeds/sources.json whose FEED_URL_* env var is set
npm run feeds:clear    # remove the feed catalog, back to mock data
npm run gate:sample -- --seed 42   # draw up to 30 in-stock item + size pairs per store offline
```

The nightly run opens a GitHub issue (label `feeds`) when it fails or a store's data is over 48 hours old or its item count drops by more than 30%; see "Alerts" in `docs/phase2-feeds.md`.

Full setup, including the steps that need your accounts, is in `docs/phase2-feeds.md`. See `docs/phase2-checks.md` for the manual store comparison and sign-off after running `gate:sample`.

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
  "category": "shoes",            // top | bottom | shoes | outerwear | accessory | onepiece (dress or jumpsuit)
  "department": "men",            // men | women | kids
  "merchantId": "urbano",         // must exist in "merchants"
  "originalPriceMinor": 49990,    // optional original price in agorot
  "priceMinor": 39890,            // agorot (₪398.90), integer > 0
  "currency": "ILS",
  "colors": ["black"],            // first = main color; see COLORS in src/outfit-engine/constants.js
  "fit": null,                    // slim | regular | relaxed | null
  "styles": ["business", "evening"],
  "sizes": { "43": 6, "44": 0 },  // size → stock; accessories use { "ONE": n }; kids: { "5-6Y": 4 }, shoes EU 24–38
  "image": "images/placeholders/shoes.svg",
  "sourceUrl": "https://example.com/urbano/p/m-shoes-01"
}
```

Stores (`merchants`) have `shippingMinor` and `freeShippingOverMinor`; shipping is added per store to the outfit total.

## Size charts

Size charts turn body measurements into a store's own size label. They live in `src/data/size-charts.json`, apart from `catalog.json` because `catalog:generate` overwrites that file. Run `npm run catalog:validate` after editing; it checks both files.

Keyed by `merchantId`, then department, then category (`top`, `bottom`, `outerwear`, `shoes`):

```json
{
  "linea": {
    "mock": true,                  // invented chart. A real chart has "source" (https URL) and "checkedAt" (YYYY-MM-DD) instead
    "men": {
      "top": [                     // rows ordered smallest size first
        { "label": "S", "chest": [88, 96] },
        { "label": "M", "chest": [96, 104] }
      ],
      "bottom": [{ "label": "46", "waist": [75, 80], "hips": [93, 98] }],
      "shoes":  [{ "label": "42", "foot": [26, 26.7] }]
    }
  }
}
```

- `label` is the exact size label in the catalog (never converted, D7 and D28).
- Ranges are `[min, max]` in cm, min inclusive and max exclusive, so `[88, 96]` then `[96, 104]` do not overlap. Ranges of one measurement must not overlap.
- Measurement per category: `chest` for `top` and `outerwear`, `waist` and/or `hips` for `bottom`, `foot` for `shoes`. If any row of a category gives a measurement, every row does.
- A store with no chart (or no chart for a department or category) is valid and gets no suggestion.
- The three charts shipped are marked `mock` and are invented, like the mock stores. They are not any real brand's chart. Real charts wait until a store is approved; each needs its `source` and `checkedAt`.

How it is used (`src/outfit-engine/size-charts.js`): `suggestSize(chart, department, category, body)` returns a label or `null`. It returns `null` with no chart, no measurement for that category, or a measurement outside every range; it never guesses or clamps. If waist and hips point to different rows it returns the larger size. In the profile form, each store with a chart shows its suggestion per category. A suggestion is applied only when the user presses its button, and only if that size select is empty. It is stored only when the profile is saved. The result card says "Size suggested from your measurements" only if the item’s store recommends the accepted size for the current saved measurements.

## Project layout

```
src/outfit-engine/   pure selection logic (no DOM): buildOutfit, revalidateOutfit, nextLook
src/feed-import/     pure feed importer: adapters (Awin, Impact), normalizers, item builder
src/data/            catalog.json (mock), size-charts.json (brand size charts), catalog.feed.json (built from feeds, not committed)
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

- Until a network account and feed secret exist, the site runs on the mock catalog (126 items: 96 for men and women, 30 for kids; 3 invented stores). Stock does not change by itself; use "simulate sold out" to see a swap.
- Sizes are matched by label only (exact size, never a neighbouring one). Adult body measurements only suggest sizes where a store has a size chart (see Size charts); today those charts are invented mock ones. Height, weight and inseam are stored but not used.
- Departments: men, women and kids (about ages 2–14, one department, age-label sizes such as `5-6Y`, EU kids shoes 24–38; D40). A kids profile stores only size labels, in this browser. Baby (0–24 months) and maternity are not offered. The privacy review for minors' data (#17) has not been done yet.
- A dress or jumpsuit replaces top + bottom (a look of 4 pieces, or 2 in basic mode), and the real piece count is shown (decisions D34–D37). Only the women's mock department has any. Playsuits and rompers are not imported, and a feed path that mixes them with jumpsuits ("Jumpsuits & Playsuits") is skipped whole, and a name such as "Sundress" counts as a dress only when the category path says dresses. A dress or jumpsuit has its own size in the profile; without one it shows as "size not verified".
- Occasion is a soft ranking signal (10 of 100 points, spec §04), so a casual item can still appear in a business look when it wins on color and price.
- One profile per browser; no sync between devices. Clearing browser data deletes it. Switching the profile to kids replaces the adult sizes in it.
- Images are tinted category silhouettes, not product photos.
- Hebrew, English and Arabic (RTL) are offered. The Arabic copy is a draft written without a native speaker and still needs a native-speaker review (D42). Items have only English and Hebrew names, so Arabic shows the English item name.
- "Go to store" links are not shown: the stores are fictional. The Zara link opens the Zara Israel home page for manual checks only. Zara Israel's terms allow linking only to the home page.
- Offline support (D44): a hand-written service worker (`public/sw.js`, filled at build time by `scripts/sw-plugin.mjs`) caches the app shell and the bundled catalog. The first visit still needs a connection, and so do images hosted by stores. Offline, a banner shows the time the prices are from; a new deploy shows a "new catalog available, reload" prompt. The worker is registered only in production builds, so `npm run dev` is unaffected; to try it, run `npm run build && npm run preview`.

## Docs

- `docs/requirements-summary.md`: what the three source files require, and where they conflict
- `docs/decisions.md`: defaults chosen where the spec was silent
- `docs/integration-feasibility.md`: official routes to real price / size / stock data (Zara/Inditex and others)
- `docs/3d-tryon-estimate.md`: 3D and virtual try-on options, timeline and costs (not part of the MVP)
- `docs/roadmap-and-costs.md`: timeline and expected costs per phase
- `docs/phase2-feeds.md`: how the feed import works and the sign-up steps
- `docs/phase2-checks.md` covers the manual gate check, result tables and sign-off
