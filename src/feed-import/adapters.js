// Network adapters: raw feed text → adapter rows (one per size variant).
// Each field lists candidate column names in priority order; the first non-empty
// one wins. Names come from the networks' documentation (see docs/phase2-feeds.md).
import { parseCsv } from './csv.js'
import { toMinor } from './normalize.js'

const pick = (row, names) => {
  for (const n of names) {
    const v = row[n]
    if (v != null && String(v).trim() !== '') return v
  }
  return null
}
const int = (v) => (v == null || v === '' || !/^-?\d+$/.test(String(v).trim()) ? null : Number(v))
const iso = (v) => {
  if (!v) return null
  const d = new Date(String(v).replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

// ───────────── Awin (publisher "Legacy" CSV feed from Create-a-Feed, often gzip) ─────────────
// Column names: Awin "Feed Column Descriptions" + help.awin.com (see docs/phase2-feeds.md).
// The fashion vertical columns are documented without a prefix (size, suitable_for);
// the "Fashion:" spellings are kept only as a fallback.
// The Legacy feed has no variant-group id: parent_product_id means *bundled* products, so it is
// NOT used. Variants are grouped by name + colour unless an Enhanced-feed item_group_id exists.
export const AWIN_FIELDS = {
  variantId: ['aw_product_id', 'merchant_product_id'],
  groupId: ['item_group_id'],
  name: ['product_name'],
  brand: ['brand_name'],
  categoryText: ['merchant_category', 'merchant_product_category_path', 'category_name', 'product_type'],
  genderText: ['suitable_for', 'Fashion:suitable_for'],
  colorText: ['colour', 'Fashion:colour'],
  sizeText: ['size', 'Fashion:size'],
  price: ['search_price', 'store_price'],
  originalPrice: ['rrp_price', 'product_price_old'],
  currency: ['currency'],
  stockQty: ['stock_quantity'],
  productUrl: ['merchant_deep_link'],
  deepLink: ['aw_deep_link'],
  imageUrl: ['merchant_image_url', 'large_image', 'aw_image_url'],
  updatedAt: ['last_updated'],
}

/**
 * Awin in_stock: "1 or 0; blank means no stock; any other text means in stock".
 * A missing column means unknown. pre_order = 1 means not available now (spec §08).
 */
function awinInStock(r) {
  if (/^(1|y|yes|true)$/i.test(String(r.pre_order ?? '').trim())) return false
  if (!('in_stock' in r)) return null
  const v = String(r.in_stock).trim()
  if (v === '' || v === '0') return false
  return true
}

/** "S:0|M:0|XL:13" (size_stock_amount) or "XS:available|S:sold out" (size_stock_status) → [[size, qty|bool]]. */
function sizeStockPairs(r) {
  const amount = String(r.size_stock_amount ?? '').trim()
  if (amount) return amount.split('|').map((p) => p.split(':')).filter((p) => p.length === 2).map(([s, n]) => [s.trim(), int(n)])
  const status = String(r.size_stock_status ?? '').trim()
  if (status) return status.split('|').map((p) => p.split(':')).filter((p) => p.length === 2).map(([s, v]) => [s.trim(), /available|in ?stock|^1$/i.test(v.trim())])
  return null
}

export function awin(text) {
  return parseCsv(text).flatMap((r) => {
    const f = Object.fromEntries(Object.entries(AWIN_FIELDS).map(([k, names]) => [k, pick(r, names)]))
    const base = {
      variantId: f.variantId,
      groupId: f.groupId,
      name: f.name,
      brand: f.brand,
      categoryText: f.categoryText,
      genderText: f.genderText,
      colorText: f.colorText,
      sizeText: f.sizeText,
      priceMinor: toMinor(f.price),
      originalPriceMinor: toMinor(f.originalPrice),
      currency: (f.currency || '').toUpperCase(),
      inStock: awinInStock(r),
      stockQty: int(f.stockQty),
      productUrl: f.productUrl,
      deepLink: f.deepLink,
      imageUrl: f.imageUrl,
      updatedAt: iso(f.updatedAt),
    }
    // One row can carry every size: expand it into one row per size.
    const pairs = sizeStockPairs(r)
    if (!pairs) return [base]
    const preOrder = base.inStock === false && /^(1|y|yes|true)$/i.test(String(r.pre_order ?? '').trim())
    return pairs.map(([size, v]) => ({
      ...base,
      sizeText: size,
      stockQty: preOrder ? 0 : typeof v === 'number' ? v : null,
      inStock: preOrder ? false : typeof v === 'boolean' ? v : v == null ? null : v > 0,
    }))
  })
}

// ───────────── Impact (Partner API v16 catalog items, JSON) ─────────────
// Item schema: integrations.impact.com/partner-api-reference/reference/catalogs/models.
// Url is already the tracking URL for the partner account. Items carry no update time,
// so the importer copies the catalog's DateLastUpdated into _DateLastUpdated.
// Accepts one API page { Items: [...] } or an array of pages / items.
export const IMPACT_FIELDS = {
  variantId: ['CatalogItemId', 'Id'],
  groupId: ['ItemGroupId', 'ParentSku'],
  name: ['Name'],
  brand: ['Manufacturer'],
  categoryText: ['Category', 'SubCategory', 'OriginalFormatCategory'],
  genderText: ['Gender'],
  ageGroup: ['AgeGroup'],
  colorText: ['Colors'],
  sizeText: ['Size'],
  price: ['CurrentPrice', 'OriginalPrice'],
  originalPrice: ['OriginalPrice'],
  currency: ['Currency'],
  stock: ['StockAvailability'],
  url: ['Url'],
  imageUrl: ['ImageUrl'],
  updatedAt: ['_DateLastUpdated'],
}

export function impact(text) {
  const data = JSON.parse(text)
  const items = Array.isArray(data) ? data.flatMap((p) => (Array.isArray(p?.Items) ? p.Items : [p])) : data.Items || []
  return items.map((r) => {
    const f = Object.fromEntries(Object.entries(IMPACT_FIELDS).map(([k, names]) => [k, pick(r, names)]))
    const stock = f.stock == null ? null : String(f.stock)
    return {
      variantId: f.variantId,
      groupId: f.groupId,
      name: f.name,
      brand: f.brand,
      categoryText: f.categoryText,
      // AgeGroup Kids → kids; Toddler → kids only in sizes from 2Y up; Newborn/Infant → dropped (D39).
      genderText: [f.genderText, f.ageGroup].filter(Boolean).join(' '),
      colorText: Array.isArray(f.colorText) ? f.colorText.join('/') : f.colorText,
      sizeText: f.sizeText,
      priceMinor: toMinor(f.price),
      originalPriceMinor: toMinor(f.originalPrice),
      currency: (f.currency || '').toUpperCase(),
      // InStock / LimitedAvailability = available. PreOrder / BackOrder / OutOfStock = not (spec §08).
      inStock: stock == null ? null : /^(in ?stock|limited ?availability)$/i.test(stock),
      stockQty: null,
      productUrl: f.url,
      deepLink: f.url,
      imageUrl: f.imageUrl,
      updatedAt: iso(f.updatedAt),
    }
  })
}

export const adapters = { awin, impact }
