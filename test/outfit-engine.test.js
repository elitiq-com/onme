import { describe, expect, it } from 'vitest'
import { buildOutfit, revalidateOutfit, nextLook, costOf, savingOf, scoreOutfit, validateCatalog, MODES, COLORS, DEPARTMENTS, CATEGORIES } from '../src/outfit-engine/index.js'
import realCatalog from '../src/data/catalog.json'
import { smallCatalog, dressCatalog, dressProfile, profile, prefs, ids, item, merchants } from './fixtures.js'

const ok = (r) => {
  if (!r.ok) throw new Error('expected an outfit, got ' + JSON.stringify(r.error))
  return r.outfit
}

describe('exact budget', () => {
  // Cheapest outfit: top 100 + bottom 100 + shoes 100 + outer 100 + accessory white 50 = 450.00 ₪
  it('accepts an outfit whose total equals the budget to the agora', () => {
    const o = ok(buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ budgetMinor: 45000 }) }))
    expect(o.totalMinor).toBe(45000)
    expect(o.remainingMinor).toBe(0)
  })

  it('fails one agora below, and reports the exact gap', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ budgetMinor: 44999 }) })
    expect(r.ok).toBe(false)
    expect(r.error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 45000, gapMinor: 1 })
  })

  it('counts shipping in the total', () => {
    const c = smallCatalog()
    for (const i of c.items) i.merchantId = 'b' // 20 ₪ shipping below 300 ₪
    // cheapest = 450 ₪ items ≥ 300 ₪ threshold → free shipping
    expect(ok(buildOutfit({ catalog: c, profile, prefs: prefs({ budgetMinor: 45000 }) })).shippingMinor).toBe(0)
    // basic mode cheapest = 300 ₪ → exactly at threshold → free
    expect(ok(buildOutfit({ catalog: c, profile, prefs: prefs({ budgetMinor: 30000, mode: 'basic' }) })).totalMinor).toBe(30000)
    // below the threshold shipping is charged
    expect(costOf([c.items[0], c.items[2]], Object.fromEntries(merchants.map((m) => [m.id, m])))).toMatchObject({
      itemsMinor: 20000,
      shippingMinor: 2000,
      totalMinor: 22000,
    })
  })
})

describe('tight budget', () => {
  it('stays within budget even when the preferred items are expensive', () => {
    // White items are the preferred color but cost more; budget only allows one of them.
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ budgetMinor: 55000, colors: ['white'], colorMode: 'prefer' }) })
    const o = ok(r)
    expect(o.totalMinor).toBeLessThanOrEqual(55000)
    expect(o.items).toHaveLength(5)
    for (const alt of r.ranked) expect(alt.totalMinor).toBeLessThanOrEqual(55000)
    // It still spends the room it has on the preferred color.
    expect(o.items.filter((x) => x.item.colors.includes('white')).length).toBeGreaterThanOrEqual(2)
  })

  it('never exceeds the budget across many random requests on the real catalog', () => {
    // Spec §12: zero silent budget overruns.
    let seed = 42
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
    const colors = ['black', 'white', 'grey', 'beige', 'navy', 'blue', 'brown', 'olive']
    let found = 0
    for (let k = 0; k < 150; k++) {
      const dept = rnd() < 0.5 ? 'men' : 'women'
      const p = {
        department: dept,
        sizes: dept === 'men' ? { top: 'L', bottom: '48', outerwear: 'L', shoes: '43' } : { top: 'S', bottom: '36', outerwear: 'M', shoes: '38' },
      }
      const budgetMinor = 30000 + Math.floor(rnd() * 150000)
      const pick = colors.filter(() => rnd() < 0.3)
      const r = buildOutfit({ catalog: realCatalog, profile: p, prefs: { budgetMinor, colors: pick, colorMode: rnd() < 0.5 ? 'only' : 'prefer', mode: rnd() < 0.8 ? 'full' : 'basic' } })
      if (!r.ok) continue
      found++
      for (const o of r.ranked) {
        expect(o.totalMinor).toBeLessThanOrEqual(budgetMinor)
        expect(o.totalMinor).toBe(o.itemsMinor + o.shippingMinor)
      }
    }
    expect(found).toBeGreaterThan(50)
  })
})

describe('multiple size systems', () => {
  const mixed = { ...profile, sizes: { ...profile.sizes, shoes: { EU: '44', UK: 'UK 9' } } }
  const shoeOf = (outfit) => outfit.items.find((x) => x.category === 'shoes')

  it('offers shoes from both stores with the exact in-stock label', () => {
    const catalog = smallCatalog()
    catalog.items.find((i) => i.id === 'shoes-white').sizes = { 'UK 9': 4 }
    catalog.items.find((i) => i.id === 'shoes-white').merchantId = 'b'
    catalog.items.push(item('shoes', 1000, ['black'], { 'UK 8': 9, 43: 9 }, { id: 'wrong-size' }))
    const r = buildOutfit({ catalog, profile: mixed, prefs: prefs() })
    ok(r)
    const shoes = r.ranked.map(shoeOf)
    expect(new Set(shoes.map((x) => x.item.merchantId))).toEqual(new Set(['a', 'b']))
    expect(new Set(shoes.map((x) => x.size))).toEqual(new Set(['44', 'UK 9']))
    for (const shoe of shoes) {
      expect(shoe.sizeVerified).toBe(true)
      expect(shoe.item.sizes[shoe.size]).toBeGreaterThan(0)
      expect(shoe.item.id).not.toBe('wrong-size')
    }
  })

  it('distinguishes an avoided UK match from both saved sizes being sold out', () => {
    const catalog = smallCatalog()
    catalog.items.find((i) => i.id === 'shoes-white').sizes = { 'UK 9': 4 }
    const stockOverride = { 'shoes-cheap-black': { 44: 0 } }
    const input = { catalog, profile: mixed, prefs: prefs({ forbiddenColors: ['white'] }), stockOverride }
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'COLOR_AVOIDED', category: 'shoes' } })

    stockOverride['shoes-white'] = { 'UK 9': 0 }
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'SIZE_UNAVAILABLE', category: 'shoes', size: '44 / UK 9' } })
  })

  it('revalidates with another saved label on the same item before swapping stores', () => {
    const catalog = smallCatalog()
    catalog.items.find((i) => i.id === 'shoes-cheap-black').sizes = { 44: 5, 'UK 9': 3 }
    catalog.items.find((i) => i.id === 'shoes-white').sizes = { 'UK 9': 4 }
    const input = { catalog, profile: mixed, prefs: prefs() }
    const first = ok(buildOutfit(input))
    const shoe = shoeOf(first)
    expect(shoe.size).toBe('44')
    const updated = ok(revalidateOutfit({ ...input, stockOverride: { [shoe.item.id]: { 44: 0 } } }, first))
    expect(shoeOf(updated)).toMatchObject({ size: 'UK 9', item: { id: shoe.item.id } })
    expect(updated.swaps).toEqual([])
    const swapped = ok(revalidateOutfit({ ...input, stockOverride: { [shoe.item.id]: { 44: 0, 'UK 9': 0 } } }, updated))
    expect(shoeOf(swapped)).toMatchObject({ size: 'UK 9', item: { id: 'shoes-white' } })
    expect(swapped.swaps[0]).toMatchObject({ reason: 'SIZE_OUT_OF_STOCK' })
    const unavailable = buildOutfit({ ...input, stockOverride: { [shoe.item.id]: { 44: 0, 'UK 9': 0 }, 'shoes-white': { 'UK 9': 0 } } })
    expect(unavailable).toMatchObject({ ok: false, error: { code: 'SIZE_UNAVAILABLE', category: 'shoes' } })
  })
})

describe('missing size', () => {
  it('swaps an item that is out of stock in the exact size and says why', () => {
    const c = smallCatalog()
    // The black outer layer is preferred (colors: black) but XXL is sold out.
    c.items.find((i) => i.id === 'outer-black').sizes.XXL = 0
    const o = ok(buildOutfit({ catalog: c, profile, prefs: prefs({ colors: ['black'], colorMode: 'prefer' }) }))
    expect(ids(o)).not.toContain('outer-black')
    expect(o.swaps).toEqual([
      expect.objectContaining({ category: 'outerwear', size: 'XXL', reason: 'SIZE_OUT_OF_STOCK', from: expect.objectContaining({ id: 'outer-black' }), to: expect.objectContaining({ id: 'outer-cheap-grey' }) }),
    ])
  })

  it('never moves to a neighbouring size (spec: no 43 or 45 for a 44 profile)', () => {
    const c = smallCatalog()
    c.items.find((i) => i.id === 'shoes-cheap-black').sizes['44'] = 0 // 43 and 45 still in stock
    const o = ok(buildOutfit({ catalog: c, profile, prefs: prefs() }))
    const shoe = o.items.find((x) => x.category === 'shoes')
    expect(shoe.item.id).toBe('shoes-white')
    expect(shoe.size).toBe('44')
  })

  it('spec §03 acceptance: XL / 46 / XXL / 44 on the real catalog, black derby missing in 44', () => {
    const r = buildOutfit({
      catalog: realCatalog,
      profile: { department: 'men', sizes: { top: 'XL', bottom: '46', outerwear: 'XXL', shoes: '44' } },
      prefs: { budgetMinor: 150000, colors: ['black'], colorMode: 'prefer', mode: 'full', occasion: 'business' },
    })
    const o = ok(r)
    const shoe = o.items.find((x) => x.category === 'shoes')
    expect(shoe.size).toBe('44')
    expect(shoe.item.sizes['44']).toBeGreaterThan(0)
    expect(shoe.item.id).not.toBe('m-shoes-01')
    expect(o.swaps.some((s) => s.from.id === 'm-shoes-01' && s.reason === 'SIZE_OUT_OF_STOCK')).toBe(true)
    for (const x of o.items) if (x.category !== 'accessory') expect(x.size).toBe({ top: 'XL', bottom: '46', outerwear: 'XXL', shoes: '44' }[x.category])
  })

  it('re-validation swaps only the item that went out of stock and keeps the profile', () => {
    const catalog = smallCatalog()
    const input = { catalog, profile: structuredClone(profile), prefs: prefs({ budgetMinor: 120000, colors: ['white'], colorMode: 'prefer' }) }
    const first = ok(buildOutfit(input))
    const shoe = first.items.find((x) => x.category === 'shoes')
    const r = revalidateOutfit({ ...input, stockOverride: { [shoe.item.id]: { 44: 0 } } }, first)
    expect(r.ok).toBe(true)
    expect(r.rebuilt).toBe(false)
    const changed = r.outfit.items.filter((x, k) => x.item.id !== first.items[k].item.id)
    expect(changed.map((x) => x.category)).toEqual(['shoes'])
    expect(r.outfit.swaps[0]).toMatchObject({ category: 'shoes', reason: 'SIZE_OUT_OF_STOCK', from: { id: shoe.item.id } })
    expect(r.outfit.totalMinor).toBeLessThanOrEqual(120000)
    expect(input.profile).toEqual(profile)
  })

  it('re-validation swaps an item whose price rose past the budget', () => {
    const catalog = smallCatalog()
    const input = { catalog, profile, prefs: prefs({ budgetMinor: 60000 }) }
    const first = ok(buildOutfit(input))
    const victim = first.items[0].item.id
    const pricier = { ...catalog, items: catalog.items.map((i) => (i.id === victim ? { ...i, priceMinor: i.priceMinor + 50000 } : i)) }
    const r = revalidateOutfit({ ...input, catalog: pricier }, first)
    expect(r.ok).toBe(true)
    expect(r.outfit.totalMinor).toBeLessThanOrEqual(60000)
    expect(ids(r.outfit)).not.toContain(victim)
  })

  it('without saved sizes, every size is marked unverified instead of guessed', () => {
    const o = ok(buildOutfit({ catalog: smallCatalog(), profile: { department: 'men' }, prefs: prefs() }))
    for (const x of o.items.filter((x) => x.category !== 'accessory')) {
      expect(x.size).toBeNull()
      expect(x.sizeVerified).toBe(false)
    }
  })
})

describe('no valid combination', () => {
  it('budget too low: reports the cheapest total, the gap and whether basic would fit', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ budgetMinor: 35000 }) })
    expect(r).toMatchObject({ ok: false, error: { code: 'BUDGET_TOO_LOW', cheapestMinor: 45000, gapMinor: 10000, basicCheapestMinor: 30000, basicFits: true } })
  })

  it('size sold out in every item of a category names the category and size', () => {
    const c = smallCatalog()
    for (const i of c.items) if (i.category === 'shoes') i.sizes['44'] = 0
    const r = buildOutfit({ catalog: c, profile, prefs: prefs() })
    expect(r).toMatchObject({ ok: false, error: { code: 'SIZE_UNAVAILABLE', category: 'shoes', size: '44' } })
  })

  it('no item in the chosen colors names the category', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ colors: ['black'] }) })
    // black exists for top, bottom, shoes, outerwear but not accessory
    expect(r).toMatchObject({ ok: false, error: { code: 'COLOR_NO_MATCH', category: 'accessory' } })
  })

  it('rejects a missing or non-positive budget', () => {
    for (const b of [0, -100, NaN, undefined, 12.5]) {
      expect(buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ budgetMinor: b }) }).error.code).toBe('INVALID_BUDGET')
    }
  })

  it('an item with no price is skipped, never counted as free', () => {
    const c = smallCatalog()
    c.items.push(item('top', undefined, ['black'], { XL: 5 }, { id: 'top-no-price' }))
    const o = ok(buildOutfit({ catalog: c, profile, prefs: prefs({ budgetMinor: 45000 }) }))
    expect(ids(o)).not.toContain('top-no-price')
  })
})

describe('color filtering', () => {
  it('"only my colors": every item contains a chosen color', () => {
    const r = buildOutfit({ catalog: realCatalog, profile: { department: 'women', sizes: { top: 'M', bottom: '38', outerwear: 'M', shoes: '39' } }, prefs: { budgetMinor: 200000, colors: ['black', 'beige'], mode: 'full' } })
    for (const o of ok(r) && r.ranked) for (const x of o.items) expect(x.item.colors.some((c) => ['black', 'beige'].includes(c))).toBe(true)
  })

  it('"prefer my colors": other colors are allowed but chosen ones rank higher', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ colors: ['black'], colorMode: 'prefer' }) })
    const o = ok(r)
    expect(o.items.filter((x) => x.item.colors.includes('black')).length).toBeGreaterThanOrEqual(4)
    expect(o.items.some((x) => !x.item.colors.includes('black'))).toBe(true) // the accessory has no black option
  })

  it('forbidden colors are excluded up front', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ forbiddenColors: ['white'] }) })
    for (const o of ok(r) && r.ranked) for (const x of o.items) expect(x.item.colors).not.toContain('white')
  })

  it('an avoided color never appears in the outfit, its alternatives or a re-validated outfit', () => {
    const input = { catalog: smallCatalog(), profile, prefs: prefs({ forbiddenColors: ['black'] }) }
    const r = buildOutfit(input)
    const o = ok(r)
    for (const x of [o, ...r.ranked]) for (const i of x.items) expect(i.item.colors).not.toContain('black')
    const v = revalidateOutfit(input, o)
    for (const i of v.outfit.items) expect(i.item.colors).not.toContain('black')
  })

  it('drops newly avoided colors when revalidating an earlier outfit', () => {
    const input = { catalog: smallCatalog(), profile, prefs: prefs() }
    const original = ok(buildOutfit(input))
    expect(original.items.some(({ item }) => item.colors.includes('black'))).toBe(true)

    const updated = ok(revalidateOutfit({ ...input, prefs: prefs({ forbiddenColors: ['black'] }) }, original))
    for (const { item } of updated.items) expect(item.colors).not.toContain('black')
  })

  it('random avoided colors never leak into any look on the real catalog', () => {
    const sizes = { top: 'M', bottom: '48', outerwear: 'M', shoes: '42' }
    let seed = 7
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
    let built = 0
    for (let n = 0; n < 60; n++) {
      const avoid = COLORS.filter(() => rnd() < 0.25)
      const input = { catalog: realCatalog, profile: { department: 'men', sizes }, prefs: { budgetMinor: 150000, colors: [], mode: 'full', forbiddenColors: avoid } }
      const r = buildOutfit(input)
      if (!r.ok) continue
      built++
      const shown = new Set([r.outfit.key])
      const look = nextLook(r.ranked, r.outfit, shown)
      for (const o of [r.outfit, look, ...r.ranked].filter(Boolean)) for (const x of o.items) expect(x.item.colors.some((c) => avoid.includes(c))).toBe(false)
    }
    expect(built).toBeGreaterThan(10)
  })

  it.each([
    { colors: ['navy'], forbiddenColors: ['white'], sizes: {} },
    { colors: [], forbiddenColors: ['black', 'white', 'brown'], sizes: { shoes: '41' } },
  ])('explains when exclusions remove all matching shoes for %j', ({ colors, forbiddenColors, sizes }) => {
    const input = { catalog: realCatalog, profile: { department: 'men', sizes }, prefs: prefs({ colors, forbiddenColors }) }
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'COLOR_AVOIDED', category: 'shoes', colors: forbiddenColors } })
  })

  it('keeps the stock error when even the avoided shoes are sold out in the requested size', () => {
    const stockOverride = { 'shoes-cheap-black': { 44: 0 }, 'shoes-white': { 44: 0 } }
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ forbiddenColors: ['white'] }), stockOverride })
    expect(r).toMatchObject({ ok: false, error: { code: 'SIZE_UNAVAILABLE', category: 'shoes' } })
  })

  it('explains when avoided colors leave a category empty', () => {
    const r = buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ forbiddenColors: ['white', 'black', 'grey', 'brown', 'beige', 'blue', 'navy'] }) })
    expect(r.ok).toBe(false)
    expect(r.error.code).toBe('COLOR_AVOIDED')
    expect(r.error.category).toBeTruthy()
  })

  it('a swap respects the color filter', () => {
    const c = smallCatalog()
    c.items.push(item('shoes', 5000, ['red'], { 44: 5 }, { id: 'shoes-red-cheap' }))
    c.items.find((i) => i.id === 'shoes-cheap-black').sizes['44'] = 0
    const o = ok(buildOutfit({ catalog: c, profile, prefs: prefs({ colors: ['black', 'white', 'grey', 'brown'] }) }))
    const shoe = o.items.find((x) => x.category === 'shoes')
    expect(shoe.item.id).toBe('shoes-white')
  })

  it('reports which chosen colors the outfit covers', () => {
    const o = ok(buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ colors: ['black', 'red'], colorMode: 'prefer' }) }))
    expect(o.colorsCovered).toEqual(['black'])
    expect(o.colorsMissing).toEqual(['red'])
  })
})

describe('kids department (D40)', () => {
  const kidsProfile = { department: 'kids', sizes: { top: '5-6Y', bottom: '5-6Y', outerwear: '5-6Y', shoes: '30' } }

  it('builds a full kids look in the exact age sizes and swaps the white sneakers sold out in 30', () => {
    const r = buildOutfit({ catalog: realCatalog, profile: kidsProfile, prefs: { budgetMinor: 80000, colors: ['white'], colorMode: 'prefer', mode: 'full' } })
    const o = ok(r)
    expect(o.items).toHaveLength(5)
    for (const x of o.items) {
      expect(x.item.department).toBe('kids')
      expect(x.size).toBe(x.category === 'accessory' ? 'ONE' : kidsProfile.sizes[x.category])
      expect(x.item.sizes[x.size]).toBeGreaterThan(0)
    }
    expect(o.swaps).toEqual([expect.objectContaining({ category: 'shoes', size: '30', reason: 'SIZE_OUT_OF_STOCK', from: expect.objectContaining({ id: 'k-shoes-01' }) })])
    expect(o.totalMinor).toBeLessThanOrEqual(80000)
  })

  it('rebuilds every slot when the department changes, including shared shoe sizes and accessories', () => {
    const input = { catalog: realCatalog, prefs: { budgetMinor: 200000, colors: [], mode: 'full' } }
    const adult = ok(buildOutfit({ ...input, profile: { department: 'women', sizes: { shoes: '38' } } }))
    const result = revalidateOutfit({ ...input, profile: { department: 'kids', sizes: { shoes: '38' } } }, adult)
    expect(result.rebuilt).toBe(true)
    for (const { item } of ok(result).items) expect(item.department).toBe('kids')
  })

  it('never offers an adult item to a kids profile, or a kids item to an adult one', () => {
    const kids = buildOutfit({ catalog: realCatalog, profile: { department: 'kids' }, prefs: { budgetMinor: 200000, colors: [], mode: 'full' } })
    for (const o of ok(kids) && kids.ranked) for (const x of o.items) expect(x.item.department).toBe('kids')
    const men = buildOutfit({ catalog: realCatalog, profile: { department: 'men' }, prefs: { budgetMinor: 200000, colors: [], mode: 'full' } })
    for (const o of ok(men) && men.ranked) for (const x of o.items) expect(x.item.department).toBe('men')
  })

  it('never exceeds the budget across random kids requests on the real catalog', () => {
    let seed = 27
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
    const ages = ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y']
    const colors = ['black', 'white', 'grey', 'navy', 'blue', 'red', 'green', 'pink']
    let found = 0
    for (let k = 0; k < 60; k++) {
      const age = ages[Math.floor(rnd() * ages.length)]
      const shoes = String(24 + Math.floor(rnd() * 15))
      const budgetMinor = 15000 + Math.floor(rnd() * 60000)
      const pick = colors.filter(() => rnd() < 0.3)
      const r = buildOutfit({
        catalog: realCatalog,
        profile: { department: 'kids', sizes: { top: age, bottom: age, outerwear: age, shoes } },
        prefs: { budgetMinor, colors: pick, colorMode: rnd() < 0.5 ? 'only' : 'prefer', mode: rnd() < 0.8 ? 'full' : 'basic' },
      })
      if (!r.ok) continue
      found++
      for (const o of r.ranked) {
        expect(o.totalMinor).toBeLessThanOrEqual(budgetMinor)
        expect(o.totalMinor).toBe(o.itemsMinor + o.shippingMinor)
      }
    }
    expect(found).toBeGreaterThan(20)
  })
})

describe('another look and modes', () => {
  it('basic mode returns three items: top, bottom, shoes', () => {
    const o = ok(buildOutfit({ catalog: smallCatalog(), profile, prefs: prefs({ mode: 'basic' }) }))
    expect(o.items.map((x) => x.category)).toEqual(MODES.basic)
  })

  it('"another look" changes at least two items when possible', () => {
    const r = buildOutfit({ catalog: realCatalog, profile: { department: 'men', sizes: { top: 'M', bottom: '48', outerwear: 'M', shoes: '42' } }, prefs: { budgetMinor: 150000, colors: [], mode: 'full' } })
    const first = ok(r)
    const next = nextLook(r.ranked, first, new Set([first.key]))
    expect(next.key).not.toBe(first.key)
    const before = new Set(ids(first))
    expect(ids(next).filter((id) => !before.has(id)).length).toBeGreaterThanOrEqual(2)
  })

  it('is deterministic for the same input', () => {
    const input = { catalog: realCatalog, profile: { department: 'women', sizes: { top: 'S', bottom: '36', outerwear: 'S', shoes: '37' } }, prefs: { budgetMinor: 120000, colors: ['white'], mode: 'full' } }
    expect(buildOutfit(input).outfit?.key).toBe(buildOutfit(input).outfit?.key)
  })
})

// A dress or jumpsuit replaces top + bottom: 4 pieces instead of 5 (decision D34).
// dressCatalog(): top + bottom looks cost at least 450 ₪, dress looks at least 370 ₪.
describe('dresses and jumpsuits replace top + bottom', () => {
  const input = (over = {}, catalog = dressCatalog()) => ({ catalog, profile: dressProfile, prefs: prefs(over) })
  const shape = (o) => o.items.map((x) => x.category)
  const DRESS_LOOK = ['onepiece', 'shoes', 'outerwear', 'accessory']
  const firstWith = (r, category) => r.ranked.find((o) => o.items[0].category === category)

  it('uses the in-stock dress label across systems independently of the top size', () => {
    const request = input({ budgetMinor: 37000 })
    request.catalog.items.find((i) => i.id === 'dress-black').sizes = { M: 0, 'UK 12': 2 }
    request.profile = { ...dressProfile, sizes: { ...dressProfile.sizes, onepiece: { letters: 'M', UK: 'UK 12' } } }
    const outfit = ok(buildOutfit(request))
    expect(outfit.items[0]).toMatchObject({ category: 'onepiece', size: 'UK 12', sizeVerified: true })
  })

  const byId = Object.fromEntries(merchants.map((m) => [m.id, m]))

  describe('budget', () => {
    it('builds a 4-piece look when only a dress fits, spending exactly the budget', () => {
      // top + bottom looks start at 450 ₪, so 370 ₪ can only be met with the dress
      const r = buildOutfit(input({ budgetMinor: 37000 }))
      const o = ok(r)
      expect(shape(o)).toEqual(DRESS_LOOK)
      expect(ids(o)).toEqual(['dress-black', 'shoes-cheap-black', 'outer-cheap-grey', 'acc-white'])
      expect(o).toMatchObject({ totalMinor: 37000, remainingMinor: 0 })
      expect(r.ranked).toHaveLength(1)
    })

    it('fails one agora below, naming the dress look as the cheapest and offering the basic look', () => {
      const r = buildOutfit(input({ budgetMinor: 36999 }))
      expect(r.error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 37000, gapMinor: 1, basicCheapestMinor: 22000, basicFits: true })
    })

    it('basic mode is dress + shoes: 2 pieces, from 220 ₪', () => {
      // basic top + bottom + shoes costs 300 ₪ at the least
      const o = ok(buildOutfit(input({ budgetMinor: 22000, mode: 'basic' })))
      expect(shape(o)).toEqual(['onepiece', 'shoes'])
      expect(o.totalMinor).toBe(22000)
    })

    it('counts shipping for a dress like for any other item', () => {
      const c = dressCatalog()
      c.items = c.items.filter((i) => i.category !== 'onepiece')
      c.items.push(item('onepiece', 12000, ['black'], { M: 5 }, { id: 'dress-at-b', merchantId: 'b' })) // store B: 20 ₪ shipping below 300 ₪
      const o = ok(buildOutfit(input({ budgetMinor: 39000 }, c)))
      expect(o).toMatchObject({ itemsMinor: 37000, shippingMinor: 2000, totalMinor: 39000 })
      expect(o.stores.map((x) => x.merchantId).sort()).toEqual(['a', 'b'])
      expect(buildOutfit(input({ budgetMinor: 38999 }, c)).error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 39000 })
    })

    it('costOf counts the dress towards the store free-shipping threshold', () => {
      const dress = item('onepiece', 30000, ['black'], { M: 1 }, { merchantId: 'b' }) // 300 ₪ = store B threshold
      const shoes = item('shoes', 10000, ['black'], { 44: 1 })
      expect(costOf([dress, shoes], byId)).toMatchObject({ itemsMinor: 40000, shippingMinor: 0, totalMinor: 40000 })
      expect(costOf([{ ...dress, priceMinor: 29999 }, shoes], byId)).toMatchObject({ shippingMinor: 2000, totalMinor: 41999 })
    })

    it('scoreOutfit rates a 4-piece look on the same 100-point scale', () => {
      const o = firstWith(buildOutfit(input({ budgetMinor: 100000, colors: ['black'], colorMode: 'prefer' })), 'onepiece')
      expect(o.items).toHaveLength(4)
      const ctx = { prefs: { budgetMinor: 100000, colors: ['black'], occasion: null }, profile: dressProfile, taste: {}, merchants: byId }
      const s = scoreOutfit(o.items.map((x) => x.item), ctx)
      expect(s.score).toBe(o.score)
      expect(s.score).toBeGreaterThan(0)
      expect(s.score).toBeLessThanOrEqual(100)
      expect(Object.values(s.breakdown).reduce((a, b) => a + b, 0)).toBeCloseTo(s.score, 0)
    })

    it('never exceeds the budget across many random requests on the mock catalog, dresses included', () => {
      let seed = 7
      const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
      const colors = ['black', 'white', 'grey', 'beige', 'navy', 'blue', 'burgundy', 'green']
      const women = { department: 'women', sizes: { top: 'M', bottom: '38', outerwear: 'M', shoes: '39', onepiece: 'M' } }
      let found = 0
      let withDress = 0
      for (let k = 0; k < 80; k++) {
        const mode = rnd() < 0.8 ? 'full' : 'basic'
        const budgetMinor = 30000 + Math.floor(rnd() * 150000)
        const pick = colors.filter(() => rnd() < 0.3)
        const r = buildOutfit({ catalog: realCatalog, profile: women, prefs: { budgetMinor, colors: pick, colorMode: rnd() < 0.5 ? 'only' : 'prefer', mode } })
        if (!r.ok) continue
        found++
        for (const o of r.ranked) {
          expect(o.totalMinor).toBeLessThanOrEqual(budgetMinor)
          expect(o.totalMinor).toBe(o.itemsMinor + o.shippingMinor)
          const oneDress = o.items[0].category === 'onepiece'
          // the recipe is whole: a dress comes without top and bottom, and top + bottom without a dress
          expect(shape(o)).toEqual(oneDress ? ['onepiece', ...MODES[mode].slice(2)] : MODES[mode])
          if (oneDress) withDress++
        }
      }
      expect(found).toBeGreaterThan(40)
      expect(withDress).toBeGreaterThan(0)
    })
  })

  describe('swaps', () => {
    it('swaps a dress that is sold out in the exact size for another dress and says why', () => {
      const c = dressCatalog()
      c.items.find((i) => i.id === 'dress-black').sizes.M = 0
      // 430 ₪ leaves no room for top + bottom (450 ₪ at the least), so the look stays a dress look
      const o = ok(buildOutfit(input({ budgetMinor: 43000, colors: ['black'], colorMode: 'prefer' }, c)))
      expect(ids(o)).toEqual(['dress-red', 'shoes-cheap-black', 'outer-cheap-grey', 'acc-white'])
      expect(o.swaps).toEqual([
        expect.objectContaining({ category: 'onepiece', size: 'M', reason: 'SIZE_OUT_OF_STOCK', from: expect.objectContaining({ id: 'dress-black' }), to: expect.objectContaining({ id: 'dress-red' }) }),
      ])
      expect(o.totalMinor).toBe(43000)
    })

    it('does not swap into a look that breaks the budget; the error shows the cheapest look in stock', () => {
      const c = dressCatalog()
      c.items.find((i) => i.id === 'dress-black').sizes.M = 0
      const r = buildOutfit(input({ budgetMinor: 40000, colors: ['black'], colorMode: 'prefer' }, c))
      expect(r.error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 43000, gapMinor: 3000 })
    })

    it('uses the size in the profile and never a neighbouring one', () => {
      const profileL = { ...dressProfile, sizes: { ...dressProfile.sizes, onepiece: 'L' } } // the dresses come in M only
      const r = buildOutfit({ catalog: dressCatalog(), profile: profileL, prefs: prefs({ budgetMinor: 37000 }) })
      expect(r.error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 45000 }) // only top + bottom is left
    })

    it('marks the dress size as not verified when the profile has none, and verifies the rest', () => {
      const o = ok(buildOutfit({ catalog: dressCatalog(), profile, prefs: prefs({ budgetMinor: 37000 }) }))
      expect(o.items.map((x) => [x.category, x.size, x.sizeVerified])).toEqual([
        ['onepiece', null, false],
        ['shoes', '44', true],
        ['outerwear', 'XXL', true],
        ['accessory', 'ONE', true],
      ])
    })

    it('falls back to top + bottom, without an error, when no dress can be had', () => {
      const c = dressCatalog()
      for (const i of c.items) if (i.category === 'onepiece') i.sizes.M = 0 // every dress sold out in the profile size
      const r = buildOutfit(input({}, c))
      expect(shape(ok(r))).toEqual(MODES.full)
      for (const o of r.ranked) expect(shape(o)).toEqual(MODES.full)
    })

    it('a dress nobody can wear changes nothing', () => {
      const plain = buildOutfit({ catalog: smallCatalog(), profile: dressProfile, prefs: prefs() })
      const c = dressCatalog()
      for (const i of c.items) if (i.category === 'onepiece') i.sizes = { L: 5 } // the profile wears M
      expect(buildOutfit(input({}, c)).ranked.map((o) => o.key)).toEqual(plain.ranked.map((o) => o.key))
    })

    it('never reports a missing dress as the shortage', () => {
      // No dress in the catalog and no black accessory: the shortage is the accessory, never the dress nobody asked for.
      expect(buildOutfit(input({ colors: ['black'] }, smallCatalog())).error).toMatchObject({ code: 'COLOR_NO_MATCH', category: 'accessory' })
      // A dress that exists but not in the colors is no shortage either: the first missing piece of the full look is named.
      expect(buildOutfit(input({ colors: ['white'] })).error).toMatchObject({ code: 'COLOR_NO_MATCH', category: 'bottom' })
    })

    it('a dress still makes a look when top or bottom cannot be had', () => {
      const c = dressCatalog()
      for (const i of c.items) if (i.category === 'top') i.sizes.XL = 0 // no top in the profile size
      expect(buildOutfit({ catalog: c, profile: dressProfile, prefs: prefs({ mode: 'full' }) }).ranked.every((o) => shape(o).join() === DRESS_LOOK.join())).toBe(true)
      // without a dress the same catalog is a shortage
      const plain = smallCatalog()
      for (const i of plain.items) if (i.category === 'top') i.sizes.XL = 0
      expect(buildOutfit({ catalog: plain, profile: dressProfile, prefs: prefs() }).error).toMatchObject({ code: 'SIZE_UNAVAILABLE', category: 'top', size: 'XL' })
    })

    it('shows a dress swap on the mock catalog', () => {
      // the beige shirt dress (w-onepiece-02) is sold out in M; the look swaps it and says so
      const women = { department: 'women', sizes: { top: 'M', bottom: '38', outerwear: 'M', shoes: '39', onepiece: 'M' } }
      const r = buildOutfit({ catalog: realCatalog, profile: women, prefs: { budgetMinor: 100000, colors: ['beige'], colorMode: 'prefer', mode: 'full' } })
      const swapped = ok(r) && r.ranked.find((o) => o.swaps.some((s) => s.category === 'onepiece'))
      expect(swapped.swaps.find((s) => s.category === 'onepiece')).toMatchObject({ size: 'M', reason: 'SIZE_OUT_OF_STOCK', from: { id: 'w-onepiece-02' } })
      expect(swapped.items[0].item.sizes.M).toBeGreaterThan(0)
    })
  })

  describe('colors', () => {
    const dressesIn = (r) => [...new Set(r.ranked.flatMap((o) => o.items.filter((x) => x.category === 'onepiece').map((x) => x.item.id)))].sort()

    it('"only my colors" applies to the dress like to any other piece', () => {
      const r = buildOutfit(input({ colors: ['black', 'white'], colorMode: 'only' }))
      expect(dressesIn(r)).toEqual(['dress-black']) // not the red dress, not the navy jumpsuit
      expect(r.ranked.some((o) => shape(o).join() === DRESS_LOOK.join())).toBe(true) // and the dress look is still offered
    })

    it('forbidden colors are kept out of the dress too', () => {
      const r = buildOutfit(input({ forbiddenColors: ['black'] }))
      expect(dressesIn(r)).toEqual(['dress-red', 'jumpsuit-navy'])
    })
  })

  describe('re-validation', () => {
    it('rebuilds when the dress color becomes avoided, without reporting a stock swap', () => {
      const first = buildOutfit(input()).ranked.find((o) => ids(o).includes('dress-red'))
      const r = revalidateOutfit(input({ forbiddenColors: ['red'] }), first)
      expect(r).toMatchObject({ ok: true, rebuilt: true, outfit: { swaps: [] } })
      expect(ids(r.outfit)).not.toContain('dress-red')
    })

    it('swaps only the dress when it sells out and keeps the rest of the look', () => {
      const i = input({ budgetMinor: 100000 })
      const first = firstWith(buildOutfit(i), 'onepiece')
      const dress = first.items[0].item.id
      const r = revalidateOutfit({ ...i, stockOverride: { [dress]: { M: 0 } } }, first)
      expect(r).toMatchObject({ ok: true, rebuilt: false })
      expect(r.outfit.items.filter((x, k) => x.item.id !== first.items[k].item.id).map((x) => x.category)).toEqual(['onepiece'])
      expect(r.outfit.swaps[0]).toMatchObject({ category: 'onepiece', reason: 'SIZE_OUT_OF_STOCK', from: { id: dress } })
      expect(r.outfit.totalMinor).toBeLessThanOrEqual(100000)
    })

    it('builds a new top + bottom look when no other dress can take its place', () => {
      const i = input({ budgetMinor: 100000 })
      const first = firstWith(buildOutfit(i), 'onepiece')
      const stockOverride = Object.fromEntries(['dress-black', 'dress-red', 'jumpsuit-navy'].map((id) => [id, { M: 0 }]))
      const r = revalidateOutfit({ ...i, stockOverride }, first)
      expect(r).toMatchObject({ ok: true, rebuilt: true })
      expect(shape(r.outfit)).toEqual(MODES.full)
    })

    it('switches to a dress look when top or bottom sell out', () => {
      const i = input({ budgetMinor: 100000 })
      const first = firstWith(buildOutfit(i), 'top')
      const stockOverride = { 'top-cheap-black': { XL: 0 }, 'top-white': { XL: 0 } }
      const r = revalidateOutfit({ ...i, stockOverride }, first)
      expect(r).toMatchObject({ ok: true, rebuilt: true })
      expect(shape(r.outfit)).toEqual(DRESS_LOOK)
    })

    it('swaps a dress whose price rose past the budget for a cheaper dress and says why', () => {
      // 430 ₪ budget: the red dress look costs exactly 430 ₪, the black dress look 370 ₪
      const i = input({ budgetMinor: 43000, colors: ['red'], colorMode: 'prefer' })
      const first = buildOutfit(i).ranked.find((o) => o.items[0].item.id === 'dress-red')
      expect(first.totalMinor).toBe(43000)
      const pricier = { ...i.catalog, items: i.catalog.items.map((x) => (x.id === 'dress-red' ? { ...x, priceMinor: 24000 } : x)) }
      // the red dress now makes the look 490 ₪
      const r = revalidateOutfit({ ...i, catalog: pricier }, first)
      expect(r).toMatchObject({ ok: true, rebuilt: false })
      expect(r.outfit.swaps).toHaveLength(1)
      expect(r.outfit.swaps[0]).toMatchObject({ category: 'onepiece', reason: 'PRICE_INCREASE', from: { id: 'dress-red' }, to: { id: 'dress-black' } })
      expect(ids(r.outfit).slice(1)).toEqual(ids(first).slice(1)) // shoes, outerwear and accessory stay
      expect(r.outfit.totalMinor).toBe(37000)
    })

    it('reports the cheapest look when a price rise leaves no look within the budget', () => {
      const i = input({ budgetMinor: 37000 })
      const first = ok(buildOutfit(i))
      const pricier = { ...i.catalog, items: i.catalog.items.map((x) => (x.id === 'dress-black' ? { ...x, priceMinor: 15000 } : x)) }
      // 370 ₪ becomes 400 ₪: over budget, and no other dress is cheaper
      const r = revalidateOutfit({ ...i, catalog: pricier }, first)
      expect(r.ok).toBe(false)
      expect(r.error).toMatchObject({ code: 'BUDGET_TOO_LOW', cheapestMinor: 40000 })
    })

    it('re-checks the dress against the size now in the profile', () => {
      const c = dressCatalog()
      c.items.find((x) => x.id === 'dress-red').sizes = { M: 5, L: 3 } // only the red dress also comes in L
      const i = input({ colors: ['black'], colorMode: 'prefer' }, c)
      const first = buildOutfit(i).ranked.find((o) => o.items[0].item.id === 'dress-black')
      const wearsL = { ...dressProfile, sizes: { ...dressProfile.sizes, onepiece: 'L' } }
      const r = revalidateOutfit({ ...i, profile: wearsL }, first)
      expect(r).toMatchObject({ ok: true, rebuilt: false })
      expect(r.outfit.swaps[0]).toMatchObject({ category: 'onepiece', reason: 'SIZE_OUT_OF_STOCK', size: 'L', from: { id: 'dress-black' }, to: { id: 'dress-red' } })
      expect(r.outfit.items[0]).toMatchObject({ category: 'onepiece', size: 'L', sizeVerified: true })
    })
  })

  describe('another look', () => {
    const look = (...names) => ({ key: names.join('|'), items: names.map((id) => ({ item: { id } })) })

    it('counts a dress in place of top + bottom as two replaced pieces', () => {
      const current = look('top', 'bottom', 'shoes', 'outer', 'acc')
      const oneShoe = look('top', 'bottom', 'shoes-2', 'outer', 'acc') // one piece replaced
      const dress = look('dress', 'shoes', 'outer', 'acc') // two pieces replaced by one
      expect(nextLook([oneShoe, dress], current)).toBe(dress)
      // and the other way round
      const dressNow = look('dress', 'shoes', 'outer', 'acc')
      expect(nextLook([look('dress', 'shoes-2', 'outer', 'acc'), current], dressNow)).toBe(current)
    })

    it('keeps its old rule for looks of the same shape, and falls back to the best one when none differs enough', () => {
      const current = look('a', 'b', 'c', 'd', 'e')
      expect(nextLook([look('a', 'b', 'c', 'd', 'x'), look('a', 'b', 'c', 'y', 'x')], current).key).toBe('a|b|c|y|x')
      const near = look('a', 'b', 'c', 'd', 'x')
      expect(nextLook([near], current)).toBe(near)
    })

    it('moves between dress looks and top + bottom looks, replacing at least two pieces', () => {
      const r = buildOutfit(input({ budgetMinor: 100000 }))
      const current = firstWith(r, 'onepiece')
      const next = nextLook(r.ranked, current, new Set([current.key]))
      expect(next.key).not.toBe(current.key)
      const before = new Set(ids(current))
      const after = new Set(ids(next))
      const replaced = Math.max(ids(next).filter((id) => !before.has(id)).length, ids(current).filter((id) => !after.has(id)).length)
      expect(replaced).toBeGreaterThanOrEqual(2)
    })

    it('a session of clicks shows both kinds of look and repeats none', () => {
      const r = buildOutfit(input({ budgetMinor: 100000 }))
      let current = r.outfit
      const shown = new Set([current.key])
      const shapes = new Set([shape(current).join()])
      for (let k = 0; k < 15; k++) {
        const next = nextLook(r.ranked, current, shown)
        expect(shown.has(next.key)).toBe(false)
        shown.add(next.key)
        shapes.add(shape(next).join())
        current = next
      }
      expect(shapes).toEqual(new Set([MODES.full.join(), DRESS_LOOK.join()]))
    })
  })
})

describe('catalog', () => {
  it('the mock catalog has dresses and jumpsuits for women only, and still five full categories per department', () => {
    const count = (d, c) => realCatalog.items.filter((i) => i.department === d && i.category === c).length
    expect(count('women', 'onepiece')).toBeGreaterThanOrEqual(3)
    expect(count('men', 'onepiece')).toBe(0)
    for (const d of ['men', 'women']) for (const c of MODES.full) expect(count(d, c)).toBeGreaterThanOrEqual(3)
  })

  it('accepts the one-piece category and rejects other unknown categories', () => {
    expect(validateCatalog(dressCatalog())).toEqual([])
    const bad = dressCatalog()
    bad.items.find((i) => i.id === 'dress-red').category = 'dress'
    expect(validateCatalog(bad)).toEqual(['item dress-red: unknown category "dress"'])
  })

  it('the mock catalog is valid; the adult departments keep 60–100 items across all five categories', () => {
    expect(validateCatalog(realCatalog)).toEqual([])
    const adult = realCatalog.items.filter((i) => i.department !== 'kids') // the brief's MVP catalog (kids came later, D40)
    expect(adult.length).toBeGreaterThanOrEqual(60)
    expect(adult.length).toBeLessThanOrEqual(100)
    for (const cat of MODES.full) expect(adult.some((i) => i.category === cat)).toBe(true)
  })

  it('every department, kids included, has at least 3 items in each category (D31, D40)', () => {
    expect(DEPARTMENTS).toEqual(['men', 'women', 'kids'])
    for (const d of DEPARTMENTS)
      for (const c of CATEGORIES) expect(realCatalog.items.filter((i) => i.department === d && i.category === c).length, `${d}/${c}`).toBeGreaterThanOrEqual(3)
  })

  it('kids items use age labels, EU kids shoes 24–38 and one-size accessories, on invented stores only', () => {
    const kids = realCatalog.items.filter((i) => i.department === 'kids')
    const ages = ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y']
    for (const i of kids) {
      const sizes = Object.keys(i.sizes)
      if (i.category === 'accessory') expect(sizes).toEqual(['ONE'])
      else if (i.category === 'shoes') for (const s of sizes) expect(Number(s) >= 24 && Number(s) <= 38, `${i.id} ${s}`).toBe(true)
      else expect(sizes).toEqual(ages)
      expect(i.sourceUrl).toMatch(/^https:\/\/example\.com\//)
      expect(realCatalog.merchants.find((m) => m.id === i.merchantId).mock).toBe(true)
    }
  })

  it('the validator catches a bad item', () => {
    const bad = structuredClone(smallCatalog())
    bad.items[0].priceMinor = 12.5
    bad.items[1].colors = ['teal']
    bad.items[2].sizes = { 46: -1 }
    expect(validateCatalog(bad)).toHaveLength(3)
  })
})

describe('sale-only mode', () => {
  it('calculates card savings only for valid discounts', () => {
    expect(savingOf({ priceMinor: 10000, originalPriceMinor: 12550 })).toBe(2550)
    for (const originalPriceMinor of [undefined, null, 0, 10000, 9000, 12000.5, '15000']) {
      expect(savingOf({ priceMinor: 10000, originalPriceMinor })).toBe(0)
    }
  })

  it('requires a confirmed discount for every item and alternative', () => {
    const catalog = smallCatalog()
    for (const i of catalog.items) {
      if (!i.id.includes('cheap')) i.originalPriceMinor = i.priceMinor + 5000
    }
    const input = { catalog, profile, prefs: prefs({ budgetMinor: 150000, saleOnly: true }) }
    const result = buildOutfit(input)
    expect(ok(result).items).toHaveLength(5)
    for (const o of result.ranked) {
      expect(o.items.every(({ item }) => item.originalPriceMinor > item.priceMinor)).toBe(true)
      expect(o.totalMinor).toBeLessThanOrEqual(input.prefs.budgetMinor)
    }
    expect(ok(buildOutfit({ ...input, prefs: prefs({ budgetMinor: 45000 }) })).totalMinor).toBe(45000)
    const top = catalog.items.find((i) => i.id === 'top-white')
    top.originalPriceMinor = top.priceMinor
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'NO_SALE_ITEMS', category: 'top' } })
  })

  it('uses a discounted dress when tops are full price and rejects it once the sale ends', () => {
    const catalog = dressCatalog()
    for (const i of catalog.items) {
      if (i.category !== 'top' && (i.category !== 'onepiece' || i.id === 'dress-black')) {
        i.originalPriceMinor = i.priceMinor + 5000
      }
    }
    const input = { catalog, profile: dressProfile, prefs: prefs({ saleOnly: true }) }
    const outfit = ok(buildOutfit(input))
    expect(ids(outfit)).toContain('dress-black')
    expect(outfit.items).toHaveLength(4)
    delete catalog.items.find((i) => i.id === 'dress-black').originalPriceMinor
    expect(revalidateOutfit(input, outfit)).toMatchObject({ ok: false, error: { code: 'NO_SALE_ITEMS', category: 'top' } })
  })

  it('reports avoided colors only when a discounted top exists in sale-only mode', () => {
    const catalog = smallCatalog()
    const input = { catalog, profile, prefs: prefs({ saleOnly: true, forbiddenColors: ['white'] }) }
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'NO_SALE_ITEMS', category: 'top' } })
    const top = catalog.items.find((i) => i.id === 'top-white')
    top.originalPriceMinor = top.priceMinor + 5000
    expect(buildOutfit(input)).toMatchObject({ ok: false, error: { code: 'COLOR_AVOIDED', category: 'top' } })
  })

  it('swaps an item whose discount ends, without using regular-price items', () => {
    const catalog = smallCatalog()
    for (const i of catalog.items) i.originalPriceMinor = i.priceMinor + 5000
    const input = { catalog, profile, prefs: prefs({ budgetMinor: 150000, saleOnly: true }) }
    const outfit = ok(buildOutfit(input))
    const top = catalog.items.find((i) => i.id === outfit.items[0].item.id)
    top.originalPriceMinor = top.priceMinor
    const refreshed = ok(revalidateOutfit(input, outfit))
    expect(refreshed.items[0].item.id).not.toBe(top.id)
    expect(refreshed.items.every(({ item }) => item.originalPriceMinor > item.priceMinor)).toBe(true)
    expect(refreshed.swaps[0].reason).toBe('SALE_ENDED')
  })
})
