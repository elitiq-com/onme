import { describe, expect, it } from 'vitest'
import { storeStats, checkHealth, describeWarning } from '../src/feed-import/health.js'

const NOW = '2026-12-18T04:00:00.000Z'
const hoursAgo = (h) => new Date(Date.parse(NOW) - h * 3600 * 1000).toISOString()
const store = (count, newestCheckedAt) => ({ count, newestCheckedAt })

describe('storeStats', () => {
  it('counts items and takes the NEWEST checkedAt', () => {
    const items = [{ checkedAt: hoursAgo(100) }, { checkedAt: hoursAgo(3) }, { checkedAt: hoursAgo(30) }, { checkedAt: null }]
    expect(storeStats(items)).toEqual({ count: 4, newestCheckedAt: hoursAgo(3) })
  })
  it('ignores missing and unparseable timestamps', () => {
    expect(storeStats([{ checkedAt: null }, { checkedAt: 'soon' }, {}])).toEqual({ count: 3, newestCheckedAt: null })
    expect(storeStats([])).toEqual({ count: 0, newestCheckedAt: null })
  })
})

describe('checkHealth: age', () => {
  const run = (h) => checkHealth({ stores: { asos: store(100, hoursAgo(h)) }, now: NOW })
  it('does not warn at exactly 48 hours, warns just over', () => {
    expect(run(47)).toEqual([])
    expect(run(48)).toEqual([])
    expect(run(48 + 1 / 60)).toEqual([{ store: 'asos', kind: 'stale', ageHours: 48, limitHours: 48 }])
    expect(run(60)).toEqual([{ store: 'asos', kind: 'stale', ageHours: 60, limitHours: 48 }])
  })
  it('one old product does not matter while another is fresh', () => {
    const stats = storeStats([{ checkedAt: hoursAgo(500) }, { checkedAt: hoursAgo(2) }])
    expect(checkHealth({ stores: { asos: stats }, now: NOW })).toEqual([])
  })
  it('reports a store with no usable timestamp', () => {
    expect(checkHealth({ stores: { asos: store(10, null) }, now: NOW })).toEqual([{ store: 'asos', kind: 'no-timestamp', count: 10 }])
  })
})

describe('checkHealth: item count', () => {
  const run = (before, count) =>
    checkHealth({ stores: { shein: store(count, hoursAgo(1)) }, previous: { shein: before }, now: NOW }).filter((w) => w.kind === 'count-drop')
  it('does not warn at exactly 30% or for smaller drops and growth', () => {
    expect(run(100, 70)).toEqual([])
    expect(run(100, 90)).toEqual([])
    expect(run(100, 150)).toEqual([])
    expect(run(10, 7)).toEqual([])
  })
  it('warns when the drop is more than 30%', () => {
    expect(run(100, 69)).toEqual([{ store: 'shein', kind: 'count-drop', before: 100, count: 69, dropPercent: 31, limitPercent: 30 }])
    expect(run(1000, 0)).toHaveLength(1)
    expect(run(10, 6)).toHaveLength(1)
  })
  it('has nothing to compare on a first run, with a new store or a zero baseline', () => {
    const stores = { shein: store(1, hoursAgo(1)) }
    expect(checkHealth({ stores, previous: null, now: NOW })).toEqual([])
    expect(checkHealth({ stores, previous: { other: 500 }, now: NOW })).toEqual([])
    expect(checkHealth({ stores, previous: { shein: 0 }, now: NOW })).toEqual([])
  })
  it('judges every store on its own', () => {
    const w = checkHealth({
      stores: { a: store(50, hoursAgo(1)), b: store(10, hoursAgo(72)) },
      previous: { a: 100, b: 10 },
      now: NOW,
    })
    expect(w.map((x) => [x.store, x.kind])).toEqual([['a', 'count-drop'], ['b', 'stale']])
  })
})

describe('describeWarning', () => {
  it('writes only store ids, counts and ages', () => {
    expect(describeWarning({ store: 'asos', kind: 'stale', ageHours: 60, limitHours: 48 })).toBe('asos: newest data is 60 h old (limit 48 h)')
    expect(describeWarning({ store: 'shein', kind: 'count-drop', before: 100, count: 60, dropPercent: 40, limitPercent: 30 })).toBe(
      'shein: item count fell from 100 to 60 (-40%, limit 30%)',
    )
    expect(describeWarning({ store: 'x', kind: 'no-timestamp', count: 3 })).toContain('no item has a usable timestamp')
  })
})
