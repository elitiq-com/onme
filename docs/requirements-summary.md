# ONME – requirements summary

Sources read (local copies in `docs/source/`, kept out of the repository):

| File | What it is |
|---|---|
| `ONME-Test.html` | The current single-file prototype (Hebrew, RTL). |
| `ONME-Business.html` | "ONME · אפיון מוצר ופיתוח", version 2.0, 18.12.2026. It holds **both** the business/launch plan and the product + development spec (sections 01–14). |
| Task brief (chat, 18.12.2026) | MVP scope, data and cost limits, deliverables. |

**No separate spec file was provided.** The spec sections inside `ONME-Business.html` are treated as "the spec". See `decisions.md` D1.

## 1. What the product must do (MVP slice)

From the brief, refined by the spec:

1. **Profile once, stored locally.** The user enters sizes and (optionally) body measurements once. Stored in `localStorage`, no account, no backend.
   - Spec §03: first step asks for unit, height, top / bottom / jacket / shoe size in their source sizing system; weight optional; every field may be skipped; missing data is never shown as verified.
   - Spec §01: demo default sizes must **not** be copied into a real profile without the user confirming.
2. **Each visit: budget + colors only**, then one button ("הלבישו אותי" / "Dress me").
   - Spec §02: with no color picked, the system chooses a palette. Preferences are saved per profile.
3. **Automatic full outfit within budget.**
   - Spec §04: *basic* = top, bottom, shoes; *full* = basic + outer layer + a useful accessory. Full is the default. → 5 categories: `top`, `bottom`, `outerwear`, `shoes`, `accessory` (matches the brief's fallback list).
   - Total = item prices + shipping per store basket (spec §04 step 3). Amounts are kept in agorot (spec §09). A missing price is never zero.
   - First result prefers a single store when possible (spec §00, §02).
4. **Automatic swap when a size is out of stock.** Replace with the next-best item in the *same category* that is in stock in the *exact* size, matches the colors and keeps the total within budget. Show what was swapped and why.
   - Spec §03 acceptance: profile XL / pants 46 / jacket XXL / shoes 44 → if shoe 44 is missing, swap the shoe automatically; **never pick 43 or 45 because of stock**.
   - Spec §12: removing stock for one size swaps an item, recalculates the price and leaves the profile untouched.
5. **Clear failure message** naming the failed constraint.
   - Spec §04: show the money gap and offer switching to the 3-piece basic look; never raise the budget or drop a filter without the user's choice.
   - Spec §10 error codes: `SIZE_UNKNOWN`, `STOCK_STALE`, `BUDGET_TOO_LOW`, `PHOTO_RETAKE`, `ASSET_MISSING`, `MERCHANT_UNAVAILABLE`.
6. **Ranking** (spec §04 step 4), out of 100: colors 30, harmony 20, fit & size 20, occasion/weather 10, savings 10, fewer shipments 5, past preferences 5. Missing signals have their weight redistributed. Affiliate commission never affects ranking.
7. **Search** (spec §04 step 2): ≤30 candidates per category, build combinations step by step keeping ≤100 best partial combinations, prune when even the cheapest completion exceeds the budget; before declaring "no outfit", widen the search and compute the cheapest alternative.
8. **"Another look"** replaces at least two items when possible (spec §04 step 5). "Like" saves.
9. **Explanation**: colors not covered, sizes not verified, reason for the choice (spec §04 step 5).
10. **Responsive**: on mobile the result is at the top after search with price and actions reachable; on desktop image and items side by side (spec §02). Written color names, keyboard + screen reader support, a no-motion alternative.
11. **Languages**: Hebrew and Arabic RTL, English LTR (spec §01). Israel / ILS first.

## 2. Hard limits from the brief

- Mock data only (60–100 items, 5 categories; id, name, category, price, currency, colors, sizes with per-size stock, image placeholder, source URL).
- Free services only; static site / PWA on a free host. No sign-ups, keys or payment methods without asking.
- Zara link = manual checking only. No scraping, no automated requests to Zara.
- Selection logic in its own pure, unit-tested module. Tests: exact budget, tight budget, missing size, no valid combination, color filtering.
- 3D / virtual try-on is estimate-only, out of the MVP.

## 3. Out of MVP scope (spec items deferred)

3D fitting room and avatars (§05–06), photo capture, store connectors and live stock (§07–08), server/API (§09–10), commissions and payouts, admin console (§11), multiple stores in one checkout, kids/baby profiles (kids aged about 2–14 added later, D38; baby still deferred), Arabic copy, occasion/weather data, sale-only mode. (Colors to avoid, a full UI with a strike-through in the color picker, moved into scope with issue #25: D33.) See `decisions.md`.

## 4. Conflicts found

Rule from the brief: where spec and prototype disagree, follow the spec.

| # | Topic | Prototype (`ONME-Test.html`) | Spec (`ONME-Business.html`) / brief | Followed |
|---|---|---|---|---|
| C1 | Spec file | – | Brief mentions three files; only two exist. Spec is inside the business file, which itself names `ONME-Complete.html` as the starting prototype, not `ONME-Test.html`. | Spec sections of the business file; `ONME-Test.html` as the prototype. |
| C2 | Outfit pieces | Per profile, ad hoc: men "shirt, pants, shoes, jacket, belt/scarf"; women "dress/set, bag, shoes, jacket, scarf". | Basic top/bottom/shoes; full adds outer layer + accessory. Dress may replace top+bottom with the real piece count shown. | Spec: top, bottom, shoes, outerwear, accessory, or a dress / jumpsuit in place of top + bottom with the real piece count shown (D5, D34). |
| C3 | Default sizes | Pre-filled XL / 46 / 44 / XXL and used straight away. | Demo defaults must not become a real profile without confirmation. | Profile starts empty; the spec's XL/46/44/XXL is offered as a one-click *example* that the user must save. |
| C4 | Stock model | One `stock` number per product; "simulate out of size" blocks the whole product. | Stock per variant (size + color), per seller and market. | Per-size stock in the catalog. |
| C5 | Ranking | `hits×100 + …` ad-hoc score; exhaustive cartesian product. | Weighted 100-point score, beam search (30 / 100), cheapest-completion pruning. | Spec. |
| C6 | Budget failure | Shows the minimum price and a "reset stock" button. | Show the money gap, offer switching to basic, never change the budget silently. | Spec. |
| C7 | Data sources | Live calls to DummyJSON and Frankfurter (free, keyless) on demand. | Licensed feeds only for real data. Brief: mock data only. | Mock JSON catalog, no network calls. |
| C8 | Prices | Stored as floats in USD, converted at a demo rate. | Agorot integers, ILS, missing price is not zero. | Agorot integers. |
| C9 | Colors | Liked colors only boost the score. | Liked colors are a ranking signal; a color can also be set as a *hard* requirement; forbidden colors are excluded up front. Brief: swaps must "match the colors" and color filtering must be tested. | Both modes: "only my colors" (hard, default) and "prefer my colors" (soft). See D6. |
| C10 | Shipping | Not counted. | Shipping per basket is part of the total; prefer one store. | Shipping per store counted in the total. |
| C11 | Measurements before use | Optional panel. | Guest can start with budget + colors; sizes asked when needed. Brief: enter measurements first. | First visit opens the profile form; "skip" is allowed and results are marked "size not verified". |
| C12 | Stack | Single HTML file. | React + Three.js + React Native + TS server + Python + Postgres. Brief: static site, Vite + light framework or vanilla. | Brief, for the MVP (D2). Spec architecture stays the target for later phases. |
| C13 | Profile storage keys | Reads `localStorage.onmeBody` but writes `testbody<n>` (bug). | – | New schema, versioned key. |

## 5. Acceptance checks taken into the MVP

- Short path: with a ready profile, budget + colors produce an outfit without opening a store or picking items (§12).
- Budget: no silent overrun (§12) → every result's total, including shipping, is ≤ budget; covered by tests.
- Changing stock for one size swaps an item, recalculates the price and leaves the profile unchanged (§12) → "simulate out of stock" button + test.
- Size never moves to a neighbouring size because of stock (§03) → test.
- Accessibility: keyboard, alt text, RTL, readable totals on narrow screens (§12).
