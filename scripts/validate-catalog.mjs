// Checks src/data/catalog.json against the rules the engine relies on.
// Exit code 1 and a list of problems if anything is wrong.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { validateCatalog } from '../src/outfit-engine/validate.js'

const file = process.argv[2] || fileURLToPath(new URL('../src/data/catalog.json', import.meta.url))
const catalog = JSON.parse(readFileSync(file, 'utf8'))
const problems = validateCatalog(catalog)
if (problems.length) {
  console.error(`${problems.length} problem(s) in ${file}:`)
  for (const p of problems) console.error(' - ' + p)
  process.exit(1)
}
const by = {}
for (const i of catalog.items) by[`${i.department}/${i.category}`] = (by[`${i.department}/${i.category}`] || 0) + 1
console.log(`OK: ${catalog.items.length} items, ${catalog.merchants.length} stores`)
console.table(by)
