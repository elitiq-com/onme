# ONME: Integration Feasibility for Product, Size and Stock Data

Research date: 2026-12-18. Scope: is there an official, legitimate way to get **price, sizes and live per-size stock** for a 5-piece outfit builder that serves Israeli users?
Method: only public legal, corporate, press and developer pages were read. No requests were sent to zara.com product or stock endpoints. Anything not confirmed from a page we fetched is marked **not verified**. Numbers in brackets point to the Sources list at the end.

---

## 1. Zara / Inditex

| Question | Finding | Status |
|---|---|---|
| Public product/stock API | None found. The apis.io profile for Inditex reports that no public developer portal or open API catalogue was found on inditex.com and lists 0 APIs [1]. Inditex's public developer presence is open-source code (InditexTech on GitHub, opensource.inditex.com) [2][3], not a commerce API. | No (as far as we can verify) |
| Developer portal | No public portal found. `developer.inditex.com` did not show up in any search. | No / not verified |
| Affiliate / partner program | A **Zara Ambassador Program** exists on ambassadors.zara.com. Search-index excerpts of its UK terms name ITX UK Limited as the contracting party and Captiv8, Inc. as the operator. Ambassadors get tracked links to Zara.com product pages, with commission capped at 5% per item unless a separate schedule says otherwise [4]. It is a selective influencer program. Nothing we found mentions a product feed, an API or Israel. The page returned HTTP 403 when we fetched it, so the details are **not verified**. Third-party claims that Zara is on Awin or Rakuten are **not verified**. | Exists (influencer links only); no data feed |
| Product feed via Google Shopping / Merchant Center | Not usable by a third party. The Merchant API works only on Merchant Center accounts where the authenticated identity holds a role. It uses OAuth 2.0 and does not accept API keys [5][6]. ONME cannot read Zara's catalog through Google. | No |
| Terms of use (Israel site) | The zara.com/il Terms (PDF dated 2026-06-01), clause 7 [7]: no commercial use or reproduction of site data, images or product lists without prior written consent from ITX or the Company (7.2–7.3). No displaying site data on any other website or service without written consent (7.4). Clause 7.4 also says it is "forbidden to collect data from the Website using software such as crawlers, robots". No framing, and **no deep links to inner pages**: links may point only to the home page (7.4). | Scraping and redisplay prohibited |
| Who runs Zara in Israel | Per the same Terms [7]: **Gottex Mutagim** (registered partnership no. 540212594, 1 Yonatan Netanyahu St., Or Yehuda) is authorised by ITX Merken BV to sell through zara.com/il. **Gottex Fashion Ltd.** (513367912) is the importer. Globes (2019) names Joey Schwebel and the Gottex Brands group as the franchisee [8]. Ynet reports that all of Inditex's Israeli stores (82 at end of 2024) run under franchise agreements [9]. A Modaes headline links the franchise to "Trimera Brands" (owner of Gottex), but that page returned 403, so this is **not verified**. "Hamashbir" as the Zara operator is **not supported** by anything we found. | Verified (Gottex entities) |
| B2B contact route | No published data-partnership or B2B channel. The only official contact in the Terms is customer service (contact.il@zara.com) [7]. A written-consent request would have to go to Gottex (Or Yehuda address above) and/or ITX. Note that Ynet reports pressure from Inditex's European Works Council to end the Israeli franchise [9], which makes the franchise's long-term status uncertain. | Possible in theory, no program |

**Recommendation:** Zara is not integrable for the pilot. Live per-size stock is unavailable through any official channel. Under the Israeli Terms, even product pages, images or deep links need written consent. Leave Zara out of automated sourcing. A formal consent request to Gottex is optional and unlikely to succeed quickly.

---

## 2. Affiliate networks with fashion product feeds

| Network | Exists | Access | Data fields relevant to ONME | Zara? | Notes |
|---|---|---|---|---|---|
| **Awin** | Yes | Free publisher sign-up. Feeds come via Toolbox > Create-a-Feed or the Product List URL (`productdata.awin.com/datafeed/list/apikey/...`). The feed key is separate from the Publisher API key. Access covers feeds you have access to, i.e. joined advertisers, plus "soft membership" auto-join advertisers [10][11]. | Standard format: `size`, `colour`, `stock_quantity`, `in_stock` (1/0), `price`, `deep_link`, `image_url` [12]. Enhanced/Google-format feeds use `availability` (in_stock/out_of_stock/…) [13]. | No evidence | SHEIN runs Awin programmes: UK/US/FR launched 2019, 10% / 30-day cookie at launch [14]. SHEIN US profile shows 15% new / 1% existing customers and lists product feeds [15]. ASOS Italy and Next UK/IE are reported on Awin by third-party sources (**not verified**). |
| **Rakuten Advertising** | Yes | Publisher account + advertiser approval (process **not verified**) | The published feed spec requires `size` and `color` for apparel, `availability` (in stock / out of stock / preorder / backorder), `price`, `item_group_id` and `gender` [16]. | No evidence | Which fashion advertisers ship to Israel is **not verified**. |
| **CJ (Commission Junction)** | Yes | The GraphQL Product Feed / Product Search API can filter by `joined` / `not-joined` advertiser. Advertisers can hide feeds from search, but joined publishers can still export them (search excerpts of developers.cj.com; the portal is JS-rendered and could not be fetched) [17][18]. | Field list **not verified**. CJ supports the "CJ Shopping" feed spec [18]. | No evidence | |
| **Impact.com** | Yes | Publisher (Mediapartners) API: list catalogs available to you, list or search items [19]. | Catalog item object includes `Size`, `Colors`, `StockAvailability`, `CurrentPrice`, `OriginalPrice`, `Url`, `ImageUrl`, `ItemGroupId`, `ParentSku`, `Gender` [19]. | No evidence | Strongest documented variant model. Brand coverage for Israel **not verified**. |
| **Admitad (Mitgo)** | Yes | Export from the publisher account (Product Feeds > Original) or the program page. Formats: XML, CSV, Google Merchant. Updated daily [20]. | `price`, `oldprice`, `url`, `picture`; colour and dimensions go in generic `param` tags. No dedicated per-size stock field documented [20]. | No evidence | Inditex sister brands (e.g. Stradivarius) appear in Admitad / Tradedoubler directories per search results (**not verified**). |
| **Partnerize** | Yes | Brand-side Product Feeds API: brands attach feeds to a campaign, and Partnerize inserts partner tracking links [21]. | Field names not published on the page [21]. | No evidence | Farfetch reported here by third parties (**not verified**). |

**Key limitation of every affiliate feed:** feeds are snapshots. Awin and Admitad document daily or periodic refreshes, and none of the specs above promise real-time stock. Where a feed lists each size as its own row (`item_group_id` + `size` + `availability`), you get **per-size availability as of the last refresh**, not live stock. Plan for a "check availability on retailer" step at click-out.

**Recommendation:** Awin and Impact are the best documented routes to size, colour and availability data. Join both, then check inside each dashboard which advertisers (a) offer feeds and (b) ship to Israel.

---

## 3. Retailers with official programs

| Retailer | Program exists | Access / cost | Data | Israel relevance | Recommendation |
|---|---|---|---|---|---|
| **ASOS** | Yes, through networks, not in-house. Reported on Awin, FlexOffers and Rakuten by third-party directories (**not verified**). | Free publisher application; approval required | Depends on the network's feed. ASOS feed fields **not verified**. | ASOS sells and ships directly to Israel with a shekel storefront. From 2027-01-06 only ILS payments will be accepted [22]. | **Top candidate.** Apply through Awin or Rakuten and confirm an Israel feed. |
| **SHEIN** | Yes. On Awin (UK/US/FR) [14][15], plus SHEIN's own self-serve affiliate FAQ (referral codes, category-based rates; seen only in search excerpts, **not verified**). | Free; application can be refused [14] | Awin lists "updated product feeds" [15]. Size/stock content **not verified**. | SHEIN runs an Israeli Hebrew site priced in ₪ (search excerpt, **not verified**). | Candidate. Check whether any Awin SHEIN programme covers the Israel storefront. |
| **Amazon** | Yes: **Creators API** (successor to PA-API 5, which Amazon marks deprecated) [23][24] | Must be an Associate in the target marketplace with **≥10 qualifying sales in the past 30 days**. Access is lost after 30 days with no qualifying sales [24][25]. Free. | SearchItems, GetItems, **GetVariations** (variations of a parent item), GetBrowseNodes [24]. Whether per-size availability comes back **not verified**. | **No Israeli marketplace** in the Associates country list [24]. Using it would mean amazon.com or another marketplace that ships to Israel. | Not suitable for the pilot: the sales threshold blocks a new app, and fashion shipping eligibility to Israel varies. |
| **AliExpress** | Yes: Affiliate Portals plus the AliExpress Open Platform (app key + secret, OAuth) [26][27] | Free; requires an approved developer app [27] | Affiliate product query and detail methods exist. Where SKU-level stock lives (affiliate vs dropshipping API) is **not verified**; third-party sources disagree. | Ships to Israel (not verified officially) | Low priority: quality and size-consistency risk for a styled outfit. |
| **Farfetch** | Yes. Official page: apply by email to affiliates@farfetch.com. Free, 30-day cookie, daily multi-currency product feeds [28]. | Free | Daily feed; size/stock fields **not verified** | Global shipping. Israel delivery **not verified**. | Candidate for a premium tier only (luxury prices exceed typical budgets). |
| **H&M** | Israel is a franchise of **Match Retail Ltd.** (H&M Group press release, 2008-12-09) [29]. Affiliate programs are regional and split across networks (Daisycon, Admitad etc. per third-party directories, **not verified**). | n/a | n/a | No evidence of an Israel affiliate or feed. | Not available for Israel; contact Match Retail only as a B2B lead. |
| **Next** | Third-party sources report a closed Awin UK/IE programme, a Daisycon EU programme (links to next.de) and others (**not verified**). | n/a | n/a | Next Israel storefront and shipping **not verified**. | Low priority. |
| **M&S** | Israel site at marksandspencer.com/il, operated with Global-e order tracking, ₪75 standard delivery [30]. Affiliate status **not verified**. | n/a | n/a | Ships to Israel [30] | Possible later via network check. |

---

## 4. Israeli retailers

| Retailer | Public API | Affiliate program | Notes |
|---|---|---|---|
| **Terminal X** | None found | None found | Part of the FOX group, traded on TASE as TRX. Its group site lists brand partners but no third-party data program [31]. Uses Syte and Optimove internally (press). |
| **Castro** | None found | None found | Searches returned nothing relevant. **Not verified** as absent. |
| **FOX** | None found | None found | Parent of Terminal X [31]. |

**Conclusion:** no public API or affiliate program was found for the major Israeli fashion retailers. The only route is a direct B2B data agreement, e.g. a CSV/JSON feed or a scheduled export from their e-commerce platform under contract.

---

## 5. Alternatives if there is no official route

| Option | Data quality | Legal / ToS | Effort | Verdict |
|---|---|---|---|---|
| **Affiliate network feeds** (Awin, Impact, Rakuten, CJ) | Price, size, colour, images, deeplinks. Availability per variant as of the last refresh, not live. | Licensed for promotion under each programme's terms | Medium | **Primary route** |
| **Retailer direct feeds** (Farfetch daily feed [28]) | Same as above | Under affiliate agreement | Low–medium | Add where approved |
| **Direct B2B data agreement** (Terminal X/FOX, Castro, Gottex for Zara) | Can include true per-size stock if the partner agrees | Contract sets the terms | High (sales cycle) | Worth starting in parallel for 1–2 Israeli partners |
| **Shopify-based stores** | The Storefront API exposes products and variants. Tokenless access covers products/collections with limited complexity; full access needs a token created by the store (Admin API / Headless channel) [32]. Whether inventory quantity is exposed **not verified**. | Use only with the store's **written permission** and after checking its ToS. Public endpoints are not a licence to reuse content. | Low per store | Good for small Israeli brands that opt in |
| **Manual curation** | Exact, but stock goes stale fast | Linking still subject to each site's ToS (Zara bans deep links) | High ongoing | Acceptable for a demo-only catalog |
| **Scraping** (Zara or others) | — | Prohibited by Zara IL Terms 7.4 [7] | — | **Rejected** |

---

## Bottom line

**No official public Zara/Inditex API, developer portal, data feed or open affiliate network program exists as of 2026-12-18.** Zara's only partner channel is a selective influencer Ambassador Program run by Captiv8 (links only; details not verified). The Israeli Zara Terms (operated by Gottex Mutagim) forbid crawlers, commercial reuse, redisplay on other services and even deep links without written consent. Google Merchant API cannot be used to read another merchant's catalog. **Live per-size stock is not officially available from any source we checked.** The best legitimate substitute is per-variant availability from affiliate feeds, refreshed daily or periodically.

### Recommended path for the pilot
1. **Join Awin and Impact** as a publisher (free). Shortlist advertisers that (a) offer feeds with `size` / `colour` / availability and (b) ship to Israel. **ASOS** (ships to Israel, ILS storefront) and **SHEIN** come first, with Farfetch by email as a premium option.
2. **Ingest feeds nightly** into ONME's catalog. Treat each size row as a variant with `availability` + `last_updated`. Show "availability may change" and click out with the network deeplink. Do not promise live stock.
3. **Open B2B talks** with one Israeli retailer (Terminal X/FOX or Castro) for a contracted feed with real per-size stock. This is the only path to true live stock in ILS.
4. **Keep Zara out** of automated data. If the product needs Zara, send a written-consent request to Gottex / ITX, and do not link to inner Zara pages until it is granted.
5. Before launch: review each programme's terms for caching, image use and price-display rules (**not verified** here).

---

## Sources (all accessed 2026-12-18)

1. apis.io – Inditex provider profile: https://apis.io/providers/inditex/
2. InditexTech GitHub: https://github.com/InditexTech (search result only)
3. Modaes – Inditex open-source portal: https://www.modaes.com/global/companies/inditex-is-committed-to-open-source-software-and-is-open-sourcing-part-of-its-technology (search result only)
4. Zara Ambassador Program terms (UK): https://ambassadors.zara.com/uk/terms (HTTP 403 on fetch; content from search-index excerpts only)
5. Google Merchant API overview: https://developers.google.com/merchant/api/overview
6. Google Merchant API authorization: https://developers.google.com/merchant/api/guides/authorization/overview
7. Zara Israel Terms and Conditions of Use (2026-06-01): https://static.zara.net/static/pdfs/IL/terms-and-conditions/terms-and-conditions-en_IL-20260601.pdf
8. Globes – Zara launches online sales in Israel (2019-05-15): https://en.globes.co.il/en/article-zara-launches-online-sales-in-israel-1001285843
9. Ynet – Inditex works council urges exit from Israel: https://www.ynetnews.com/business/article/h18ydatpxx
10. Awin – How can I access a Product Feed: https://success.awin.com/articles/en_US/Knowledge/How-can-I-access-a-Product-Feed
11. Awin – Product Feed List Download (soft membership): https://wiki.awin.com/index.php/Product_Feed_List_Download (search excerpt)
12. Awin – Hosting and Column Descriptions: https://help.awin.com/developers/docs/hosting-feeds
13. Awin – Enhanced feeds product spec: https://developer.awin.com/docs/enhanced-feeds-prod-spec (search excerpt)
14. Awin – SHEIN affiliate programme now live (2019-05-08): https://www.awin.com/gb/news-and-events/awin-news/shein-affiliate-programme-now-live-awin
15. Awin – SHEIN US merchant profile: https://ui.awin.com/merchant-profile/15920
16. Rakuten Advertising – Product Feed Specification: https://rakutenadvertising.com/?p=7734
17. CJ Developer Portal – Product Feed (GraphQL): https://developers.cj.com/graphql/reference/Product%20Feed (search excerpt; JS page)
18. CJ Junction – New Product Search API (2020-05-11): https://junction.cj.com/article/product-discovery-improved-cjs-new-product-search-api
19. Impact.com – Publisher catalog item object: https://integrations.impact.com/impact-publisher/reference/the-catalog-item-object
20. Admitad – Product feed export for publishers: https://admitad.useresponse.com/knowledge-base/article/product-feed-what-it-is-and-how-to-export-it-for-your-website_4
21. apis.io – Partnerize Product Feeds API: https://apis.io/apis/partnerize/partnerize-product-feeds-api/
22. Ynet – ASOS scraps dollar/pound payments for Israel: https://www.ynetnews.com/business/article/synrsgdemx
23. Amazon – PA-API 5 deprecation notice: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/paapiv5-deprecation
24. Amazon – Creators API introduction: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction
25. Amazon – Creators API rates: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/concepts/api-rates (search excerpt)
26. AliExpress Portals: https://portals.aliexpress.com/ (title only rendered)
27. AliExpress Open Platform API reference: https://openservice.aliexpress.com/doc/api.htm (search excerpt)
28. Farfetch – Affiliate programme page: https://www.farfetch.com/is/pag1987.aspx
29. H&M Group – Franchise agreement for Israel (2008-12-09): https://hmgroup.com/news/hm-enters-into-franchise-agreement-for-store-openings-in-israel/
30. M&S Israel – Delivery FAQ: https://www.marksandspencer.com/il/faq/faq-shopping/faq-Shopping-Delivery.html
31. Terminal X Group: https://terminalxgroup.com/
32. Shopify – Storefront API: https://shopify.dev/docs/api/storefront
