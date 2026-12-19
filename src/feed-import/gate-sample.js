// Draws the variants a person checks by hand against the store pages (spec §00 / §12 gate).
// Pure: no network, no file system, no clock. The same catalog and seed give the same draw.

export const GATE_SAMPLE_SIZE = 30

/** Small seeded PRNG (mulberry32): returns a function giving floats in [0, 1). */
export function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Picks up to `perMerchant` random item + size pairs per merchant. Only sizes with stock > 0
 * are candidates. A merchant with fewer pairs gets all of them (`short: true`).
 * @param {{items: Array, merchants?: Array}} catalog
 * @param {{seed: number, perMerchant?: number}} opts
 * @returns {Array<{merchantId, merchantName, available, picked, short, rows}>}
 */
export function pickGateSample(catalog, { seed, perMerchant = GATE_SAMPLE_SIZE }) {
  if (!Number.isInteger(seed)) throw new Error('seed must be an integer')
  const names = new Map((catalog.merchants || []).map((m) => [m.id, m.name]))
  const byMerchant = new Map()
  for (const m of catalog.merchants || []) byMerchant.set(m.id, [])
  for (const item of catalog.items) {
    if (!byMerchant.has(item.merchantId)) byMerchant.set(item.merchantId, [])
    byMerchant.get(item.merchantId).push(item)
  }

  return [...byMerchant.keys()].sort().map((merchantId) => {
    // A pair is identified by item id + size and is listed at most once.
    const seen = new Set()
    const pairs = []
    const items = [...byMerchant.get(merchantId)].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (const item of items) {
      for (const size of Object.keys(item.sizes || {}).sort()) {
        const stock = item.sizes[size]
        const key = `${item.id}\u0000${size}`
        if (!(stock > 0) || seen.has(key)) continue
        seen.add(key)
        pairs.push({
          itemId: item.id,
          name: item.name,
          size,
          priceMinor: item.priceMinor,
          stock,
          checkedAt: item.checkedAt ?? null,
          sourceUrl: item.sourceUrl ?? null,
          colors: item.colors,
          category: item.category,
          department: item.department,
        })
      }
    }

    // Seed per merchant, so adding a store does not change another store's draw.
    const rand = seededRandom(seed ^ hash(merchantId))
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[pairs[i], pairs[j]] = [pairs[j], pairs[i]]
    }
    const rows = pairs.slice(0, perMerchant)
    return {
      merchantId,
      merchantName: names.get(merchantId) || merchantId,
      available: pairs.length,
      picked: rows.length,
      short: pairs.length < perMerchant,
      rows,
    }
  })
}

function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()

/** Markdown: one table per store with empty columns for the person who checks. */
export function formatGateSample(draw, { seed, perMerchant = GATE_SAMPLE_SIZE } = {}) {
  const out = [`Seed: ${seed} (repeat the same draw with --seed ${seed})`, '']
  for (const m of draw) {
    out.push(`## ${m.merchantName} (${m.merchantId})`, '')
    out.push(
      m.short
        ? `Only ${m.available} in-stock item + size pair(s) in the catalog (fewer than ${perMerchant}): all of them are listed.`
        : `${m.picked} of ${m.available} in-stock item + size pairs, drawn at random.`,
      '',
    )
    out.push(
      '| # | item id | name | size label | catalog price (ILS) | catalog stock | checkedAt | sourceUrl | store price | store size label | store stock | color/category right? | match (yes/no) | note |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    )
    m.rows.forEach((r, i) => {
      out.push(
        `| ${i + 1} | ${cell(r.itemId)} | ${cell(r.name)} | ${cell(r.size)} | ${(r.priceMinor / 100).toFixed(2)} | ${r.stock} | ${cell(r.checkedAt)} | ${cell(r.sourceUrl)} |  |  |  |  |  |  |`,
      )
    })
    out.push('')
  }
  return out.join('\n')
}
