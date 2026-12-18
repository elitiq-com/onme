# ONME: 3D avatar and virtual try-on estimate (separate from MVP)

Status: research estimate, prepared 2026-12-18. **Not part of the MVP scope.**
This covers the spec's personal 3D avatar: rotate 360°, zoom, front/side/back views, change garment size, take off a jacket and keep the shirt. The avatar comes from guided photos or a turn video plus confirmed height and measurements, is exported as GLB with LODs, and is viewed in Three.js. Garment fidelity tiers are covered too.

Conventions:
- **[P]**: published price, fetched from the cited URL on 2026-12-18.
- **[A]**: our rough assumption. The vendor says "contact sales" or has no public price. It is not a quote.
- **[U]**: unverified. Not confirmed from a source we fetched.
- Dev cost assumption **[A]**: one engineer-month costs about $10k–15k fully loaded (Israel/remote mix). Engineer-weeks are given so this can be recalculated.

---

## 1. Approaches at a glance

| | (a) 2D generative try-on | (b) Body-measurement / avatar vendor | (c) 3D garments + cloth simulation | (d) Build it yourself |
|---|---|---|---|---|
| Output | A photo of the user (or a model) wearing the item | Body measurements, sometimes a 3D body/avatar | Simulated 3D garment on a 3D body, per size | Full pipeline under our control |
| True 3D / 360° | No | Partly (body only) | Yes | Yes |
| True size / fit | No. It looks plausible but is not size-aware | Measurements only, no garment | Yes, if graded patterns and fabric data exist | Yes, as good as the garment data |
| Layering (jacket off, shirt stays) | Weak: one garment per call, re-render needed | n/a | Yes, multi-layer sim | Yes, but hard |
| Spec fidelity tier reached | "Product photo only" | Enables the body side of every tier | "Product 3D model" → "validated simulation" | Any tier, slowly |
| Time to pilot | 3–5 weeks | 6–10 weeks | 12–24 weeks (a few SKUs) | 6–12+ months |

---

## 2. Approach details

### (a) 2D generative image try-on APIs

**What it gives.** The API takes one person photo and one garment image and returns a photoreal image of the person wearing the garment. It is not 3D: no rotation, no real size change. Fit is hallucinated, not measured.

**Vendors (verified pricing):**
- **Google Vertex AI Virtual Try-On**: **$0.06 per image** **[P]** (input: 1 person image + 1 clothing image). The API takes `personImage` + `productImages` and returns 1–4 samples (`sampleCount`). Model id `virtual-try-on-001` appears in the docs, and the same page lists Gemini image models. Launch stage (GA/preview), supported garment types and person/minor restrictions are not stated on the page we fetched **[U]**.
- **FASHN.ai API**: **$0.075 per credit** on-demand, minimum purchase $7.50, failed requests not charged **[P]**. `tryon-max` costs 1–3 credits per output depending on mode and resolution, so **about $0.075–0.225 per image** **[P]**. No volume tiers are published. Above on-demand volume it is contact sales **[A]**.
- Others (e.g., Kling, Perfect Corp, open-source IDM-VTON/OOTDiffusion-class models): not checked **[U]**. Open-source try-on models often carry non-commercial licenses. Check each one before use.

**What it needs from us.** A front-facing user photo (adults only), clean garment product images, and **brand permission** to show their product photos in generated composites.

**Quality vs. spec.** It meets only the lowest tier ("product photo only"). It cannot deliver 360°, size change, or measurement-based fit. It is good for engagement and "does this colour/style suit me".

**Licensing / privacy.** Vertex AI: Google does not train on customer data without permission. Default caching of up to 24h is documented for Gemini models, but retention for Imagen/VTO is not stated **[U]**, so get confirmation in the DPA. FASHN: base64 inputs are deleted at request end (1-day backstop). CDN outputs are deleted after 3 days, and base64 outputs are available for 60 min. **Request records are not deleted automatically**; deletion means emailing legal@fashn.ai. FASHN does not train on customer content unless you opt in.

### (b) Body-measurement / avatar-from-photos vendors

**What it gives.** Front and side photos produce body measurements (80+ points for 3DLOOK) and, with some vendors, a 3D body or avatar. This is the "body" half of the spec. It does not dress the avatar in our garments.

- **3DLOOK FitXpress** (API + iOS/Android SDK): Starter **$1,000/mo** with 500 requests, $2.00 per extra request ($10,800/yr). Pro **$1,500/mo** with 1,000 requests, $1.50 per extra request ($14,400/yr), and adds "3D goal visualization". Above that it is custom **[P]**.
- **3DLOOK Mobile Tailor**: Basic **$499/mo** (up to 100 scans), Premium **$999/mo** (up to 500 scans). API/SDK is only listed on Enterprise (custom) **[P]**. The YourFit fitting-room Shopify app is listed as "not currently available" **[P]**.
- **Avaturn**: Pro **$800/mo** with up to 1,000 avatars, then **$0.15 per extra avatar**, including API/SDK and custom garment uploads. Enterprise (custom) adds full body scans **[P]**. The avatar comes from a selfie or 2D photo (stylised and game-ready, with selectable body types). Whether the body matches the user's measurements is not stated **[U]**, so it is likely face-accurate, not body-accurate.
- **Meshcapade**: the homepage now says it is **part of Epic Games and its online platforms have been shut down** (date shown as "April 18th"). The remaining route is a contact form **[P]**. Treat it as **unavailable** as a self-serve avatar API. It was also the SMPL commercial-licence channel (see d).

**What it needs from us.** A guided capture UI (front, side, and back optional) or the vendor SDK, user-confirmed height, consent, and a DPA with a deletion SLA.

**Quality vs. spec.** It gives good measurements for size recommendation and a body for the avatar. 360° viewing and garments still need (c) or (d).

**Licensing.** Per-scan SaaS. Check that we may keep **derived measurements** after the raw photos are deleted, and who owns them **[U]**.

### (c) 3D garment digitization + cloth simulation; 3D fitting-room vendors

**What it gives.** Garments built from patterns in CLO / Browzwear / Style3D, graded per size, simulated on an avatar, and exported (GLB/glTF via the tool, or an offline pipeline) to Three.js. This is the only approach that meets the spec's **"product 3D model"** and **"validated simulation"** tiers, including size change and layering.

- **CLO 3D**: Individual **$50/mo**, Student $25/mo (yearly billing saves 25%). Enterprise is custom / contact sales **[P]**. CLO-SET (cloud sharing/viewer) pricing page returned 403 **[U]**.
- **Browzwear VStitcher**: Freelancer **$75/mo or $750/yr**, Freelancer Plus **$150/mo or $1,500/yr**, Teams **$3,950/yr**. Enterprise is custom **[P]**. A help-centre article says Freelancer excludes plugins and the headless Server Engine **[U]** (seen in search, not fetched). Automated batch simulation therefore likely needs Enterprise.
- **Style3D** (Studio, Fabric, Simulator, Cloud, GoShop): **no public pricing**. "Book a demo / contact us" only **[P]**.
- **3D fitting-room vendors** (e.g., Style.me, avatar from measurements; others such as Bods/Zyler): not verified **[U]**. All are contact sales.

**What it needs from us (the hard part):**
1. **Garment source data per SKU:** brand patterns (DXF-AAMA), grade rules per size, trims, and BOM. Without patterns, a 3D artist rebuilds them from photos and samples, which gives an estimated fit only.
2. **Fabric physics data:** stretch, bending, weight, friction, measured with CLO Fabric Kit / Style3D Fabric or a lab test. Generic presets give "estimated 3D" only.
3. **Brand permission** to create and publish derived 3D assets. Garment files and patterns are brand IP and need a written licence that covers web display and storage.
4. A body per user, from (b) or (d).

**Costs per SKU (no public price lists found):** per-SKU digitization by a 3D studio **[A] $150–600** for a visual 3D model from photos/sample (one size). **[A] $400–1,500** for a pattern-accurate garment with grading and fabric. **[A] +$50–200 per extra size**. Fabric measurement **[A] $50–250 per fabric**. In-house, a skilled CLO technician makes roughly **[A] 1–3 garments/day** when patterns exist.

### (d) Build it yourself

**Stack:** a parametric body model, fitted from measurements and photos. Open pose/shape estimation. Cloth simulation (offline per size, cached). A Three.js viewer with GLB LODs (meshopt/Draco + KTX2 textures).

- **SMPL / SMPL-X licence: non-commercial only.** Any use in a commercial product or service is prohibited. Commercial licensing goes through Max Planck Innovation (smpl@max-planck-innovation.de). The licence pages still also mention Meshcapade, but Meshcapade's platforms have shut down **[P]**. Price unknown **[A]**: budget **$10k–50k/yr or a one-time fee** until quoted.
- **Anny (NAVER LABS Europe)**: body model **and code under Apache 2.0**, covers **infants to elders**, repo github.com/naver/anny **[P]**. Commercial-friendly. It also suits the spec's **generic age avatar for minors** with no photos. Caveat **[U]**: per a search snippet of the PyPI page, an optional "smplx" topology download is non-commercial only. Use the native topology.
- **Pose/shape estimators**: many open HMR-style models are trained on or output SMPL and inherit non-commercial terms **[U]**. Licence review is needed for each model.
- **Cloth simulation**: generic engines can drape. Getting **validated** size fit still requires the pattern + fabric data from (c). DIY does not remove that dependency.
- **GPU** (e.g., Modal, per second): L4 about **$0.74/h**, A10 $0.99/h, L40S $1.99/h, H100 $4.29/h. Team plan $250/mo + compute **[P]**. At **[A] 1–5 GPU-minutes per avatar fit or garment-size sim**, that is about **$0.01–0.10** per job.

**Team:** a 3D/graphics engineer (Three.js, GLB/LOD), an ML/CV engineer (body fitting), a backend engineer, and a part-time technical designer/pattern-maker. Plus licence and privacy counsel.

---

## 3. Timeline and team

| Approach | Pilot timeline | Team | Engineer-weeks [A] |
|---|---|---|---|
| (a) 2D try-on behind a click, with quota | 3–5 weeks | 1 full-stack, 0.5 designer | 4–8 |
| (b) Measurement/avatar vendor + size rec + simple 3D body viewer | 6–10 weeks | 1 full-stack, 1 3D/Three.js, 0.5 designer | 12–20 |
| (c) 3D garments for 10–30 pilot SKUs, sizes + layering in the viewer | 12–24 weeks | Above + 1 CLO/Browzwear technician (or studio) + brand liaison | 24–48 + digitization |
| (d) Own avatar + sim pipeline | 6–12+ months | 3–5 (3D, ML/CV, backend, pattern-maker) | 100–220 |

---

## 4. Cost ranges

| | One-time | Monthly (pilot scale) |
|---|---|---|
| (a) 2D try-on | Dev **$10k–25k** [A] | Vertex $0.06/img or FASHN $0.075–0.225/img [P]. At 5k–20k renders/mo: **$300–4,500** |
| (b) Avatar/measurement vendor | Integration **$30k–60k** [A]. Enterprise onboarding fees unknown [U] | 3DLOOK **$499–1,500/mo** + $1.50–2.00 overage, or Avaturn **$800/mo** + $0.15/avatar [P]. Enterprise/API tiers: [A] $1.5k–5k/mo |
| (c) 3D garments | Viewer + pipeline dev **$60k–150k** [A]. Digitization of 20 SKUs × 4 sizes: **$12k–50k** [A]. Fabric tests **$1k–5k** [A]. Tools: CLO $50/seat/mo, Browzwear $750–3,950/seat/yr [P]. Enterprise / Style3D: contact sales | Tool seats **$50–400** [P]. CDN/storage for GLBs **$20–200** [A]. Offline sim GPU **<$100** [A]. Ongoing digitization per new SKU (see per-SKU [A]) |
| (d) DIY | **$150k–400k** first year (team) [A]. SMPL-X commercial licence: contact sales, [A] $10k–50k, or Anny free (Apache 2.0) | GPU **$200–2,000** [A] at Modal rates [P]. Storage/CDN $50–300 [A] |

Storage note: a GLB avatar at 3 LODs is about **[A] 2–8 MB**, so 10k users is under 100 GB, a negligible cost. Raw photos are not stored (see §6).

---

## 5. Recommended staged path

**Stage 1: 2D try-on behind a click, with quota (after MVP, about 1 month).**
- An "Try it on me" button on a product, for adults only. There is a daily per-user quota (e.g., 3–5) and a global monthly cap.
- Start with Vertex AI ($0.06) and A/B test against FASHN for quality. Use base64 in/out and no output storage bucket.
- Label it clearly as a "visual preview, not a size guarantee".

**Stage 2: measurements and body (about 2–3 months).**
- Guided capture via a measurement vendor (3DLOOK FitXpress is the only one with public API pricing). The user confirms height and measurements.
- Generate the 3D body ourselves with **Anny** (Apache 2.0) from the confirmed measurements. Export GLB + LODs to Three.js with 360°, zoom, and front/side/back presets.
- Minors get the generic Anny age avatar, with no photos and no vendor call.
- Measurements also drive size recommendation, which is directly valuable.

**Stage 3: true 3D garments for a few SKUs (about 3–6 months).**
- Partner with **1–2 brands** that already work in CLO/Browzwear. Sign a written licence for derived 3D assets.
- Pilot 10–30 SKUs × all sizes, plus one jacket + shirt pair to prove layering.
- Simulate offline per size on a small set of body archetypes, then on the user's body when cost allows.

**Stage 4: validated simulation tier.** Only for SKUs with graded patterns + measured fabric. Optional fit heatmaps.

**Decision gates (from the spec; each must pass before the next stage):**
1. **Measured cost per render/avatar:** real vendor and GPU invoices divided by usage, including retries and failed renders.
2. **Net revenue covers it:** attributable net revenue (commission/margin after returns) per try-on user ≥ cost per user × safety margin. Otherwise tighten the quota or stop.
3. **Returns and satisfaction:** return rate and "fit as expected" survey for try-on users vs. control, and CSAT of the feature. Continue only on a measurable improvement.
4. Also: brand permission secured for each SKU, and vendor DPA signed with the deletion SLA verified.

---

## 6. Privacy constraints

- **Body photos are sensitive.** Explicit, separate consent is needed, with a stated purpose, vendor list and retention. Israeli Privacy Protection Law obligations (Amendment 13), and GDPR where relevant, need counsel review **[U]**.
- **Raw photos/video are deleted within 24h** of processing, on our side and at every vendor. Keep only the derived measurements and the avatar mesh, and only with consent. Both are deletable on request and on account deletion.
- **No minors' photos.** Age gate before any capture. Under-18 accounts get the capture UI and photo upload disabled on the server side (not just hidden), with a generic age avatar only.
- **The vendor must contractually cover deletion.** A DPA with deletion ≤24h, no training on our data, sub-processor list, and data region.
  - FASHN: inputs meet this (base64, 1-day backstop) and outputs can be kept to 60 min. **Request records persist** until a manual request to legal@fashn.ai, so negotiate this before use.
  - Vertex AI: no training without permission. VTO-specific retention is not documented on the page we fetched, so get written confirmation and keep request logging off.
  - 3DLOOK / Avaturn: retention terms not reviewed **[U]**.
- Never put photos or measurements in URLs. Use short-lived signed uploads, and send no storage URIs to vendors when base64 is possible.

---

## 7. Could not verify

- Vertex VTO launch stage, garment-type limits, minor/person-generation policy, and VTO data retention.
- FASHN volume/enterprise pricing and a zero-retention option.
- CLO-SET, Style3D, Browzwear Enterprise and 3DLOOK Enterprise pricing (contact sales). SMPL-X commercial licence fee.
- Per-SKU digitization market prices: all [A].
- Avaturn body accuracy vs. measurements, and Avaturn/3DLOOK data retention.
- Meshcapade's exact shutdown year and what Epic offers commercially now.
- Licences of specific open pose/shape and 2D try-on models. Anny's optional non-commercial topology (seen only in a search snippet).

## Sources (all accessed 2026-12-18)

- Google Vertex AI generative AI pricing (Virtual Try-On $0.06): https://cloud.google.com/vertex-ai/generative-ai/pricing
- Vertex AI Virtual Try-On docs: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/image/generate-virtual-try-on-images
- Vertex AI data governance: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/data-governance
- FASHN pricing: https://fashn.ai/pricing
- FASHN tryon-max credits: https://docs.fashn.ai/api-reference/tryon-max
- FASHN data retention: https://docs.fashn.ai/api-overview/data-retention-privacy
- 3DLOOK pricing: https://3dlook.ai/pricing/
- 3DLOOK YourFit Shopify listing: https://apps.shopify.com/yourfit-by-3dlook
- Avaturn pricing: https://avaturn.me/pricing
- Avaturn product page: https://avaturn.me/
- Meshcapade homepage (Epic Games / shutdown notice): https://meshcapade.com/
- SMPL-X model licence: https://smpl-x.is.tue.mpg.de/modellicense.html
- SMPL model licence: https://smpl.is.tue.mpg.de/modellicense.html
- Anny paper (Apache 2.0): https://arxiv.org/abs/2511.03589 (repo: https://github.com/naver/anny, not fetched)
- CLO 3D pricing: https://www.clo3d.com/en/pricing
- Browzwear pricing: https://browzwear.com/pricingplans
- Style3D homepage (no pricing): https://www.style3d.com/
- Modal GPU pricing: https://modal.com/pricing
- Tried but not accessible: https://meshcapade.com/pricing (403), https://www.clo-set.com/pricing (403), https://www.style3d.com/pricing (404)
