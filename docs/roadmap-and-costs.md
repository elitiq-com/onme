# ONME – timeline and expected costs

Date: 2026-12-18. Three separate phases. Each phase starts only when the one before it passes its gate.

Legend: **[P]** published price (source in the linked doc), **[A]** my assumption / rough range, **$0** a free tier you would sign up for yourself. All dev effort is shown in engineer-weeks so you can price it at your own rate; where a money figure is given for dev, it assumes $10k–15k per engineer-month [A], the same assumption as `3d-tryon-estimate.md`.

## Timeline

| Phase | What | Duration | Status / gate to move on |
|---|---|---|---|
| **1. MVP with mock data** | Profile once (local), budget + colors, 5-piece outfit within budget incl. shipping, automatic size swap with explanation, failure messages, "another look", like/save, Hebrew + English, mobile + desktop, unit tests. | — | **Done** (this repo). Gate: 5–10 people try the demo; the "one click to a full look" path works without help. |
| 1b. Hardening | Arabic copy, offline/PWA service worker, analytics without personal data, accessibility audit. (The dress / jumpsuit recipe is done: D33–D36.) | 1–2 weeks | Optional, can run alongside phase 2. |
| **2. Real data** | **In progress (2026-12-18):** importer, normalizers, click-outs and nightly CI import are built and tested on sample feeds; waiting for network sign-up (`docs/phase2-feeds.md`). Scope: join Awin + Impact as a publisher; get approved by 2–3 fashion advertisers that ship to Israel (ASOS, SHEIN first); nightly feed import → normalize sizes/colors per brand → same catalog JSON shape the engine already uses; click-out with affiliate deep link; "availability may change, checked at <time>" label; commission disclosure. In parallel: B2B talk with one Israeli retailer for a contracted per-size stock feed. | **6–10 weeks** of build after approvals. Approvals: 1–4 weeks [A], depend on each advertiser. Israeli B2B deal: months, uncertain. | Gate (spec §00 / §12): a confirmed test purchase is reported by the network; 30 variants per store checked by hand against the store; zero budget overruns in 1,000 automated cases. |
| **3. 3D / virtual try-on** | Staged, see `3d-tryon-estimate.md`: (1) 2D try-on behind a click with quota; (2) measurement vendor + own 3D body (Anny, Apache 2.0) in Three.js; (3) true 3D garments for 10–30 SKUs from 1–2 brands; (4) validated simulation. | Stage 1: 3–5 weeks. Stage 2: 6–10 weeks. Stage 3: 12–24 weeks. ≈ 4–9 months to a 3D-garment pilot. | Gates (spec §00): measured cost per render; net revenue covering it; returns and satisfaction vs. control; brand permission per SKU; vendor DPA with deletion SLA. |

## Expected costs

### Phase 1 – MVP with mock data (now)

| Item | One-time | Monthly |
|---|---|---|
| Hosting (static: GitHub Pages / Netlify / Cloudflare Pages free tier) | $0 | $0 |
| Data / APIs | $0 (mock JSON, no calls) | $0 |
| Custom domain (optional) | — | ≈ $1 (≈ $10–20 / year) [A] |
| Dev | Done | — |
| **Total** | **$0** | **$0** (≈ $1 with a domain) |

### Phase 2 – real data

| Item | One-time | Monthly |
|---|---|---|
| Affiliate network membership (Awin, Impact, Rakuten as publisher) | $0 — publisher sign-up is free per the networks' pages (see `integration-feasibility.md`). Awin has historically asked publishers for a small refundable verification deposit in some regions [A, check at sign-up]. | $0 |
| Feed import job | — | **$0** if it runs as a nightly GitHub Actions job that rebuilds the static catalog (free minutes on public repos) [A]; **$5–25** if moved to a small serverless/DB tier (e.g. Cloudflare Workers paid plan, Supabase Pro) [A]. |
| Hosting | $0 | $0–20 [A] (stays static until a server is needed for click tracking) |
| Click / commission tracking | — | $0 (network dashboards) |
| Image hosting | — | $0 — use the network's image URLs where the programme allows it (not verified per programme). |
| Israeli retailer B2B feed | Legal review of the data agreement **$1k–5k** [A] | Depends on the deal; often $0 in exchange for commission [A] |
| Dev | 6–10 engineer-weeks ≈ **$15k–35k** [A] | Maintenance ≈ 2–4 days / month ≈ **$1k–3k** [A] |
| **Total (excl. own time)** | **$0–5k** | **$0–25** |

### Phase 3 – 3D / virtual try-on (summary of `3d-tryon-estimate.md`)

| Stage | One-time | Monthly |
|---|---|---|
| 1. 2D try-on (Vertex AI Virtual Try-On $0.06 / image, or FASHN $0.075–0.225 / image) [P] | Dev **$10k–25k** [A] | **$300–4,500** at 5k–20k renders [P×A]; capped by a per-user quota and a global monthly cap |
| 2. Measurement vendor + own 3D body | Integration **$30k–60k** [A] | 3DLOOK **$499–1,500** or Avaturn **$800** [P]; enterprise tiers $1.5k–5k [A] |
| 3. 3D garments, 10–30 SKUs | Viewer + pipeline **$60k–150k** [A]; digitizing 20 SKUs × 4 sizes **$12k–50k** [A]; CLO $50/seat/mo, Browzwear $750–3,950/seat/yr [P] | **< $700** (seats, GLB storage/CDN, offline GPU) [A] |
| Build everything in-house instead | **$150k–400k** first year [A] | GPU **$200–2,000** [A] |

### Other costs to plan for

| Item | One-time | Monthly |
|---|---|---|
| Privacy review (Israel Privacy Protection Law, Amendment 13; body photos; minors) | $2k–10k legal [A] | — |
| Terms of use + commission disclosure page | Included above [A] | — |
| Error monitoring (free tier, e.g. Sentry developer plan) | $0 | $0 [A] |
| Apple / Google developer accounts (only if native apps are built later; spec says web first) | Google $25 one-time [A] | Apple $99 / year ≈ $8 [A] |

**Nothing above has been signed up for, enabled or paid.** Every paid line needs your go-ahead first.
