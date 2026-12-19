import { describe, expect, it } from 'vitest'
import { catalog as appCatalog } from '../src/data/index.js'
import { buildOutfit, costOf } from '../src/outfit-engine/index.js'
import { checkLook, loadCatalog, makeRng, randomRequest, runChecks } from '../scripts/check-looks.mjs'
import { item, merchants, profile, smallCatalog } from './fixtures.js'

describe('looks:check release gate', () => {
  it('checks the same departments the app offers', () => {
    expect(loadCatalog().departments).toEqual(appCatalog.departments)
  })

  it('passes on the catalog the app ships (200 requests)', () => {
    const s = runChecks(loadCatalog(), { n: 200 })
    expect(s.failing).toEqual([])
    expect(s.looks).toBeGreaterThan(0)
  })

  it('is deterministic for one seed', () => {
    const a = runChecks(loadCatalog(), { seed: 5, n: 50 })
    const b = runChecks(loadCatalog(), { seed: 5, n: 50 })
    expect(b).toEqual(a)
  })

  it('draws sizes from the department and sometimes no profile', () => {
    const catalog = loadCatalog()
    const rng = makeRng(1)
    const reqs = Array.from({ length: 300 }, () => randomRequest(catalog, rng))
    expect(reqs.some((r) => r.guest)).toBe(true)
    expect(new Set(reqs.map((r) => r.input.profile.department))).toEqual(new Set(catalog.departments))
  })

  it('draws a separate size for dresses and jumpsuits when available', () => {
    const catalog = { ...smallCatalog(), departments: ['men'] }
    catalog.items.push(item('onepiece', 12000, ['black'], { 'UK 12': 2 }))
    const rng = makeRng(14)
    const requests = Array.from({ length: 20 }, () => randomRequest(catalog, rng))
    expect(requests.some(({ input }) => input.profile.sizes.onepiece === 'UK 12')).toBe(true)
  })

  describe('detects violations on a hand-made look', () => {
    const catalog = smallCatalog()
    const mById = Object.fromEntries(merchants.map((m) => [m.id, m]))
    const prefs = { budgetMinor: 100000, colors: [], colorMode: 'only', mode: 'full' }
    const request = { input: { catalog, profile, prefs }, guest: false }
    const good = buildOutfit(request.input).outfit

    it('accepts a valid look', () => {
      expect(checkLook(good, request, mById)).toEqual([])
    })

    it('flags a look over budget and a wrong reported total', () => {
      const types = checkLook(good, { ...request, input: { ...request.input, prefs: { ...prefs, budgetMinor: good.totalMinor - 1 } } }, mById).map((v) => v.type)
      expect(types).toContain('over-budget')
      expect(checkLook({ ...good, totalMinor: good.totalMinor - 1 }, request, mById).map((v) => v.type)).toContain('total-mismatch')
    })

    it('flags a size without stock, but not in guest mode', () => {
      const bad = { ...good, items: good.items.map((x) => (x.category === 'top' ? { ...x, item: { ...x.item, sizes: { XL: 0 } } } : x)) }
      const fixed = { ...bad, ...costOf(bad.items.map((x) => x.item), mById) }
      expect(checkLook(fixed, request, mById).map((v) => v.type)).toContain('out-of-stock-size')
      expect(checkLook(fixed, { ...request, guest: true }, mById).map((v) => v.type)).not.toContain('out-of-stock-size')
    })

    it('flags a color outside the chosen ones in only mode, not in prefer mode', () => {
      const only = { ...request, input: { ...request.input, prefs: { ...prefs, colors: ['red'] } } }
      expect(checkLook(good, only, mById).map((v) => v.type)).toContain('color-outside-only')
      const prefer = { ...request, input: { ...request.input, prefs: { ...prefs, colors: ['red'], colorMode: 'prefer' } } }
      expect(checkLook(good, prefer, mById)).toEqual([])
    })
  })
})
