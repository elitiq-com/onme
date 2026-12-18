# Decisions log

Defaults picked where the spec or brief left a gap. Change any of them by editing this file and the code it points to.

| ID | Decision | Why | Where |
|---|---|---|---|
| D1 | The spec is the "אפיון מוצר ופיתוח" part of `ONME-Business.html` (sections 01–14). | No separate spec file was provided; that file calls itself the product and development spec, v2.0. | `docs/requirements-summary.md` |
| D2 | Stack: Vite + vanilla JS (ES modules) + Vitest. No framework. | Brief allows vanilla; the app is one screen plus a dialog. Smallest bundle, nothing to license, free to host anywhere static. | `package.json` |
| D3 | Five categories: `top`, `bottom`, `outerwear`, `shoes`, `accessory`. Basic mode = first three in the order top, bottom, shoes. | Spec §04 "basic: top, bottom, shoes; full adds an outer layer and a useful accessory". | `src/outfit-engine/constants.js` |
| D4 | Adult departments only: `men` and `women`, about 45 items each. | 60–100 items cannot give kids and babies a meaningful choice per size. Spec keeps minors behind extra privacy rules. | `public/catalog.json` |
| D5 | No dresses / jumpsuits yet. | Spec allows a dress to replace top + bottom with the actual piece count shown; it needs a variable recipe. Deferred to keep the engine and tests simple. | – |
| D6 | Colors: two modes. **Only my colors** (default): every item must contain at least one chosen color. **Prefer my colors**: any color allowed, chosen colors score higher. Forbidden colors are always excluded. No color chosen → any color, ranked by harmony. | Brief requires color filtering and color-matching swaps; spec treats liked colors as a ranking signal with an optional hard requirement. | `src/outfit-engine/engine.js` (`colorMode`) |
| D7 | Sizes are exact. An item qualifies only if the user's size exists **and** has stock > 0. No neighbouring size is ever used. Accessories are one size (`ONE`). | Spec §03 acceptance. | engine `sizeFor()` |
| D8 | Size systems: tops and outerwear XS–XXL; men's bottoms EU 44–56, women's bottoms EU 34–46; shoes EU 36–46. | Matches the spec's test profile (XL, 46, XXL, 44). | catalog, profile form |
| D9 | Skipping the profile is allowed. Then size is not filtered and every item is labelled "size not verified" (`SIZE_UNKNOWN`). | Spec §02 guest mode, brief "enter once". | engine, UI |
| D10 | Total = items + shipping per store. Each mock store has a flat shipping fee and a free-shipping threshold. | Spec §04 step 3 and §12 budget test. | `catalog.json` `merchants` |
| D11 | Score follows spec weights (30/20/20/10/10/5/5). "Occasion/weather" has no data in the MVP, so its weight is redistributed unless the user picks an occasion. "Past preferences" is redistributed until the user has liked or rejected something. | Spec §04 step 4 "when there is no data, redistribute its weight". | engine `scoreOutfit()` |
| D12 | Search: ideal ranking ignoring stock, then repair each candidate by swapping out-of-stock items in the same slot. If no repaired outfit fits, search again with in-stock items only. If that fails too, an exact branch-and-bound search finds the cheapest valid outfit to report the gap. | Matches the brief's "automatically swap and explain" and spec's "widen the search before declaring shortage". The exact fallback guarantees "no outfit" is never reported falsely. | engine `buildOutfit()` |
| D13 | Swap choice: next-best by item score in the same category, in stock in the exact size, matching color mode, not already in the outfit, and keeping the total within budget. | Brief §2.4. | engine `repair()` |
| D14 | "Another look" picks the best remaining ranked outfit that differs by at least two items; falls back to one item if none exists. | Spec §04 step 5. | engine `buildOutfit()` returns `alternatives` |
| D15 | Mock stores have invented names and `example.com` URLs. Nothing in the catalog is presented as a Zara product. The Zara Israel link is a plain external link for manual checks. | Brief: no scraping, mock only; avoid implying a partnership that does not exist. | `catalog.json`, UI |
| D16 | Prices are integers in agorot (`priceMinor`, `currency: "ILS"`). | Spec §09. | catalog |
| D17 | UI languages: Hebrew (default, RTL) and English (LTR). Arabic deferred (now done, see D33). | Spec §01 asks for all three; Hebrew matches the prototype, English makes the demo reviewable. | `src/ui/i18n.js` |
| D18 | Images: one SVG silhouette per category, tinted at runtime with the item's main color. | No real product images are licensed. | `public/images/placeholders/` |
| D19 | Out-of-stock demo: a "simulate out of stock" button sets the current shoe's stock in the user's size to 0 in a local stock override and re-validates the outfit. "Reset stock" clears the override. | Spec §12 changing-stock test, visible in the demo. | UI + engine `revalidateOutfit()` |
| D20 | No network calls at runtime (catalog is bundled). No analytics. | Brief: free services only; spec privacy rules. | – |
| D21 | Live demo is published as a private Claude artifact (no new account or sign-up). GitHub Pages / Netlify / Cloudflare Pages steps are in the README for when you want a public URL under your own account. | Brief: "if deploying needs my account, give me exact steps". | `README.md` |
| D22 | The Zara link points only to the Zara Israel home page. | Research found Zara Israel's terms (clause 7.4) allow links to the home page only; see `integration-feasibility.md`. | `src/main.js` |
| D23 | Occasion stays a soft signal (10 points) as the spec says, not a filter. | Spec §04 makes event/style optional and only colour/store/sale can be hard requirements. Revisit after user testing. | engine `scoreOutfit()` |
| D24 | Swap choice uses the full outfit score of each candidate (not just the item's own score), so "next-best" accounts for colour harmony, shipping and budget. | Closer to what a stylist would pick. | engine `repair()` |
| D25 | Feed URLs (which contain the network key) live only in GitHub secrets; the built feed catalog is never committed. | Keys must not leak; affiliate programmes usually forbid redistributing the raw feed. | `.github/workflows/deploy.yml`, `.gitignore` |
| D26 | A configured feed that fails stops the deploy; the previous site stays live. | Better a dated real catalog than a silent switch back to mock data. | `scripts/import-feeds.mjs` |
| D27 | Only ILS prices are imported. No currency conversion. | Spec §04: show the price the user pays; FX is a guess. | `build.js` |
| D28 | Sizes keep the store's labels (UK 9, W32 L32, EU 44). No conversion; profile options come from the catalog. | Spec §03: no conversion without a size chart. | `normalize.js` |
| D29 | A size with unknown stock is dropped; pre-order and back-order count as unavailable. | Spec §08 stock states. | `build.js`, `adapters.js` |
| D30 | One price per item: the highest across its sizes. | A look must never cost more than shown. | `build.js` |
| D31 | A department is offered only with ≥3 items in each of the 5 categories. | Below that the engine cannot give a real choice or "another look". | `build.js` `MIN_PER_CATEGORY` |
| D32 | A fresh random click id per click-out (`clickref` for Awin, `subId1` for Impact), with no personal data. | Spec "money path". | `src/ui/links.js` |
| D33 | Arabic (RTL, `ar-IL`) is offered as a third UI language, following D17's deferral. Items without an Arabic name show the English name, isolated with `<bdi>`. The Arabic copy is a draft until a native speaker reviews it. | Spec §01 asks for Hebrew, English and Arabic. Issue #19 asked for a native-speaker review, which needs a person and stays open as a follow-up, so the copy must not be presented as reviewed. | `src/ui/i18n.js`, `src/main.js` |
