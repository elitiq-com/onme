// Builds src/data/catalog.feed.json from affiliate product feeds.
//
//   npm run feeds:import   real feeds: enabled sources whose URL env var is set (CI secrets)
//   npm run feeds:sample   synthetic sample feeds in test/fixtures/feeds (no network)
//
// Exit codes: 0 = catalog written (or nothing configured), 1 = a configured feed failed
// or the result is invalid. In CI a failure stops the deploy, so the last good site stays up.
//
// Store health (src/feed-import/health.js) only warns, it never fails the import: a store whose
// newest data is over 48 hours old, or whose item count fell by more than 30% since the previous
// successful import. Warnings go to the log, the job summary, and the step output `health_warnings`
// (JSON), which the `alert` job in deploy.yml turns into a GitHub issue comment on scheduled runs.
// The previous counts live in FEED_HEALTH_STATE (default .feed-state/counts.json); CI keeps that
// file in the Actions cache. It is written only after a fully successful, non-sample import.
import { readFileSync, writeFileSync, rmSync, mkdirSync, appendFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { adapters } from '../src/feed-import/adapters.js'
import { getWithRetry, fetchImpact } from '../src/feed-import/fetch.js'
import { buildItems, buildCatalog } from '../src/feed-import/build.js'
import { storeStats, checkHealth, describeWarning } from '../src/feed-import/health.js'
import { validateCatalog } from '../src/outfit-engine/validate.js'

const root = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const OUT = root('src/data/catalog.feed.json')
const STATE = process.env.FEED_HEALTH_STATE || root('.feed-state/counts.json')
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

// Report parsed stores even if another feed failed or the catalog fails coverage.
const now = new Date().toISOString()
const counts = !sample && parts.length ? reportHealth() : null
if (failed) process.exit(1)

const catalog = buildCatalog(parts, now, { sample })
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

if (counts) {
  mkdirSync(dirname(STATE), { recursive: true })
  writeFileSync(STATE, JSON.stringify({ importedAt: now, counts }) + '\n')
}

function readPrevious() {
  try {
    const { counts } = JSON.parse(readFileSync(STATE, 'utf8'))
    return counts && typeof counts === 'object' ? counts : null
  } catch {
    return null // first run, or the cache was evicted: there is nothing to compare with yet
  }
}

function reportHealth() {
  const stores = Object.fromEntries(parts.map((p) => [p.source.id, storeStats(p.items)]))
  const warnings = checkHealth({ stores, previous: readPrevious(), now })
  const lines = warnings.map(describeWarning)
  for (const l of lines) console.warn(`::warning title=Feed health::${l}`)
  if (!lines.length) console.log('Store health: ok (data under 48 h old, item counts within 30% of the previous import).')
  if (process.env.GITHUB_STEP_SUMMARY && lines.length) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Feed health warnings\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`)
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `health_warnings=${JSON.stringify(warnings)}\n`)
  }
  return Object.fromEntries(Object.entries(stores).map(([id, s]) => [id, s.count]))
}
