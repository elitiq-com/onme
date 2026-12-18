# Phase 2 gate: check 30 variants per store by hand

Spec §00 / §12 gate (issue #13). For each live store, 30 random item + size pairs from the live catalog are compared with the store's own page. This file holds the how-to, the result tables and the sign-off.

**Status: NOT DONE.** No live store feed exists yet (every source in `feeds/sources.json` is `enabled: false`; see `docs/phase2-feeds.md` and issues #1 to #4). The tooling is ready. Nothing below is a gate result until a person has filled in the tables and signed off.

## What to compare

For each drawn row, open the row's `sourceUrl` in the store and check:

- **Price** matches the store's price for that size.
- **Size label** matches (the store's own label, e.g. `UK 9`, `W32 L32`, `EU 44`; ONME never converts).
- **In stock / sold out** matches. The catalog is only as fresh as `checkedAt`, so a change after that time is not a mismatch: say so in the note.
- **Color and category** are right (the item's main color and its category: top, bottom, shoes, outerwear, accessory).

Do not use scraping tools or automated fetches on store pages (decision D15). Open the pages by hand.

## How to draw the sample

1. Build the live catalog: `npm run feeds:import` with the feed secrets in the environment (or take the deployed catalog and pass it with `--catalog <file>`).
2. Draw: `npm run gate:sample -- --seed N`. It prints the seed, so the same draw can be repeated with `--seed N`. Without `--seed` a random one is chosen and printed.
3. Paste each store's table from the output into the matching section under "Results" and fill in the store columns.
4. Delete the local feed catalog afterwards with `npm run feeds:clear` (it must not be committed).

The script reads a file only; it makes no network calls. Per store it picks 30 random item + size pairs, only sizes with stock above zero, with no pair twice. If a store has fewer than 30 eligible pairs, record all available pairs and note the shortfall. Leave the gate result and sign-off blank until a full sample of 30 can be checked. Each store's draw uses its own seed derived from `N` and the store id, so adding a store does not change the others.

Record the draw (`seed`, catalog `importedAt`) next to each table.

## Pass rule

A store passes when **at least 28 of its 30 pairs match** (every column in the row is right) and **every mismatch is explained** in the note column (for example "price changed after checkedAt", "size label differs: store shows 'M/L'", "feed bug: color wrong"). A mismatch caused by a bug is fixed in the importer, and the store is drawn again with a new seed.

## Results

### Sign-off

| Store | Seed | Catalog importedAt | Matches (of 30) | Pass (yes/no) | Date | Checker |
|---|---|---|---|---|---|---|
| ASOS |  |  |  |  |  |  |
| SHEIN |  |  |  |  |  |  |
| Impact store |  |  |  |  |  |  |

Sign-off lines (one per store; leave empty until checked):

- Store: ______________  Date: ____-__-__  Checker: ______________
- Store: ______________  Date: ____-__-__  Checker: ______________
- Store: ______________  Date: ____-__-__  Checker: ______________

Mismatches and what explained them:

- (none recorded yet)

### ASOS

Seed: ____  Catalog importedAt: ____

| # | item id | name | size label | catalog price (ILS) | catalog stock | checkedAt | sourceUrl | store price | store size label | store stock | color/category right? | match (yes/no) | note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 6 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 7 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 8 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 9 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 10 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 11 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 12 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 13 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 14 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 15 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 16 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 17 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 18 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 19 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 20 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 21 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 22 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 23 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 24 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 25 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 26 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 27 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 28 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 29 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 30 |  |  |  |  |  |  |  |  |  |  |  |  |  |

### SHEIN

Seed: ____  Catalog importedAt: ____

| # | item id | name | size label | catalog price (ILS) | catalog stock | checkedAt | sourceUrl | store price | store size label | store stock | color/category right? | match (yes/no) | note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 6 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 7 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 8 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 9 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 10 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 11 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 12 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 13 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 14 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 15 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 16 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 17 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 18 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 19 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 20 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 21 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 22 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 23 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 24 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 25 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 26 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 27 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 28 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 29 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 30 |  |  |  |  |  |  |  |  |  |  |  |  |  |

### Impact store

Seed: ____  Catalog importedAt: ____

| # | item id | name | size label | catalog price (ILS) | catalog stock | checkedAt | sourceUrl | store price | store size label | store stock | color/category right? | match (yes/no) | note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 6 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 7 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 8 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 9 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 10 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 11 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 12 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 13 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 14 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 15 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 16 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 17 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 18 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 19 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 20 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 21 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 22 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 23 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 24 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 25 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 26 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 27 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 28 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 29 |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 30 |  |  |  |  |  |  |  |  |  |  |  |  |  |

## Example (SAMPLE, NOT A GATE RESULT)

Generated with `npm run feeds:sample` then `npm run gate:sample -- --seed 7`, first 5 rows of "Sample Store North". The catalog is synthetic and the store page does not exist: the "store" columns below were **invented only to show how to fill in a row**, including one invented mismatch. This is not evidence about any real store.

| # | item id | name | size label | catalog price (ILS) | catalog stock | checkedAt | sourceUrl | store price | store size label | store stock | color/category right? | match (yes/no) | note |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | sample-awin-hzhqiq | Straight jeans | 46 | 179.90 | 4 | 2026-12-18T03:00:00.000Z | https://example.com/north/p/4 | 179.90 | 46 | in stock | yes | yes | SAMPLE |
| 2 | sample-awin-15batxc | Tailored blazer | XXL | 349.90 | 19 | 2026-12-18T03:00:00.000Z | https://example.com/north/p/25 | 349.90 | XXL | in stock | yes | yes | SAMPLE |
| 3 | sample-awin-vitx72 | Trench coat | XS | 449.90 | 17 | 2026-12-18T03:00:00.000Z | https://example.com/north/p/26 | 429.90 | XS | in stock | yes | no | SAMPLE: invented price mismatch; store lowered the price after checkedAt |
| 4 | sample-awin-1gsrxb6 | Rib tank top | S | 49.90 | 10 | 2026-12-18T03:00:00.000Z | https://example.com/north/p/17 | 49.90 | S | in stock | yes | yes | SAMPLE |
| 5 | sample-awin-1q5av6d | Merino crew jumper | L | 189.90 | 3 | 2026-12-18T03:00:00.000Z | https://example.com/north/p/2 | 189.90 | L | in stock | yes | yes | SAMPLE |

The same run also showed the short-store case: "Sample Store South" had only 20 in-stock pairs, so all 20 were listed with a line saying so.
