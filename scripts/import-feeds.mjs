// Builds src/data/catalog.feed.json from affiliate product feeds.
//
//   npm run feeds:import   real feeds: enabled sources whose URL env var is set (CI secrets)
//   npm run feeds:sample   synthetic sample feeds in test/fixtures/feeds (no network)
//
// Exit codes: 0 = catalog written (or nothing configured), 1 = a configured feed failed
// or the result is invalid. In CI a failure stops the deploy, so the last good site stays up.
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { adapters } from '../src/feed-import/adapters.js'
import { getWithRetry, fetchImpact } from '../src/feed-import/fetch.js'
import { buildItems, buildCatalog } from '../src/feed-import/build.js'
import { validateCatalog } from '../src/outfit-engine/validate.js'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const OUT = root('src/data/catalog.feed.json')
const sample = process.argv.includes('--sample')
const config = JSON.parse(readFileSync(root('feeds/sources.json'), 'utf8'))

/** A source runs when it is enabled and its credentials are present in the environment. */
function ready(s) {
  if (!s.enabled) return false
  if (s.network === 'impact') return Boolean(s.catalogId && process.env[s.sidEnv] && process.env[s.tokenEnv])
  return Boolean(process.env[s.urlEnv])
}

function checkMerchant(m) {
  const missing = ['id', 'name', 'url'].filter((k) => !m[k])
  if (!Number.isInteger(m.shippingMinor)) missing.push('shippingMinor')
  if (m.freeShippingOverMinor != null && !Number.isInteger(m.freeShippingOverMinor)) missing.push('freeShippingOverMinor')
  return missing
}

const list = sample ? config.samples : config.sources.filter(ready)
const skipped = sample ? [] : config.sources.filter((s) => !ready(s)).map((s) => s.id)
if (!list.length) {
  rmSync(OUT, { force: true })
  console.log(`No feed configured (skipped: ${skipped.join(', ') || 'none'}). The app will use the mock catalog.`)
  process.exit(0)
}

const parts = []
let failed = false
for (const source of list) {
  const missing = checkMerchant(source.merchant)
  if (missing.length) {
    console.error(`✗ ${source.id}: fill ${missing.join(', ')} in feeds/sources.json first (from the store's Israel delivery page).`)
    failed = true
    continue
  }
  const adapter = adapters[source.network]
  if (!adapter) {
    console.error(`✗ ${source.id}: no adapter for network "${source.network}"`)
    failed = true
    continue
  }
  try {
    const text = source.file
      ? readFileSync(root(source.file), 'utf8')
      : source.network === 'impact'
        ? await fetchImpact(source, process.env[source.sidEnv], process.env[source.tokenEnv])
        : await getWithRetry(process.env[source.urlEnv])
    const rows = adapter(text)
    const { items, report } = buildItems(rows, source)
    parts.push({ source, items, report })
    console.log(`✓ ${source.id}: ${report.rows} rows → ${report.items} items, images: ${report.images}`)
    for (const [why, n] of Object.entries(report.dropped)) console.log(`    dropped ${n}: ${why}`)
  } catch (e) {
    // Never print the URL or credentials: they contain the network's keys.
    console.error(`✗ ${source.id}: ${e.message}`)
    failed = true
  }
}
if (failed) process.exit(1)

const catalog = buildCatalog(parts, new Date().toISOString(), { sample })
console.log('Coverage (items per category):')
console.table(catalog.coverage)
if (!catalog.departments.length) {
  console.error('✗ No department has enough items in every category. Not writing the catalog; the app keeps the mock data.')
  rmSync(OUT, { force: true })
  process.exit(1)
}
const problems = validateCatalog(catalog)
if (problems.length) {
  console.error(`✗ ${problems.length} problem(s) in the built catalog:`)
  for (const p of problems.slice(0, 20)) console.error('  - ' + p)
  process.exit(1)
}
writeFileSync(OUT, JSON.stringify(catalog) + '\n')
console.log(`Wrote ${catalog.items.length} items for ${catalog.departments.join(' + ')} → src/data/catalog.feed.json`)
