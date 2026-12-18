import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { awin, impact } from '../src/feed-import/adapters.js'
import { buildItems, buildCatalog, DROP, MIN_PER_CATEGORY } from '../src/feed-import/build.js'
import { validateCatalog, buildOutfit } from '../src/outfit-engine/index.js'
import { trackedLink, clickId } from '../src/ui/links.js'

const read = (f) => readFileSync(new URL(`./fixtures/feeds/${f}`, import.meta.url), 'utf8')
const config = JSON.parse(readFileSync(new URL('../feeds/sources.json', import.meta.url), 'utf8'))
const [awinSrc, impactSrc] = config.samples

const awinPart = { source: awinSrc, ...buildItems(awin(read('awin-sample.csv')), awinSrc) }
const impactPart = { source: impactSrc, ...buildItems(impact(read('impact-sample.json')), impactSrc) }
const catalog = buildCatalog([awinPart, impactPart], '2026-12-18T04:00:00.000Z', { sample: true })

describe('adapters', () => {
  it('Awin: reads the CSV columns into adapter rows', () => {
    const rows = awin(read('awin-sample.csv'))
    const r = rows.find((x) => x.name === 'Oxford shirt, regular fit')
    expect(r).toMatchObject({ currency: 'ILS', priceMinor: 12990, colorText: 'White', genderText: 'male', groupId: null }) // Legacy feed: no group id
    expect(r.deepLink).toMatch(/^https:\/\/www\.awin1\.com\/cread\.php\?.*&ued=/)
    expect(r.updatedAt).toBe(new Date('2026-12-18T03:00:00').toISOString())
  })
  it('Awin: expands size_stock_amount into one row per size', () => {
    const rows = awin(read('awin-sample.csv')).filter((x) => x.name === 'Crew sweatshirt')
    expect(rows.map((x) => [x.sizeText, x.stockQty, x.inStock])).toEqual([
      ['S', 0, false],
      ['M', 4, true],
      ['L', 9, true],
      ['XL', 2, true],
    ])
  })
  it('Awin: blank in_stock means no stock; pre_order means not available now', () => {
    const rows = awin(read('awin-sample.csv'))
    expect(rows.find((x) => x.name === 'Linen shirt').inStock).toBe(false)
    expect(rows.find((x) => x.name === 'Puffer jacket').inStock).toBe(false)
    const it = awinPart.items.find((i) => i.name === 'Puffer jacket')
    expect(it.sizes).toEqual({ L: 10 }) // quantity is kept…
  })
  it('Impact: reads JSON items and Colors arrays; only InStock / LimitedAvailability are available', () => {
    const raw = JSON.parse(read('impact-sample.json')).Items
    const rows = impact(read('impact-sample.json'))
    expect(rows[0]).toMatchObject({ name: 'Linen shirt', colorText: 'White', currency: 'ILS', priceMinor: 11990, groupId: 'IS-0' })
    expect(rows[0].deepLink).toBe(raw[0].Url) // Url is already the partner tracking URL
    raw.forEach((r, k) => expect(rows[k].inStock).toBe(['InStock', 'LimitedAvailability'].includes(r.StockAvailability)))
    expect(new Set(raw.map((r) => r.StockAvailability))).toEqual(new Set(['InStock', 'OutOfStock', 'PreOrder', 'BackOrder', 'LimitedAvailability']))
  })
})

describe('building items', () => {
  it('groups size rows into one item with per-size stock', () => {
    const shirt = awinPart.items.find((i) => i.name === 'Oxford shirt, regular fit')
    expect(Object.keys(shirt.sizes)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL'])
    expect(shirt).toMatchObject({ category: 'top', department: 'men', colors: ['white'], priceMinor: 12990, merchantId: 'sample-north' })
  })
  it('keeps shoe sizes in their own system, never converted', () => {
    const derby = awinPart.items.find((i) => i.name === 'Derby shoes')
    expect(Object.keys(derby.sizes)).toEqual(['UK 8', 'UK 9', 'UK 10', 'UK 11']) // bare "8" + store system UK
    const sneaker = impactPart.items.find((i) => i.name === 'Running sneakers')
    expect(Object.keys(sneaker.sizes)).toEqual(['42', '43', '44', '45']) // EU
    const loafer = awinPart.items.find((i) => i.name === 'Suede loafers')
    expect(loafer.sizes).toEqual({ 42: 3, 43: 5, 44: 0 }) // "9 (43)": the store's own EU label
  })
  it('drops what it cannot use and says why', () => {
    expect(awinPart.report.dropped).toEqual({
      [DROP.CATEGORY]: 3, // dress (2 sizes) + socks
      [DROP.DEPARTMENT]: 3, // kids tee (2 sizes) + maternity jeans
      [DROP.COLOR]: 1,
      [DROP.CURRENCY]: 1,
      [DROP.PRICE]: 1,
    })
    expect(awinPart.items.some((i) => /dress|kids|socks|maternity/i.test(i.name))).toBe(false)
    expect(impactPart.report.dropped[DROP.DEPARTMENT]).toBe(1) // AgeGroup Kids
  })
  it('puts unisex items in both departments with different ids', () => {
    const caps = impactPart.items.filter((i) => i.name === 'Baseball cap')
    expect(caps.map((c) => c.department).sort()).toEqual(['men', 'women'])
    expect(new Set(caps.map((c) => c.id)).size).toBe(2)
  })
  it('item ids are stable across imports', () => {
    const again = buildItems(awin(read('awin-sample.csv')), awinSrc).items
    expect(again.map((i) => i.id)).toEqual(awinPart.items.map((i) => i.id))
  })
  it('uses the highest variant price so a look never costs more than shown', () => {
    const rows = [
      { name: 'Tee', categoryText: 'Men > Tops', genderText: 'male', colorText: 'Black', sizeText: 'M', priceMinor: 5000, currency: 'ILS', inStock: true, stockQty: 3, productUrl: 'https://example.com/a', groupId: 'g' },
      { name: 'Tee', categoryText: 'Men > Tops', genderText: 'male', colorText: 'Black', sizeText: 'XXL', priceMinor: 6000, currency: 'ILS', inStock: true, stockQty: 3, productUrl: 'https://example.com/a', groupId: 'g' },
    ]
    const [item] = buildItems(rows, awinSrc).items
    expect(item).toMatchObject({ priceMinor: 6000, priceVaries: true })
  })
  it('a size with unknown stock is not offered', () => {
    const rows = [{ name: 'Tee', categoryText: 'Men > Tops', genderText: 'male', colorText: 'Black', sizeText: 'M', priceMinor: 5000, currency: 'ILS', inStock: null, stockQty: null, productUrl: 'https://example.com/a' }]
    const r = buildItems(rows, awinSrc)
    expect(r.items).toHaveLength(0)
    expect(r.report.dropped[DROP.STOCK]).toBe(1)
  })
})

describe('image rights (D33)', () => {
  const rows = awin(read('awin-sample.csv'))
  const withPhoto = rows.filter((r) => /^https:\/\//.test(r.imageUrl || ''))
  const placeholder = /^images\/placeholders\/(top|bottom|shoes|outerwear|accessory)\.svg$/
  const withRights = (imageRights) => {
    const src = { ...awinSrc }
    delete src.imageRights
    return imageRights === undefined ? src : { ...src, imageRights }
  }
  const build = (src) => {
    const part = { source: src, ...buildItems(rows, src) }
    return { part, catalog: buildCatalog([part], '2026-12-18T04:00:00.000Z', { sample: true }) }
  }

  it('the fixture has https image urls, so the checks below mean something', () => {
    expect(withPhoto.length).toBeGreaterThan(0)
  })
  it('allowed: keeps the https image', () => {
    const { part } = build(withRights('allowed'))
    expect(part.report.images).toBe('photos')
    expect(part.items.some((i) => /^https:\/\//.test(i.image))).toBe(true)
  })
  it.each([
    ['unreviewed', 'unreviewed'],
    ['forbidden', 'forbidden'],
    [undefined, 'not recorded'],
    ['yes', 'not recorded'],
  ])('%s: placeholders only, the import still succeeds and the catalog is valid', (rights, label) => {
    const { part, catalog: c } = build(withRights(rights))
    expect(part.items.length).toBeGreaterThan(0)
    expect(part.items.every((i) => placeholder.test(i.image))).toBe(true)
    expect(part.report.images).toBe(`placeholders (rights ${label})`)
    expect(validateCatalog(c)).toEqual([])
  })
  it('real sources record a date and terms reference only once image rights are reviewed', () => {
    for (const s of config.sources) {
      if (s.imageRights === 'unreviewed') {
        expect(s.imageRightsCheckedAt, s.id).toBeNull()
        expect(s.imageRightsSource, s.id).toBeNull()
      } else {
        expect(['allowed', 'forbidden'], s.id).toContain(s.imageRights)
        expect(s.imageRightsCheckedAt, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(s.imageRightsSource, s.id).toMatch(/\S/)
      }
    }
    expect(config.samples.every((s) => s.imageRights === 'allowed')).toBe(true)
  })
})

describe('feed catalog', () => {
  it('is valid for the engine and records where data came from', () => {
    expect(validateCatalog(catalog)).toEqual([])
    expect(catalog).toMatchObject({ source: 'sample-feed', departments: ['men', 'women'], importedAt: '2026-12-18T04:00:00.000Z' })
    expect(catalog.oldestCheckedAt <= catalog.importedAt).toBe(true)
  })
  it('only offers departments with enough items in every category', () => {
    const menOnly = buildCatalog([{ ...awinPart, items: awinPart.items.filter((i) => i.department === 'men') }], '2026-12-18T04:00:00.000Z')
    expect(menOnly.departments).toEqual(['men'])
    expect(menOnly.items.every((i) => i.department === 'men')).toBe(true)
    const thin = buildCatalog([{ ...awinPart, items: awinPart.items.filter((i) => i.category !== 'accessory') }], '2026-12-18T04:00:00.000Z')
    expect(thin.departments).toEqual([])
    expect(MIN_PER_CATEGORY).toBeGreaterThan(0)
  })
  it('the engine builds a full look in budget from feed data, in UK shoe sizes', () => {
    const r = buildOutfit({
      catalog,
      profile: { department: 'men', sizes: { top: 'L', bottom: '48', outerwear: 'L', shoes: 'UK 9' } },
      prefs: { budgetMinor: 120000, colors: [], mode: 'full' },
    })
    expect(r.ok).toBe(true)
    expect(r.outfit.items).toHaveLength(5)
    expect(r.outfit.items.find((x) => x.category === 'shoes').size).toBe('UK 9')
    expect(r.outfit.totalMinor).toBeLessThanOrEqual(120000)
  })
})

describe('click-out links', () => {
  it('adds the network click reference to affiliate links only', () => {
    const ref = clickId('look-key')
    expect(ref).toMatch(/^onme-[a-z0-9]+-[a-z0-9]{10}$/)
    const a = awinPart.items[0]
    const link = trackedLink(a, ref)
    expect(new URL(link).searchParams.get('clickref')).toBe(ref)
    // clickref goes before ued=, and the encoded store address is left byte-for-byte as it was
    expect(link.indexOf('clickref=')).toBeLessThan(link.indexOf('ued='))
    expect(link.slice(link.indexOf('ued='))).toBe(a.deepLink.slice(a.deepLink.indexOf('ued=')))
    const i = impactPart.items[0] // https://example.com/c/…?prodsku=… → &subId1=
    expect(trackedLink(i, ref)).toBe(`${i.deepLink}&subId1=${ref}`)
    expect(trackedLink({ ...i, deepLink: 'https://example.impact.com/c/1/2/3' }, ref)).toBe(`https://example.impact.com/c/1/2/3?subId1=${ref}`)
    expect(trackedLink({ sourceUrl: 'https://example.com/p', network: undefined }, ref)).toBe('https://example.com/p')
    expect(trackedLink({ sourceUrl: 'http://insecure.example' }, ref)).toBeNull()
  })
  it('click ids carry no personal data and differ per click', () => {
    expect(clickId('k')).not.toBe(clickId('k'))
  })
})
