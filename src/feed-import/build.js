// Turns adapter rows (one row per size variant) into ONME catalog items.
// Pure: no network, no file system, no clock (the caller passes `now`).
import { CATEGORIES, DEPARTMENTS, ITEM_CATEGORIES } from '../outfit-engine/constants.js'
import { isBabySize, isToddler, normalizeCategory, normalizeColors, normalizeDepartments, normalizeSize, stableId } from './normalize.js'

/**
 * Adapter row shape (what every network adapter must return):
 * { variantId, groupId, name, brand, categoryText, genderText, colorText, sizeText,
 *   priceMinor, originalPriceMinor, currency, inStock (true|false|null), stockQty (int|null),
 *   productUrl, deepLink, imageUrl, updatedAt (ISO|null) }
 */

export const DROP = {
  CURRENCY: 'currency is not ILS',
  PRICE: 'missing or invalid price',
  CATEGORY: 'category not used (swimwear, underwear, socks, playsuits…) or not recognised',
  DEPARTMENT: 'not a men, women or kids (2+) item (baby, maternity)',
  COLOR: 'color not recognised',
  SIZE: 'size label not understood (no conversion without a size chart)',
  STOCK: 'stock status unknown',
  LINK: 'missing https product link',
}

const IMAGE_RIGHTS_LABEL = { unreviewed: 'unreviewed', forbidden: 'forbidden' }

/**
 * Minimum items per category before a department is offered (otherwise the engine cannot build a look).
 * Applies to the five standard categories only: dresses and jumpsuits are optional (decision D35),
 * so a department is never dropped for lacking them.
 */
export const MIN_PER_CATEGORY = 3

/**
 * @param {Array} rows      adapter rows
 * @param {object} source   { id, merchant: { id, name, url, shippingMinor, freeShippingOverMinor }, shoeSystem,
 *                            imageRights: "allowed" | "unreviewed" | "forbidden" }
 * @returns {{ items, report }}
 */
export function buildItems(rows, source) {
  // D41: the store's photos are used only when a person recorded that its programme terms allow it.
  // A missing or unknown value counts as not allowed.
  const photos = source.imageRights === 'allowed'
  const report = {
    source: source.id,
    rows: rows.length,
    kept: 0,
    dropped: {},
    images: photos ? 'photos' : `placeholders (rights ${IMAGE_RIGHTS_LABEL[source.imageRights] || 'not recorded'})`,
  }
  const drop = (why) => (report.dropped[why] = (report.dropped[why] || 0) + 1)
  const groups = new Map()

  for (const r of rows) {
    if (r.currency !== 'ILS') { drop(DROP.CURRENCY); continue }
    if (!Number.isInteger(r.priceMinor) || r.priceMinor <= 0) { drop(DROP.PRICE); continue }
    const category = normalizeCategory(r.categoryText, r.name)
    if (!category) { drop(DROP.CATEGORY); continue }
    const depts = normalizeDepartments(r.genderText, r.categoryText, r.name)
    if (!depts) { drop(DROP.DEPARTMENT); continue }
    const colors = normalizeColors(r.colorText) || normalizeColors(r.name)
    if (!colors) { drop(DROP.COLOR); continue }
    const kids = depts.includes('kids')
    // Kids means about 2–14 (D40): baby sizes, and toddler rows not shown to be 2Y+, are dropped.
    if (kids && isBabySize(r.sizeText, category, { toddler: isToddler(r.genderText, r.categoryText, r.name) })) { drop(DROP.DEPARTMENT); continue }
    const size = normalizeSize(r.sizeText, category, { shoeSystem: source.shoeSystem, kids })
    if (!size) { drop(DROP.SIZE); continue }
    if (r.inStock == null && r.stockQty == null) { drop(DROP.STOCK); continue }
    const url = /^https:\/\//.test(r.productUrl || '') ? r.productUrl : /^https:\/\//.test(r.deepLink || '') ? r.deepLink : null
    if (!url) { drop(DROP.LINK); continue }
    const stock = Number.isInteger(r.stockQty) ? Math.max(0, r.stockQty) : r.inStock ? 1 : 0

    for (const department of depts) {
      const key = `${source.id}|${department}|${r.groupId || `${r.name}|${colors[0]}`}`
      let g = groups.get(key)
      if (!g) {
        g = {
          id: `${source.id}-${stableId(key)}`,
          name: r.name,
          brand: r.brand || null,
          category,
          department,
          merchantId: source.merchant.id,
          prices: [],
          originalPrices: [],
          currency: 'ILS',
          colors,
          fit: null,
          styles: [],
          sizes: {},
          image: photos && !kids && /^https:\/\//.test(r.imageUrl || '') ? r.imageUrl : `images/placeholders/${category}.svg`,
          sourceUrl: url,
          deepLink: /^https:\/\//.test(r.deepLink || '') ? r.deepLink : null,
          network: source.network,
          checkedAt: r.updatedAt || null,
        }
        groups.set(key, g)
      }
      g.sizes[size] = (g.sizes[size] || 0) + stock
      g.prices.push(r.priceMinor)
      g.originalPrices.push(r.originalPriceMinor)
      if (r.updatedAt && (!g.checkedAt || r.updatedAt > g.checkedAt)) g.checkedAt = r.updatedAt
    }
    report.kept++
  }

  const items = [...groups.values()].map(({ prices, originalPrices, ...g }) => {
    // One price per item: the highest variant price, so a look never costs more than shown.
    const priceMinor = Math.max(...prices)
    // Use the lowest original price only when all variants have a valid one.
    const originalPriceMinor = originalPrices.every((p) => Number.isInteger(p) && p > 0)
      ? Math.min(...originalPrices) : null
    return { ...g, priceMinor, originalPriceMinor, priceVaries: Math.min(...prices) !== priceMinor }
  })
  report.items = items.length
  return { items, report }
}

/**
 * Merges items from all sources into a catalog and decides which departments
 * have enough coverage to be offered.
 * @param {Array<{items, report, source}>} parts
 * @param {string} now ISO time of the import run
 */
export function buildCatalog(parts, now, { sample = false } = {}) {
  const items = parts.flatMap((p) => p.items)
  const coverage = {}
  for (const d of DEPARTMENTS) {
    coverage[d] = Object.fromEntries(ITEM_CATEGORIES.map((c) => [c, items.filter((i) => i.department === d && i.category === c).length]))
  }
  const departments = DEPARTMENTS.filter((d) => CATEGORIES.every((c) => coverage[d][c] >= MIN_PER_CATEGORY))
  const checked = items.map((i) => i.checkedAt).filter(Boolean).sort()
  return {
    version: now.slice(0, 10),
    source: sample ? 'sample-feed' : 'affiliate-feed',
    note: sample
      ? 'Built from SYNTHETIC sample feeds for testing the importer. Not real products.'
      : 'Built from affiliate product feeds. Prices and availability may change; check in the store before paying.',
    importedAt: now,
    oldestCheckedAt: checked[0] || now,
    currency: 'ILS',
    departments,
    coverage,
    merchants: parts.map((p) => ({ ...p.source.merchant, network: p.source.network, mock: false })),
    items: items.filter((i) => departments.includes(i.department)),
    reports: parts.map((p) => p.report),
  }
}
