import { describe, expect, it } from 'vitest'
import { buildOutfit, revalidateOutfit, nextLook, costOf, validateCatalog, MODES, COLORS } from '../src/outfit-engine/index.js'
import realCatalog from '../src/data/catalog.json'
import { smallCatalog, profile, prefs, ids, item, merchants } from './fixtures.js'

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

describe('catalog', () => {
  it('the mock catalog is valid and has 60–100 items across all five categories', () => {
    expect(validateCatalog(realCatalog)).toEqual([])
    expect(realCatalog.items.length).toBeGreaterThanOrEqual(60)
    expect(realCatalog.items.length).toBeLessThanOrEqual(100)
    for (const cat of MODES.full) expect(realCatalog.items.some((i) => i.category === cat)).toBe(true)
  })

  it('the validator catches a bad item', () => {
    const bad = structuredClone(smallCatalog())
    bad.items[0].priceMinor = 12.5
    bad.items[1].colors = ['teal']
    bad.items[2].sizes = { 46: -1 }
    expect(validateCatalog(bad)).toHaveLength(3)
  })
})
