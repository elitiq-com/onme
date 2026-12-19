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
      [DROP.CATEGORY]: 3, // playsuit (2 sizes) + socks
      [DROP.DEPARTMENT]: 4, // maternity jeans, baby tee, kids tee in 18-24M, kids shoes in EU 22
      [DROP.COLOR]: 1,
      [DROP.CURRENCY]: 1,
      [DROP.PRICE]: 1,
    })
    expect(awinPart.items.some((i) => /playsuit|socks|maternity|baby|long sleeve|first shoes/i.test(i.name))).toBe(false)
    expect(impactPart.report.dropped[DROP.DEPARTMENT]).toBe(3) // toddler tee in 18-24M, toddler sun hat, infant tee
  })
  it('keeps dresses and jumpsuits as one-piece items in the store\'s own size labels (decision D34)', () => {
    const dress = awinPart.items.find((i) => i.name === 'Shirt dress')
    expect(dress).toMatchObject({ category: 'onepiece', department: 'women', colors: ['blue'], priceMinor: 19990 })
    expect(Object.keys(dress.sizes)).toEqual(['S', 'M'])
    const jumpsuit = awinPart.items.find((i) => i.name === 'Wide-leg jumpsuit')
    expect(jumpsuit).toMatchObject({ category: 'onepiece', department: 'women', colors: ['black'], priceMinor: 24990, sizes: { S: 4, M: 6, L: 0, XL: 2 } })
    expect(jumpsuit.image).toBe('images/placeholders/onepiece.svg') // no feed image: the one-piece silhouette
    expect(impactPart.items.find((i) => i.name === 'Wrap dress')).toMatchObject({ category: 'onepiece', department: 'women' })
  })
  it('a dress shirt is a shirt, not a dress', () => {
    expect(awinPart.items.find((i) => i.name === 'Dress shirt, slim fit')).toMatchObject({ category: 'top', department: 'men' })
  })
  it('drops a dress whose size label is a bare number, since UK, US and EU cannot be told apart', () => {
    const row = { name: 'Midi dress', categoryText: 'Women > Dresses', genderText: 'female', colorText: 'Black', priceMinor: 9000, currency: 'ILS', inStock: true, stockQty: 3, productUrl: 'https://example.com/d', groupId: 'd' }
    const r = buildItems([{ ...row, sizeText: 'UK 10' }, { ...row, sizeText: '10' }], awinSrc)
    expect(r.items).toHaveLength(1)
    expect(r.items[0].sizes).toEqual({ 'UK 10': 3 })
    expect(r.report.dropped[DROP.SIZE]).toBe(1)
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

describe('image rights (D46)', () => {
  const rows = awin(read('awin-sample.csv'))
  const withPhoto = rows.filter((r) => /^https:\/\//.test(r.imageUrl || ''))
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
  it('keeps kids images local even when both programmes allow photos', () => {
    const kids = catalog.items.filter((item) => item.department === 'kids')
    expect(kids.length).toBeGreaterThan(0)
    for (const item of kids) expect(item.image).toBe(`images/placeholders/${item.category}.svg`)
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
    expect(part.items.some((i) => i.category === 'onepiece')).toBe(true)
    for (const item of part.items) {
      expect(item.image).toBe(`images/placeholders/${item.category}.svg`)
    }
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
    expect(catalog).toMatchObject({ source: 'sample-feed', departments: ['men', 'women', 'kids'], importedAt: '2026-12-18T04:00:00.000Z' })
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
  it('counts one-piece items but never needs them (decision D35)', () => {
    const now = '2026-12-18T04:00:00.000Z'
    expect(catalog.coverage.women.onepiece).toBe(3)
    expect(catalog.coverage.men.onepiece).toBe(0)
    expect(catalog.departments).toEqual(['men', 'women', 'kids']) // men have no dress and are offered anyway
    const noDresses = (p) => ({ ...p, items: p.items.filter((i) => i.category !== 'onepiece') })
    expect(buildCatalog([noDresses(awinPart), noDresses(impactPart)], now).departments).toEqual(['men', 'women', 'kids'])
    // ...and dresses alone never make a department
    expect(buildCatalog([{ ...awinPart, items: awinPart.items.filter((i) => i.category === 'onepiece') }], now).departments).toEqual([])
  })
  it('the engine builds a 4-piece look with a dress from feed data', () => {
    const profile = { department: 'women', sizes: { top: 'M', bottom: '38', outerwear: 'M', shoes: 'UK 5', onepiece: 'M' } }
    const r = buildOutfit({ catalog, profile, prefs: { budgetMinor: 120000, colors: [], mode: 'full' } })
    expect(r.ok).toBe(true)
    const look = r.ranked.find((o) => o.items[0].category === 'onepiece')
    expect(look.items.map((x) => x.category)).toEqual(['onepiece', 'shoes', 'outerwear', 'accessory'])
    expect(look.items[0]).toMatchObject({ size: 'M', sizeVerified: true })
    expect(look.totalMinor).toBeLessThanOrEqual(120000)
    expect(r.ranked.some((o) => o.items.length === 5)).toBe(true) // top + bottom looks are still there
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
  it('offers stock in both EU and UK labels from the imported catalog', () => {
    const r = buildOutfit({
      catalog,
      profile: { department: 'men', sizes: { top: 'L', bottom: '48', outerwear: 'L', shoes: { EU: '43', UK: 'UK 9' } } },
      prefs: { budgetMinor: 120000, colors: [], mode: 'full' },
    })
    expect(r.ok).toBe(true)
    const shoes = r.ranked.map((o) => o.items.find((x) => x.category === 'shoes'))
    expect(shoes.some((x) => x.item.merchantId === 'sample-north' && x.size === 'UK 9')).toBe(true)
    expect(shoes.some((x) => x.item.merchantId === 'sample-south' && x.size === '43')).toBe(true)
    for (const shoe of shoes) expect(shoe.item.sizes[shoe.size]).toBeGreaterThan(0)
  })
})

describe('kids department (D40)', () => {
  const kidsItem = (name) => [...awinPart.items, ...impactPart.items].find((i) => i.name === name)
  it('kids, boys, girls and Impact AgeGroup Kids go to one kids department, sizes as canonical age labels', () => {
    for (const name of ['Kids tee', 'Girls rib top', 'Boys slim jeans', 'Kids joggers', 'Kids puffer jacket', 'Kids cargo shorts', 'Kids cap'])
      expect(kidsItem(name).department, name).toBe('kids')
    expect(kidsItem('Girls rib top').sizes).toEqual({ '3-4Y': 4, '5-6Y': 7, '7-8Y': 0 }) // "Age 3-4"
    expect(Object.keys(kidsItem('Boys slim jeans').sizes)).toEqual(['3-4Y', '5-6Y', '7-8Y']) // "3-4 Years"
    expect(Object.keys(kidsItem('Kids joggers').sizes)).toEqual(['3-4Y', '5-6Y']) // "3-4 yrs"
    expect(Object.keys(kidsItem('Kids tee').sizes)).toEqual(['7Y', '8Y'])
    // Gender "Unisex" + AgeGroup "Kids": one kids item, not copied into men and women
    expect(catalog.items.filter((i) => i.name === 'Kids cargo shorts').map((i) => i.department)).toEqual(['kids'])
  })
  it('kids shoes keep the store labels: UK stays UK, bare EU kids sizes stay EU', () => {
    expect(Object.keys(kidsItem('Kids canvas trainers').sizes)).toEqual(['UK 10', 'UK 11', 'UK 12'])
    expect(Object.keys(kidsItem('Kids sneakers').sizes)).toEqual(['28', '29', '30'])
    expect(Object.keys(kidsItem('Kids running shoes').sizes)).toEqual(['30', '31', '32'])
  })
  it('Toddler counts as kids only from 2Y up; baby, infant and maternity stay out', () => {
    expect(kidsItem('Toddler tee')).toMatchObject({ department: 'kids', sizes: { '2-3Y': 1 } }) // 18-24M row dropped
    for (const name of ['Toddler sun hat', 'Infant tee', 'Baby tee', 'Kids long sleeve tee', 'Kids first shoes', 'Maternity jeans'])
      expect(kidsItem(name), name).toBeUndefined()
  })
  it('kids is offered only with at least 3 items in every category, like the other departments (D31)', () => {
    expect(catalog.coverage.kids).toEqual({ top: 3, bottom: 3, shoes: 3, outerwear: 3, accessory: 3, onepiece: 0 })
    expect(kidsItem('Kids rain jacket')).toBeUndefined() // M cannot qualify a kids department
    const withoutToddler = { ...impactPart, items: impactPart.items.filter((i) => i.name !== 'Toddler tee') }
    expect(buildCatalog([awinPart, withoutToddler], catalog.importedAt).departments).toEqual(['men', 'women'])
    const lessAccessories = [awinPart, { ...impactPart, items: impactPart.items.filter((i) => i.name !== 'Kids cap') }]
    const thin = buildCatalog(lessAccessories, '2026-12-18T04:00:00.000Z', { sample: true })
    expect(thin.departments).toEqual(['men', 'women'])
    expect(thin.items.some((i) => i.department === 'kids')).toBe(false)
  })
  it('the engine builds a kids look in budget from feed data, in exact age sizes', () => {
    const sizes = { top: '5-6Y', bottom: '5-6Y', outerwear: '5-6Y', shoes: '30' }
    const r = buildOutfit({ catalog, profile: { department: 'kids', sizes }, prefs: { budgetMinor: 80000, colors: [], mode: 'full' } })
    expect(r.ok).toBe(true)
    expect(r.outfit.items).toHaveLength(5)
    for (const x of r.outfit.items) {
      expect(x.item.department).toBe('kids')
      expect(x.size).toBe(x.category === 'accessory' ? 'ONE' : sizes[x.category])
      expect(x.item.sizes[x.size]).toBeGreaterThan(0)
    }
    expect(r.outfit.totalMinor).toBeLessThanOrEqual(80000)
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

describe('original prices', () => {
  it('imports both Awin columns, including priority, and Impact original prices', () => {
    const rows = awin('search_price,rrp_price,product_price_old,currency\n100,150,180,ILS\n100,,130,ILS\n100,,,ILS\n100,-150,,ILS')
    expect(rows.map((r) => r.originalPriceMinor)).toEqual([15000, 13000, null, null])
    const impactRows = impact(JSON.stringify([
      { CurrentPrice: 100, OriginalPrice: 150, Currency: 'ILS' },
      { OriginalPrice: 100, Currency: 'ILS' },
      { CurrentPrice: 100, Currency: 'ILS' },
    ]))
    expect(impactRows.map((r) => [r.priceMinor, r.originalPriceMinor])).toEqual([
      [10000, 15000], [10000, 10000], [10000, null],
    ])
  })

  it('uses the lowest valid original price across all grouped variants', () => {
    const base = { name: 'Tee', categoryText: 'Men > Tops', genderText: 'male', colorText: 'Black', currency: 'ILS', inStock: true, productUrl: 'https://example.com/a' }
    const rows = [
      { ...base, sizeText: 'M', priceMinor: 5000, originalPriceMinor: 9000 },
      { ...base, sizeText: 'L', priceMinor: 6000, originalPriceMinor: 8000 },
    ]
    expect(buildItems(rows, awinSrc).items[0]).toMatchObject({ priceMinor: 6000, originalPriceMinor: 8000 })
    rows[1].originalPriceMinor = null
    expect(buildItems(rows, awinSrc).items[0].originalPriceMinor).toBeNull()
  })
})
