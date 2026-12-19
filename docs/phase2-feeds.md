# Phase 2 – real affiliate feeds

Status (2026-12-18): **pipeline built and tested on synthetic sample feeds. No network account exists yet.** The live site keeps running on mock data until you complete the steps in "What you need to do".

## How it works

```
GitHub secret (feed URL with key)
        │  nightly 01:30 UTC, and on every push
        ▼
scripts/import-feeds.mjs ── fetch (gzip ok, 3 tries with back-off)
        │
        ▼
src/feed-import/adapters.js   Awin CSV / Impact JSON → one row per size variant
src/feed-import/normalize.js  color, category, department, size label, price → ONME vocabulary
src/feed-import/build.js      group sizes into items, drop what can't be used (with reasons),
        │                     decide which departments have enough items
        ▼
src/data/catalog.feed.json  (built in CI only, never committed)
        │
        ▼
vite build → GitHub Pages
```

- **Nothing is committed.** The feed URL lives only in a GitHub secret, and the built catalog exists only inside the CI run and the deployed site. The URL is never printed in logs.
- **A failing feed stops the deploy.** The last good site stays live, with its "checked at" date. This avoids replacing real data with mock data overnight.
- **Departments switch on separately.** A department (men / women / kids) is offered only when every one of the 5 categories has at least 3 items (`MIN_PER_CATEGORY` in `build.js`). Dresses and jumpsuits (`onepiece`) are optional and not counted, so a department is never dropped for lacking them. If none qualifies, the site stays on mock data.
- **Stock is per size, as of the feed's last update.** It is not live: the page says when it was checked and asks the user to check in the store before paying. Data older than 48 hours gets a warning (see "Alerts" below).
- **Sizes are not converted.** "UK 9" stays "UK 9". The profile size lists are grouped by system and built from the catalog. A user can save one label per system in each category (e.g. EU 44 and UK 9 for shoes). An item fits when any saved label has stock. This follows spec §03: no conversion without a size chart. Kids age labels are only rewritten to one spelling ("Age 3-4", "3-4 Years" → "3-4Y"), never converted to heights or another system.
- **Click-outs** use the network's tracking link plus a random click id: `clickref` for Awin, `subId1` for Impact. The id holds nothing personal. "We may earn a commission when you buy through these links" is shown next to the links.
- **Price:** when sizes differ in price, the highest is used, so a look never costs more than shown. The original price is the lowest across variants when all have a valid original price. Sale-only mode requires the original price to exceed the displayed current price.

### Alerts

Nobody watches the Actions tab, so the nightly run tells you (decision D43):

- **A failed scheduled run** (build or deploy failed; a cancelled run does not count) opens a GitHub issue titled "Feed import alert", labelled `feeds`, with the run link, date and job results. While that issue is open, later failures are added to it as comments. **Close it yourself** once the feed works again; it is never closed automatically.
- **Store warnings** go into the same issue even when the run succeeded. A store warns when its newest item data is more than 48 hours old (exactly 48 does not warn), when no item has a timestamp, or when its item count is more than 30% below the previous successful import (exactly 30% does not warn). The previous counts are kept in the Actions cache (`.feed-state/counts.json`); the first run, or a run after the cache was evicted, has nothing to compare with. Warnings never fail the import. They also show as annotations and in the job summary.
- The repository is public, so the issue contains only the run link, date, job results, store ids, counts and ages. Never logs or feed URLs.
- **To test it:** Actions → Deploy to GitHub Pages → Run workflow → tick `test_alert`. The build job fails on purpose and the alert issue appears (or gets a comment). Close it afterwards.

The alert job uses the built-in `GITHUB_TOKEN` with `issues: write` on that job only. No new secret is needed. Check Settings → Actions → General → Workflow permissions does not block it: job-level permissions apply even when the default is read-only.

### What gets dropped, and why

Every run prints a report like this (sample feeds shown):

```
✓ sample-awin: 187 rows → 48 items
    dropped 1: color not recognised
    dropped 3: category not used (swimwear, underwear, socks, playsuits…) or not recognised
    dropped 1: currency is not ILS
    dropped 1: missing or invalid price
    dropped 4: not a men, women or kids (2+) item (baby, maternity)
✓ sample-impact: 45 rows → 17 items
    dropped 1: size label not understood (no conversion without a size chart)
    dropped 3: not a men, women or kids (2+) item (baby, maternity)
```

| Reason | Rule |
|---|---|
| currency is not ILS | Only shekel prices are used. There is no FX guessing; a currency feed needs a separate decision. |
| missing or invalid price | Never treated as 0. |
| category not used | Swimwear, underwear, socks, nightwear (also "night dress" and "sleep dress"), playsuits, bodysuits, gift cards, beauty, or not recognised. A dress word that contradicts the rest of the row's text (a "Tops" row named "Sweater dress") is dropped too (decision D37). "Dress" followed by another word ("Dress chinos") describes that word: the row is read as that garment or, when the word is unknown, dropped. |
| not a men, women or kids (2+) item | Baby (newborn, infant, sizes in months, EU shoes below 24), toddler rows whose size does not show 2Y or older, maternity, or no department found (D40). Unisex goes to both adult departments; kids is one department. |
| color not recognised | Not in the 12-color list. Extend `COLOR_WORDS` in `normalize.js`. |
| size label not understood | E.g. a bare "9" for shoes when the store's `shoeSystem` is not set, or a bare "10" for a dress (UK, US and EU cannot be told apart). |
| stock status unknown | No `in_stock` and no `stock_quantity`. Spec §08: "unknown" is never shown as available. |
| missing https product link | No link means nowhere to buy. |

## What you need to do (accounts: only you can do this)

I have **not** signed up for anything. Each step needs your details, a website review or accepting terms.

1. **Join Awin as a publisher.** Use https://www.awin.com/ → "Join as a publisher". Give `https://elitiq-com.github.io/onme/` as the website and "content / comparison" as the promotion type. Awin may ask for a small refundable verification deposit; check the amount at sign-up.
2. **Apply to advertiser programmes** in the Awin dashboard. Start with stores that have an Israeli shekel storefront: ASOS (if its Israel programme is on Awin) and SHEIN. Approval can take days to weeks, and some programmes refuse new sites. Not tested.
3. **Create a feed** for each approved advertiser: Toolbox → Create-a-Feed (CSV). Include at least the columns listed in "Feed columns used" below, filtered to ILS if the advertiser has several currencies. Copy the download URL. **It contains your feed key: treat it like a password.**
4. **Fill in the store's shipping** in `feeds/sources.json`: `shippingMinor` (agorot), `freeShippingOverMinor` and `shippingCheckedAt`, copied from the store's Israel delivery page. Then set `enabled: true`. The importer refuses a store without shipping, because totals must include it.
5. **Add the URL as a secret.** Run this yourself so the key never passes through chat:
   ```bash
   gh secret set FEED_URL_ASOS_IL -R elitiq-com/onme
   ```
   It prompts for the value. Paste the URL there. Use `FEED_URL_SHEIN_IL` for SHEIN.
6. **Check the image and content rights** (issue #15). For each approved programme, read its image and content clauses (programme terms, the advertiser's page in the Awin dashboard, the publisher agreement). In the store’s entry in `feeds/sources.json`, set `imageRights` to `"allowed"` only if the programme permits displaying photos through the image URLs supplied in the feed (hot-linking). Set `"forbidden"` if the programme prohibits hot-linking. Record `imageRightsCheckedAt` and `imageRightsSource` for either decision. If permission is unclear, leave `imageRights` as `"unreviewed"` so the store uses placeholders. See "Image and content rights" below.
7. **Run it:** push the `sources.json` change, or run the workflow: `gh workflow run deploy.yml -R elitiq-com/onme`. The run log shows the import report and coverage table.
8. **Impact** (optional, once you join Impact.com and a brand approves you): put the brand's catalog ID in the `impact-store` entry in `feeds/sources.json`, fill in its shipping and set `enabled: true`. Then add your API credentials, which are in Impact → Settings → API:
   ```bash
   gh secret set IMPACT_ACCOUNT_SID -R elitiq-com/onme
   ```
   ```bash
   gh secret set IMPACT_AUTH_TOKEN -R elitiq-com/onme
   ```
   The paged download is written and tested against a simulated API, but not yet against the real one.

Adding another Awin store means a new entry in `sources.json`, a new secret and one more `env` line in `.github/workflows/deploy.yml`.

## Image and content rights

Feed images are hot-linked from the network or the store, and each programme's terms decide whether that is allowed. Nobody has read them yet, so **no store's photos are shown**: the importer uses `images/placeholders/<category>.svg` unless the store's entry in `feeds/sources.json` says otherwise (decision D46, extends D18).

| Field in `feeds/sources.json` | Meaning |
|---|---|
| `imageRights` | `"unreviewed"` (default), `"allowed"` or `"forbidden"`. Only `"allowed"` permits HTTPS photos for adult items. Kids items always use bundled placeholders (D40). A missing field counts as not allowed. |
| `imageRightsCheckedAt` | Date a person read the terms (`YYYY-MM-DD`), or `null`. |
| `imageRightsSource` | Link or clause reference to the programme terms, or `null`. |

An unreviewed or forbidden store still imports; it just gets placeholders. The import log says so: `images: placeholders (rights unreviewed)`. The two synthetic samples are set to `"allowed"` so `npm run feeds:sample` still renders real-image URLs.

| Store | Programme | Status | Checked at | Clause |
|---|---|---|---|---|
| ASOS (`asos-il`) | Awin | not reviewed yet | – | – |
| SHEIN (`shein-il`) | Awin | not reviewed yet | – | – |
| Impact store (`impact-store`) | Impact | not reviewed yet | – | – |

This is a legal judgement for the site owner. The code only records the answer; it does not decide it. The same read should cover content other than photos (product names, descriptions, brand logos) before launch.

## Try it locally without an account

```bash
npm run feeds:sample   # builds src/data/catalog.feed.json from synthetic samples
npm run dev            # the page now runs on the sample feed ("Synthetic sample feed…" notice)
npm run feeds:clear    # back to mock data
```

Regenerate the sample files with `node test/fixtures/feeds/make-samples.mjs`.

## Feed columns used

Checked against the networks' own pages on 2026-12-18. Each field is read from the first listed column that has a value (`src/feed-import/adapters.js`).

### Awin – Legacy CSV feed from Create-a-Feed

| ONME field | Awin column(s) | Notes |
|---|---|---|
| name | `product_name` | |
| category | `merchant_category`, then `merchant_product_category_path`, `category_name` | `category_name` is only filled in UK/US/CA/IE |
| department | `suitable_for` | Male / Female / Unisex → men / women; Boys / Girls / Kids → kids (D40). Baby and Maternity are dropped |
| color | `colour` | British spelling |
| size | `size` | Fashion column. Examples in Awin's docs: `ONE`, `11 (45)`, `O/S`, `8-10`. Kids age labels (`Age 3-4`, `3-4 Years`, `3-4 yrs`) become `3-4Y` |
| price | `search_price` (fallback `store_price`) | |
| original price | `rrp_price` (fallback `product_price_old`) | Optional |
| currency | `currency` | Only `ILS` is used |
| stock | `in_stock`, `stock_quantity`, `pre_order` | `in_stock`: 1/0, **blank = no stock**, other text = in stock. `pre_order` = not available now |
| stock per size | `size_stock_amount` (`S:0\|M:4`), `size_stock_status` (`XS:available\|S:…`) | Optional. If present, one row is split into one row per size |
| product link | `merchant_deep_link` | Not tracked |
| tracked link | `aw_deep_link` | `https://www.awin1.com/cread.php?awinmid=…&awinaffid=…&ued=…` – already carries your publisher tracking |
| image | `merchant_image_url`, `large_image`, `aw_image_url` | |
| checked at | `last_updated` | |
| brand | `brand_name` | |

- The **Legacy feed has no variant-group id**. `parent_product_id` means *bundled* products, so it is not used. Sizes are grouped by product name + colour. `item_group_id` exists only in Awin's "Enhanced" Google-format feeds; it is used if present.
- The fashion columns are documented without a prefix. Some guides show `Fashion:size` / `Fashion:suitable_for`, so those are accepted as a fallback. **Check the header row of your first real download.**
- **Download URL:** `https://productdata.awin.com/datafeed/download/apikey/<datafeed key>/fid/<feed id>/format/csv/…/compression/gzip/columns/…`. The datafeed key is the part after `apikey/`. It is not your Publisher API key. Gzip is handled automatically.
- **Click reference:** `&clickref=<id>` is inserted before `ued=` and nothing else in the link is touched. Awin passes only `clickref` (not `clickref2`–`6`) to the store, and shows it as `clickRef` in transaction reports.

Sources: Awin "Feed Column Descriptions" (PDF linked from the publisher guide); help.awin.com pages "Downloading feeds using Create-a-Feed", "Hosting feeds", "Enhanced feeds publisher FAQ", "Downloading a list of your product feeds" and "Click appends / dynamic parameters"; an archived copy of Awin's "Product Feed List Download" wiki page for the full URL pattern.

### Impact – Partner API v16 catalog items

| ONME field | Impact field | Notes |
|---|---|---|
| name | `Name` | |
| group (sizes) | `ItemGroupId`, then `ParentSku` | |
| category | `Category`, `SubCategory`, `OriginalFormatCategory` | |
| department | `Gender` + `AgeGroup` | Male / Female / Unisex. AgeGroup Kids → kids; Toddler → kids only in sizes from 2Y up; Newborn / Infant are dropped (D40) |
| color | `Colors` (array) | |
| size | `Size` | |
| price | `CurrentPrice` (fallback `OriginalPrice`) + `Currency` | |
| original price | `OriginalPrice` | Optional |
| stock | `StockAvailability` | `InStock` and `LimitedAvailability` = available. `OutOfStock`, `PreOrder` and `BackOrder` = not available |
| link | `Url` | Already the tracking URL for your partner account. `subId1=<id>` is appended |
| image | `ImageUrl` | |
| checked at | catalog `DateLastUpdated` | Items carry no update time |

- **API:** `GET https://api.impact.com/Mediapartners/{AccountSID}/Catalogs/{CatalogId}/Items` with Basic auth `AccountSID:AuthToken`. It pages with `Page` / `PageSize` and `@nextpageuri`, and **cannot page past 20,000 items**, so the importer stops there and warns.

Sources: integrations.impact.com Partner API reference (Catalogs, Items model, Pagination, Tracking links); help.impact.com "Sub ID and Shared ID parameters explained for partners"; the brand-side Catalog model for the `StockAvailability`, `Gender` and `AgeGroup` values.

### Not confirmed from official pages

- Whether a real Awin download's header uses `size` or `Fashion:size`. Both are accepted.
- Whether the full Awin URL path is unchanged on `productdata.awin.com` (only the prefix is confirmed). That gzip is the default is also unconfirmed. The importer handles both.
- Whether `clickref` must come before `ued=` (undocumented). It is placed before it to be safe.
- The partner-side values of Impact's `StockAvailability`, `Gender` and `AgeGroup`. These come from the brand-side schema, so unexpected values count as not available.
- Impact `/Items` default page size. The importer asks for 1,000 explicitly.

## Not done yet

- **Real-network test:** both adapters and the Impact download are built from the documentation and tested on synthetic data only. The first real import may need small mapping fixes. Its report lists every dropped row by reason.
- **Server-side click logging:** click ids go to the network only. Joining them to the network's sales report (spec "money path") needs a small backend or a weekly report import.
- **Re-check at click-out:** the spec wants a fresh stock check before the user leaves. Feeds cannot do that, so the page shows the "checked at" time instead.
- **Size charts:** profiles support multiple size systems per category. Brand-specific size charts and automatic conversions are still planned.
- **Image rights:** photos are off for every store until a person reads its programme's terms and records `imageRights` (see "Image and content rights"). Issue #15 stays open for that.
