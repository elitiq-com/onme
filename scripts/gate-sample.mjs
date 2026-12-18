// Draws 30 random item + in-stock size pairs per store for the phase 2 gate check (docs/phase2-checks.md).
//
//   npm run gate:sample                          catalog: src/data/catalog.feed.json, random seed
//   npm run gate:sample -- --seed 42             repeat a draw
//   npm run gate:sample -- --catalog path.json   another built catalog (e.g. the deployed one)
//
// Reads a file only. No network calls; it never opens a store page.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { pickGateSample, formatGateSample } from '../src/feed-import/gate-sample.js'

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? null : process.argv[i + 1] ?? ''
}

const catalogPath = arg('catalog') ?? fileURLToPath(new URL('../src/data/catalog.feed.json', import.meta.url))
const seedArg = arg('seed')
const seed = seedArg == null ? Math.floor(Math.random() * 2 ** 32) : Number(seedArg)
if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) {
  console.error('--seed must be an integer from 0 to 4294967295')
  process.exit(1)
}

let catalog
try {
  catalog = JSON.parse(readFileSync(resolve(catalogPath), 'utf8'))
} catch (e) {
  console.error(`Cannot read the catalog at ${catalogPath}: ${e.message}`)
  console.error('Build one with `npm run feeds:import` (real feeds) or pass --catalog <file>.')
  process.exit(1)
}
if (!Array.isArray(catalog.items)) {
  console.error(`${catalogPath} is not a built catalog (no items array).`)
  process.exit(1)
}

console.log(`Catalog: ${catalogPath} (${catalog.source || 'unknown source'}, imported ${catalog.importedAt || 'unknown'})`)
console.log(formatGateSample(pickGateSample(catalog, { seed }), { seed }))
