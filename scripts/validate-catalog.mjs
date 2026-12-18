// Checks src/data/catalog.json against the rules the engine relies on, and
// src/data/size-charts.json against the size-chart format.
// Exit code 1 and a list of problems if anything is wrong.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { validateCatalog, validateSizeCharts } from '../src/outfit-engine/index.js'

const file = process.argv[2] || fileURLToPath(new URL('../src/data/catalog.json', import.meta.url))
const chartFile = process.argv[3] || fileURLToPath(new URL('../src/data/size-charts.json', import.meta.url))
const catalog = JSON.parse(readFileSync(file, 'utf8'))
const charts = JSON.parse(readFileSync(chartFile, 'utf8'))
const failed = []
for (const [name, problems] of [[file, validateCatalog(catalog)], [chartFile, validateSizeCharts(charts, { catalog })]]) {
  if (!problems.length) continue
  console.error(`${problems.length} problem(s) in ${name}:`)
  for (const p of problems) console.error(' - ' + p)
  failed.push(name)
}
if (failed.length) process.exit(1)
const by = {}
for (const i of catalog.items) by[`${i.department}/${i.category}`] = (by[`${i.department}/${i.category}`] || 0) + 1
console.log(`OK: ${catalog.items.length} items, ${catalog.merchants.length} stores, size charts for ${Object.keys(charts).length} store(s)`)
console.table(by)
