import { describe, expect, it } from 'vitest'
import { suggestSize, isSuggestedSize, suggestionsFor, validateSizeCharts } from '../src/outfit-engine/index.js'
import catalog from '../src/data/catalog.json'
import charts from '../src/data/size-charts.json'

describe('isSuggestedSize', () => {
  const item = { merchantId: 'urbano', department: 'men', category: 'top' }
  const profile = { sizes: { top: 'L' }, sizeFrom: { top: 'L' }, body: { chest: '103' } }

  it('requires acceptance and agreement from the item’s own store', () => {
    expect(isSuggestedSize(charts, profile, item, 'L')).toBe(true)
    expect(isSuggestedSize(charts, { ...profile, sizeFrom: {} }, item, 'L')).toBe(false)
    expect(isSuggestedSize(charts, profile, { ...item, merchantId: 'basso' }, 'L')).toBe(false)
    expect(isSuggestedSize({}, profile, item, 'L')).toBe(false)
  })

  it('hides the attribution after measurements change without changing the size', () => {
    const updated = { ...profile, body: { chest: '90' } }
    expect(isSuggestedSize(charts, updated, item, 'L')).toBe(false)
    expect(updated.sizes.top).toBe('L')
  })
})

const chart = {
  mock: true,
  men: {
    top: [
      { label: 'S', chest: [88, 96] },
      { label: 'M', chest: [96, 104] },
      { label: 'L', chest: [104, 112] },
    ],
    bottom: [
      { label: '46', waist: [75, 80], hips: [93, 98] },
      { label: '48', waist: [80, 85], hips: [98, 103] },
      { label: '50', waist: [85, 90], hips: [103, 108] },
    ],
    shoes: [
      { label: '42', foot: [26, 26.7] },
      { label: '43', foot: [26.7, 27.3] },
    ],
  },
}

describe('suggestSize', () => {
  it('maps a measurement to the row whose range holds it', () => {
    expect(suggestSize(chart, 'men', 'top', { chest: '100' })).toBe('M')
    expect(suggestSize(chart, 'men', 'shoes', { foot: '26.5' })).toBe('42')
  })

  it('ranges include the minimum and exclude the maximum', () => {
    expect(suggestSize(chart, 'men', 'top', { chest: '96' })).toBe('M')
    expect(suggestSize(chart, 'men', 'top', { chest: '95.9' })).toBe('S')
    expect(suggestSize(chart, 'men', 'top', { chest: '88' })).toBe('S')
    expect(suggestSize(chart, 'men', 'top', { chest: '112' })).toBeNull()
  })

  it('returns null with no chart, department, category or measurement', () => {
    expect(suggestSize(undefined, 'men', 'top', { chest: '100' })).toBeNull()
    expect(suggestSize(chart, 'women', 'top', { chest: '100' })).toBeNull()
    expect(suggestSize(chart, 'men', 'outerwear', { chest: '100' })).toBeNull()
    expect(suggestSize(chart, 'men', 'accessory', { chest: '100' })).toBeNull()
    expect(suggestSize(chart, 'men', 'top', {})).toBeNull()
    expect(suggestSize(chart, 'men', 'top', { chest: '' })).toBeNull()
    expect(suggestSize(chart, 'men', 'top', { waist: '80' })).toBeNull()
    expect(suggestSize(chart, 'men', 'top', undefined)).toBeNull()
  })

  it('ignores junk values and never clamps outside the ranges', () => {
    for (const chest of ['abc', '0', '-5', 'NaN', '  ']) expect(suggestSize(chart, 'men', 'top', { chest })).toBeNull()
    expect(suggestSize(chart, 'men', 'top', { chest: '60' })).toBeNull()
    expect(suggestSize(chart, 'men', 'top', { chest: '150' })).toBeNull()
  })

  it('uses waist alone, hips alone, or the larger size when they disagree', () => {
    expect(suggestSize(chart, 'men', 'bottom', { waist: '77' })).toBe('46')
    expect(suggestSize(chart, 'men', 'bottom', { hips: '100' })).toBe('48')
    expect(suggestSize(chart, 'men', 'bottom', { waist: '77', hips: '105' })).toBe('50')
    expect(suggestSize(chart, 'men', 'bottom', { waist: '87', hips: '95' })).toBe('50')
    expect(suggestSize(chart, 'men', 'bottom', { waist: '82', hips: '100' })).toBe('48')
  })

  it('returns null when an entered measurement is outside every range, even if another fits', () => {
    expect(suggestSize(chart, 'men', 'bottom', { waist: '82', hips: '140' })).toBeNull()
    expect(suggestSize(chart, 'men', 'bottom', { waist: '30', hips: '100' })).toBeNull()
  })

  it('accepts numbers as well as strings', () => {
    expect(suggestSize(chart, 'men', 'top', { chest: 100 })).toBe('M')
  })

  it('stores can differ, so the same body can get different labels', () => {
    expect(suggestSize(charts.linea, 'men', 'top', { chest: '103' })).toBe('M')
    expect(suggestSize(charts.basso, 'men', 'top', { chest: '103' })).toBe('M')
    expect(suggestSize(charts.urbano, 'men', 'top', { chest: '103' })).toBe('L')
  })
})

describe('suggestionsFor', () => {
  it('groups stores that agree and keeps the ones that differ', () => {
    const s = suggestionsFor(charts, ['linea', 'basso', 'urbano'], 'men', { chest: '103' })
    expect(s.top).toEqual([
      { label: 'M', merchantIds: ['linea', 'basso'] },
      { label: 'L', merchantIds: ['urbano'] },
    ])
    expect(s.bottom).toBeUndefined()
  })

  it('leaves out stores with no chart and categories with no measurement', () => {
    expect(suggestionsFor(charts, ['nochart'], 'men', { chest: '103' })).toEqual({})
    expect(suggestionsFor(charts, ['linea'], 'men', { chest: '' })).toEqual({})
    expect(suggestionsFor({}, ['linea'], 'men', { chest: '103' })).toEqual({})
  })
})

describe('shipped mock charts', () => {
  it('are valid against the mock catalog', () => {
    expect(validateSizeCharts(charts, { catalog })).toEqual([])
  })

  it('cover every store and department, all marked mock, and differ between stores', () => {
    expect(Object.keys(charts).sort()).toEqual(catalog.merchants.map((m) => m.id).sort())
    for (const c of Object.values(charts)) {
      expect(c.mock).toBe(true)
      for (const d of ['men', 'women']) expect(Object.keys(c[d]).sort()).toEqual(['bottom', 'outerwear', 'shoes', 'top'])
    }
    expect(JSON.stringify(charts.linea)).not.toBe(JSON.stringify(charts.basso))
    expect(JSON.stringify(charts.linea)).not.toBe(JSON.stringify(charts.urbano))
  })

  it('give each new user with a full set of measurements a size per category at every store', () => {
    const body = { chest: '100', waist: '82', hips: '100', foot: '26.8' }
    for (const id of Object.keys(charts))
      for (const c of ['top', 'bottom', 'outerwear', 'shoes']) expect(suggestSize(charts[id], 'men', c, body), `${id} ${c}`).not.toBeNull()
    const woman = { chest: '90', waist: '70', hips: '96', foot: '24' }
    for (const id of Object.keys(charts))
      for (const c of ['top', 'bottom', 'outerwear', 'shoes']) expect(suggestSize(charts[id], 'women', c, woman), `${id} ${c}`).not.toBeNull()
  })
})

describe('validateSizeCharts', () => {
  const clone = () => structuredClone({ linea: chart })
  const withChart = (fn) => {
    const c = clone()
    fn(c.linea)
    return validateSizeCharts(c, { catalog })
  }

  it('accepts a store with no chart and an empty file', () => {
    expect(validateSizeCharts({}, { catalog })).toEqual([])
    expect(validateSizeCharts({ basso: { mock: true } }, { catalog })).toEqual([])
  })

  it('rejects an unknown merchant only when a catalog is given', () => {
    expect(validateSizeCharts({ nope: { mock: true } }, { catalog }).join()).toMatch(/unknown merchantId/)
    expect(validateSizeCharts({ nope: { mock: true } })).toEqual([])
  })

  it('rejects unknown categories, departments and measurement fields', () => {
    expect(withChart((c) => (c.men.accessory = [{ label: 'ONE', chest: [1, 2] }])).join()).toMatch(/unknown chart category/)
    expect(withChart((c) => (c.kids = {})).join()).toMatch(/unknown key "kids"/)
    expect(withChart((c) => (c.men.top[0].foot = [20, 21])).join()).toMatch(/"foot" is not a measurement for top/)
  })

  it('requires min < max and numeric ranges', () => {
    expect(withChart((c) => (c.men.top[0].chest = [96, 96])).join()).toMatch(/min < max|0 < min < max/)
    expect(withChart((c) => (c.men.top[0].chest = [100, 90])).join()).toMatch(/0 < min < max/)
    expect(withChart((c) => (c.men.top[0].chest = ['a', 'b'])).join()).toMatch(/\[min, max\]/)
    expect(withChart((c) => delete c.men.top[0].chest).join()).toMatch(/at least one of chest/)
  })

  it('rejects overlapping ranges but allows touching ones', () => {
    expect(withChart((c) => (c.men.top[0].chest = [88, 97])).join()).toMatch(/overlap/)
    expect(withChart(() => {})).toEqual([])
  })

  it('rejects rows listed largest first', () => {
    expect(withChart((c) => c.men.top.reverse()).join()).toMatch(/smallest size first/)
  })

  it('rejects repeated labels and labels the catalog does not sell', () => {
    expect(withChart((c) => (c.men.top[1].label = 'S')).join()).toMatch(/repeated/)
    expect(withChart((c) => (c.men.top[1].label = 'Q')).join()).toMatch(/not a size in the catalog/)
  })

  it('requires every row to give a field that any row gives', () => {
    expect(withChart((c) => delete c.men.bottom[1].hips).join()).toMatch(/every row must give hips/)
  })

  it('checks HTTPS hosts and rejects dates that roll into another month', () => {
    const real = { men: chart.men, source: 'https://x.example/c', checkedAt: '2024-02-29' }
    expect(validateSizeCharts({ linea: real })).toEqual([])
    for (const source of ['https://', 'https://bad host/c']) {
      expect(validateSizeCharts({ linea: { ...real, source } }).join()).toMatch(/source/)
    }
    for (const checkedAt of ['2026-02-31', '2026-02-29']) {
      expect(validateSizeCharts({ linea: { ...real, checkedAt } }).join()).toMatch(/checkedAt/)
    }
  })

  it('requires a source URL and a date unless the chart is mock', () => {
    const real = { men: { top: [{ label: 'M', chest: [96, 104] }] } }
    expect(validateSizeCharts({ linea: real }).join()).toMatch(/source must be an https URL/)
    expect(validateSizeCharts({ linea: real }).join()).toMatch(/checkedAt must be a YYYY-MM-DD/)
    expect(validateSizeCharts({ linea: { ...real, source: 'http://x.example/c', checkedAt: '2026-12-18' } }).join()).toMatch(/https/)
    expect(validateSizeCharts({ linea: { ...real, source: 'https://x.example/c', checkedAt: '2026-13-45' } }).join()).toMatch(/checkedAt/)
    expect(validateSizeCharts({ linea: { ...real, source: 'https://x.example/c', checkedAt: '2026-12-18' } })).toEqual([])
    expect(validateSizeCharts({ linea: { ...real, mock: true, source: 'https://x.example/c' } }).join()).toMatch(/mock chart has no source/)
  })
})
