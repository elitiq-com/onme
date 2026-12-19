// Release gate: runs N random outfit requests against the catalog the app would ship
// and fails on any look that breaks a hard rule (issue #14).
//   npm run looks:check                      1,000 requests, default seed
//   node scripts/check-looks.mjs --seed 7 --n 200
// Checked on every look (the best one and every alternative):
//   budget       total incl. shipping is recomputed and must be <= budget and equal the reported total
//   size         every item has stock > 0 in the profile's exact size (accessories: ONE); skipped in guest mode
//   color        in "only" mode with colors chosen, every item has at least one chosen color
// "No outfit" results (budget too low, size or color unavailable) are allowed.
// Pure Node, no network. Catalog choice mirrors src/data/index.js.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { COLORS, DEPARTMENTS, SIZED_CATEGORIES, buildOutfit, costOf, sizeFor, stockOf } from '../src/outfit-engine/index.js'

export const DEFAULT_SEED = 14
export const DEFAULT_N = 1000

const dataFile = (name) => fileURLToPath(new URL(`../src/data/${name}`, import.meta.url))

/** The catalog the app ships: the feed catalog if present and non-empty, else the mock one. */
export function loadCatalog() {
  const feedPath = dataFile('catalog.feed.json')
  if (existsSync(feedPath)) {
    const feed = JSON.parse(readFileSync(feedPath, 'utf8'))
    if (Array.isArray(feed.departments) && feed.departments.length) return feed
  }
  const mock = JSON.parse(readFileSync(dataFile('catalog.json'), 'utf8'))
  return { ...mock, source: 'mock', departments: DEPARTMENTS.filter((d) => mock.items.some((i) => i.department === d)) }
}

/** mulberry32: small seeded PRNG. */
export function makeRng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)]

/** One random request: { input, guest }. */
export function randomRequest(catalog, rng) {
  const department = pick(rng, catalog.departments)
  const items = catalog.items.filter((i) => i.department === department)
  const guest = rng() < 0.1
  const profile = { department, sizes: {}, fit: null }
  if (!guest) {
    for (const category of SIZED_CATEGORIES) {
      const sizes = [...new Set(items.filter((i) => i.category === category).flatMap((i) => Object.keys(i.sizes)))]
      // Occasionally leave one size out: that exercises the "size unknown" path.
      if (sizes.length && rng() > 0.05) profile.sizes[category] = pick(rng, sizes)
    }
  }
  // Budget 80 ₪ .. 3,000 ₪, log-uniform: tight budgets are common, generous ones still occur.
  const budgetMinor = Math.round(8000 * Math.exp(rng() * Math.log(300000 / 8000)))
  const colors = []
  for (let k = Math.floor(rng() * 4); k > 0; k--) colors.push(pick(rng, COLORS))
  const prefs = {
    budgetMinor,
    colors: [...new Set(colors)],
    colorMode: rng() < 0.5 ? 'only' : 'prefer',
    mode: rng() < 0.7 ? 'full' : 'basic',
  }
  return { input: { catalog, profile, prefs }, guest }
}

/** Violations of one look. A violation is { type, detail }. */
export function checkLook(look, request, merchants) {
  const { profile, prefs } = request.input
  const out = []
  const items = look.items.map((x) => x.item)
  const cost = costOf(items, merchants)
  if (cost.totalMinor > prefs.budgetMinor) out.push({ type: 'over-budget', detail: `total ${cost.totalMinor} > budget ${prefs.budgetMinor}` })
  if (cost.totalMinor !== look.totalMinor) out.push({ type: 'total-mismatch', detail: `recomputed ${cost.totalMinor}, reported ${look.totalMinor}` })
  for (const { category, item } of look.items) {
    if (!request.guest) {
      const size = sizeFor(category, profile)
      if (size != null && stockOf(item, size) <= 0) out.push({ type: 'out-of-stock-size', detail: `${item.id} (${category}) has no stock in size ${size}` })
    }
    if (prefs.colorMode === 'only' && prefs.colors.length && !item.colors.some((c) => prefs.colors.includes(c))) {
      out.push({ type: 'color-outside-only', detail: `${item.id} colors [${item.colors}] not in [${prefs.colors}]` })
    }
  }
  return out
}

export function runChecks(catalog, { seed = DEFAULT_SEED, n = DEFAULT_N } = {}) {
  const rng = makeRng(seed)
  const merchants = Object.fromEntries(catalog.merchants.map((m) => [m.id, m]))
  const summary = { seed, requests: n, looks: 0, noOutfit: 0, looksChecked: 0, failures: {}, failing: [] }
  for (let r = 0; r < n; r++) {
    const request = randomRequest(catalog, rng)
    const res = buildOutfit(request.input)
    if (!res.ok) {
      summary.noOutfit++
      continue
    }
    summary.looks++
    const violations = []
    // `ranked` holds the best look first, then the alternatives.
    for (const look of res.ranked) {
      summary.looksChecked++
      violations.push(...checkLook(look, request, merchants))
    }
    if (violations.length) {
      for (const v of violations) summary.failures[v.type] = (summary.failures[v.type] || 0) + 1
      summary.failing.push({ request: r, department: request.input.profile.department, guest: request.guest, profile: request.input.profile.sizes, prefs: request.input.prefs, violations: violations.slice(0, 3) })
    }
  }
  return summary
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  if (i < 0) return fallback
  const v = Number(process.argv[i + 1])
  if (!Number.isInteger(v) || v < 0) {
    console.error(`--${name} needs a non-negative integer`)
    process.exit(2)
  }
  return v
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const seed = arg('seed', DEFAULT_SEED)
  const n = arg('n', DEFAULT_N)
  const catalog = loadCatalog()
  console.log(`Catalog: ${catalog.source || 'feed'}, ${catalog.items.length} items, departments ${catalog.departments.join('/')}. Seed ${seed}.`)
  const s = runChecks(catalog, { seed, n })
  console.log(`Requests: ${s.requests}, looks built: ${s.looks} (${s.looksChecked} incl. alternatives), no outfit: ${s.noOutfit}`)
  const bad = s.failing.length
  console.log(`Failures: ${bad ? JSON.stringify(s.failures) : 'none'}`)
  if (bad) {
    console.error(`${bad} request(s) broke a rule. First ${Math.min(bad, 5)} (re-run with --seed ${seed}):`)
    for (const f of s.failing.slice(0, 5)) console.error(JSON.stringify(f))
    process.exit(1)
  }
  if (s.looks === 0) {
    console.error('No look could be built at all: the check proves nothing.')
    process.exit(1)
  }
}
