import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { awin, impact } from '../src/feed-import/adapters.js'
import { buildItems, buildCatalog } from '../src/feed-import/build.js'
import { pickGateSample, formatGateSample, seededRandom, GATE_SAMPLE_SIZE } from '../src/feed-import/gate-sample.js'

const read = (f) => readFileSync(new URL(`./fixtures/feeds/${f}`, import.meta.url), 'utf8')
const config = JSON.parse(readFileSync(new URL('../feeds/sources.json', import.meta.url), 'utf8'))
const [awinSrc, impactSrc] = config.samples
const catalog = buildCatalog(
  [
    { source: awinSrc, ...buildItems(awin(read('awin-sample.csv')), awinSrc) },
    { source: impactSrc, ...buildItems(impact(read('impact-sample.json')), impactSrc) },
  ],
  '2026-12-18T04:00:00.000Z',
  { sample: true },
)

const inStockPairs = (merchantId) =>
  catalog.items
    .filter((i) => i.merchantId === merchantId)
    .flatMap((i) => Object.entries(i.sizes).filter(([, n]) => n > 0).map(([s]) => `${i.id}|${s}`))

describe('gate sample', () => {
  const draw = pickGateSample(catalog, { seed: 1 })

  it('draws for every store in the catalog', () => {
    expect(draw.map((m) => m.merchantId).sort()).toEqual(catalog.merchants.map((m) => m.id).sort())
  })
  it('the same seed gives the same pairs; another seed gives another draw', () => {
    expect(pickGateSample(catalog, { seed: 1 })).toEqual(draw)
    expect(pickGateSample(catalog, { seed: 2 })).not.toEqual(draw)
  })
  it('no item + size pair repeats within a store', () => {
    for (const m of draw) {
      const keys = m.rows.map((r) => `${r.itemId}|${r.size}`)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })
  it('only picks sizes with stock above zero, and those exist in the catalog', () => {
    const soldOut = catalog.items.filter((i) => Object.values(i.sizes).includes(0))
    expect(soldOut.length).toBeGreaterThan(0) // the fixtures do contain sold-out sizes
    for (const m of draw) {
      const valid = new Set(inStockPairs(m.merchantId))
      for (const r of m.rows) {
        expect(r.stock).toBeGreaterThan(0)
        expect(valid.has(`${r.itemId}|${r.size}`)).toBe(true)
      }
    }
  })
  it('picks at most 30 per store, and all pairs when a store has fewer', () => {
    for (const m of draw) {
      expect(m.rows.length).toBeLessThanOrEqual(GATE_SAMPLE_SIZE)
      expect(m.available).toBe(inStockPairs(m.merchantId).length)
      expect(m.picked).toBe(Math.min(30, m.available))
      expect(m.short).toBe(m.available < 30)
    }
    const small = pickGateSample(catalog, { seed: 1, perMerchant: 1000 })
    for (const m of small) {
      expect(m.rows.length).toBe(m.available)
      expect(m.short).toBe(true)
    }
  })
  it('carries what the person needs to check: price, stock, checkedAt, sourceUrl', () => {
    const r = draw[0].rows[0]
    const item = catalog.items.find((i) => i.id === r.itemId)
    expect(r).toMatchObject({ name: item.name, priceMinor: item.priceMinor, checkedAt: item.checkedAt, sourceUrl: item.sourceUrl })
    expect(r.stock).toBe(item.sizes[r.size])
  })
  it("a store's draw does not depend on the other stores", () => {
    const only = { ...catalog, merchants: [catalog.merchants[0]], items: catalog.items.filter((i) => i.merchantId === catalog.merchants[0].id) }
    expect(pickGateSample(only, { seed: 1 })[0]).toEqual(draw.find((m) => m.merchantId === only.merchants[0].id))
  })
  it('rejects a seed that is not an integer', () => {
    expect(() => pickGateSample(catalog, { seed: 'x' })).toThrow(/seed/)
  })
  it('the generator is deterministic and in [0, 1)', () => {
    const a = seededRandom(5)
    const b = seededRandom(5)
    for (let i = 0; i < 100; i++) {
      const v = a()
      expect(v).toBe(b())
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
  it('markdown names the seed, says when a store is short, and leaves store columns empty', () => {
    const md = formatGateSample(pickGateSample(catalog, { seed: 9, perMerchant: 1000 }), { seed: 9, perMerchant: 1000 })
    expect(md).toContain('--seed 9')
    expect(md).toContain('fewer than 1000')
    expect(md).toMatch(/\| yes\/no|match \(yes\/no\)/)
    expect(md.split('\n').filter((l) => /^\| \d+ \|/.test(l)).every((l) => l.endsWith('|  |  |  |  |  |  |'))).toBe(true)
  })
})

describe('gate:sample CLI', () => {
  const run = (...args) => spawnSync(process.execPath, ['scripts/gate-sample.mjs', ...args], { encoding: 'utf8' })

  it('uses the same catalog and seed with either option syntax', () => {
    const spaced = run('--catalog', 'src/data/catalog.json', '--seed', '7')
    const equals = run('--catalog=src/data/catalog.json', '--seed=7')
    expect(spaced.status).toBe(0)
    expect(spaced.stdout).toContain('Seed: 7 (')
    expect(equals.status).toBe(0)
    expect(equals.stdout).toBe(spaced.stdout)
  })

  it.each(['--seed', '--catalog'])('rejects missing and empty values for %s', (option) => {
    for (const args of [[option], [option + '='], [option, '--seed', '7']]) {
      const result = run(...args)
      expect(result.status).toBe(1)
      expect(result.stderr).toContain(option)
      expect(result.stdout).toBe('')
    }
  })
})
