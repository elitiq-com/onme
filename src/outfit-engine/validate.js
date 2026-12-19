import { COLORS, DEPARTMENTS, FITS, ITEM_CATEGORIES, ONE_SIZE, STYLES } from './constants.js'

/**
 * Returns a list of human-readable problems with a catalog. Empty list = valid.
 * Used by `npm run catalog:validate` and by the tests.
 */
export function validateCatalog(catalog) {
  const problems = []
  if (!catalog || !Array.isArray(catalog.items) || !Array.isArray(catalog.merchants)) {
    return ['catalog must have "items" and "merchants" arrays']
  }
  const merchantIds = new Set()
  for (const m of catalog.merchants) {
    if (!m.id || merchantIds.has(m.id)) problems.push(`merchant id missing or duplicated: ${m.id}`)
    merchantIds.add(m.id)
    if (!Number.isInteger(m.shippingMinor) || m.shippingMinor < 0) problems.push(`merchant ${m.id}: shippingMinor must be an integer ≥ 0`)
    if (m.freeShippingOverMinor != null && (!Number.isInteger(m.freeShippingOverMinor) || m.freeShippingOverMinor < 0))
      problems.push(`merchant ${m.id}: freeShippingOverMinor must be an integer ≥ 0 or null`)
  }
  const ids = new Set()
  for (const i of catalog.items) {
    const at = `item ${i.id ?? '(no id)'}`
    if (!i.id || ids.has(i.id)) problems.push(`${at}: id missing or duplicated`)
    ids.add(i.id)
    if (!i.name) problems.push(`${at}: name missing`)
    if (!ITEM_CATEGORIES.includes(i.category)) problems.push(`${at}: unknown category "${i.category}"`)
    if (!DEPARTMENTS.includes(i.department)) problems.push(`${at}: unknown department "${i.department}"`)
    if (!merchantIds.has(i.merchantId)) problems.push(`${at}: unknown merchantId "${i.merchantId}"`)
    if (!Number.isInteger(i.priceMinor) || i.priceMinor <= 0) problems.push(`${at}: priceMinor must be a positive integer (agorot)`)
    if (i.originalPriceMinor != null && (!Number.isInteger(i.originalPriceMinor) || i.originalPriceMinor <= 0)) problems.push(`${at}: originalPriceMinor must be a positive integer (agorot) or null`)
    if (i.currency !== 'ILS') problems.push(`${at}: currency must be ILS`)
    if (!Array.isArray(i.colors) || !i.colors.length || i.colors.some((c) => !COLORS.includes(c)))
      problems.push(`${at}: colors must be a non-empty list from ${COLORS.join(', ')}`)
    if (i.fit != null && !FITS.includes(i.fit)) problems.push(`${at}: unknown fit "${i.fit}"`)
    if (!Array.isArray(i.styles) || i.styles.some((s) => !STYLES.includes(s))) problems.push(`${at}: styles must be from ${STYLES.join(', ')}`)
    const sizes = i.sizes && typeof i.sizes === 'object' ? Object.entries(i.sizes) : []
    if (!sizes.length) problems.push(`${at}: sizes must map size → stock`)
    for (const [s, n] of sizes) if (!Number.isInteger(n) || n < 0) problems.push(`${at}: stock for size ${s} must be an integer ≥ 0`)
    if (i.category === 'accessory' && sizes.some(([s]) => s !== ONE_SIZE)) problems.push(`${at}: accessories use the single size "${ONE_SIZE}"`)
    if (!i.image || !(/^https:\/\//.test(i.image) || /^images\/placeholders\/\w+\.svg$/.test(i.image)))
      problems.push(`${at}: image must be an https URL or a placeholder path`)
    if (!/^https:\/\//.test(i.sourceUrl || '')) problems.push(`${at}: sourceUrl must be an https URL`)
    if (i.deepLink != null && !/^https:\/\//.test(i.deepLink)) problems.push(`${at}: deepLink must be an https URL or null`)
  }
  return problems
}
