import { describe, it, expect } from 'vitest'
import { groupByStore } from '../src/ui/store-groups.js'
import { costOf } from '../src/outfit-engine/index.js'
import { merchants, item } from './fixtures.js'

const byId = Object.fromEntries(merchants.map((m) => [m.id, m]))
const feedItem = (cat, price, merchantId, id) => ({ ...item(cat, price, ['black'], { M: 1 }, { merchantId, id }), network: 'awin', deepLink: `https://example.com/click?awinmid=1&ued=https%3A%2F%2Fshop.example%2F${id}` })
const look = (items) => ({ key: 'look-1', items: items.map((i) => ({ item: i, size: 'M', sizeVerified: true, category: i.category })), ...costOf(items, byId) })

describe('groupByStore', () => {
  it('one store: one group with every item, shipping from that store', () => {
    const o = look([feedItem('top', 10000, 'a', 't1'), feedItem('bottom', 12000, 'a', 'b1')])
    const g = groupByStore(o, byId, { isFeed: true })
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ merchantId: 'a', name: 'Store A', itemsMinor: 22000, shippingMinor: 0, totalMinor: 22000 })
    expect(g[0].entries.map((e) => e.item.id)).toEqual(['t1', 'b1'])
  })

  it('several stores: items split by store, each with its own shipping', () => {
    const o = look([feedItem('top', 10000, 'a', 't1'), feedItem('shoes', 8000, 'b', 's1'), feedItem('bottom', 5000, 'b', 'b1')])
    const g = groupByStore(o, byId, { isFeed: true })
    expect(g.map((x) => x.merchantId)).toEqual(['a', 'b'])
    expect(g[1].entries.map((e) => e.item.id)).toEqual(['s1', 'b1'])
    expect(g[1]).toMatchObject({ itemsMinor: 13000, shippingMinor: 2000, totalMinor: 15000 })
    expect(g[1].links).toHaveLength(2)
  })

  it('free shipping over the threshold is 0 for that store only', () => {
    const o = look([feedItem('top', 20000, 'b', 't1'), feedItem('shoes', 15000, 'b', 's1'), feedItem('bottom', 5000, 'a', 'b1')])
    const [b, a] = groupByStore(o, byId, { isFeed: true }).sort((x, y) => y.merchantId.localeCompare(x.merchantId))
    expect(b.merchantId).toBe('b')
    expect(b.shippingMinor).toBe(0) // 35000 >= 30000
    expect(a.shippingMinor).toBe(0) // store A is always free
    const small = look([feedItem('top', 10000, 'b', 't2')])
    expect(groupByStore(small, byId, { isFeed: true })[0].shippingMinor).toBe(2000)
  })

  it('store totals add up to the look total', () => {
    const o = look([feedItem('top', 10000, 'a', 't1'), feedItem('shoes', 8000, 'b', 's1'), feedItem('bottom', 5000, 'b', 'b1'), feedItem('outerwear', 3333, 'a', 'o1')])
    const g = groupByStore(o, byId, { isFeed: true })
    expect(g.reduce((s, x) => s + x.totalMinor, 0)).toBe(o.totalMinor)
    expect(g.reduce((s, x) => s + x.itemsMinor, 0)).toBe(o.itemsMinor)
    expect(g.reduce((s, x) => s + x.shippingMinor, 0)).toBe(o.shippingMinor)
    expect(g.flatMap((x) => x.entries)).toHaveLength(o.items.length)
  })

  it('every link has its own click id, and a new call gives new ids', () => {
    const o = look([feedItem('top', 10000, 'a', 't1'), feedItem('bottom', 12000, 'a', 'b1'), feedItem('shoes', 8000, 'b', 's1')])
    const ids = (g) => g.flatMap((x) => x.links).map((l) => new URL(l.href).searchParams.get('clickref'))
    const first = ids(groupByStore(o, byId, { isFeed: true }))
    expect(first).toHaveLength(3)
    expect(new Set(first).size).toBe(3)
    first.forEach((id) => expect(id).toMatch(/^onme-[a-z0-9]+-[a-z0-9]{10}$/))
    const again = ids(groupByStore(o, byId, { isFeed: true }))
    expect(again.some((id) => first.includes(id))).toBe(false)
  })

  it('mock stores get no links; items without a usable link are left out of links', () => {
    const o = look([feedItem('top', 10000, 'a', 't1'), feedItem('bottom', 12000, 'a', 'b1')])
    expect(groupByStore(o, byId, { isFeed: false })[0].links).toEqual([])
    const noLink = { ...feedItem('shoes', 8000, 'a', 's1'), deepLink: null, sourceUrl: 'http://insecure.example' }
    const g = groupByStore(look([feedItem('top', 10000, 'a', 't1'), noLink]), byId, { isFeed: true })
    expect(g[0].links.map((l) => l.itemId)).toEqual(['t1'])
  })
})
