import { describe, expect, it } from 'vitest'
import { buildOutfit, revalidateOutfit, nextLook, costOf, validateCatalog, MODES, COLORS, DEPARTMENTS, CATEGORIES } from '../src/outfit-engine/index.js'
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

describe('kids department (D34)', () => {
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

describe('catalog', () => {
  it('the mock catalog is valid; the adult departments keep 60–100 items across all five categories', () => {
    expect(validateCatalog(realCatalog)).toEqual([])
    const adult = realCatalog.items.filter((i) => i.department !== 'kids') // the brief's MVP catalog (kids came later, D34)
    expect(adult.length).toBeGreaterThanOrEqual(60)
    expect(adult.length).toBeLessThanOrEqual(100)
    for (const cat of MODES.full) expect(adult.some((i) => i.category === cat)).toBe(true)
  })

  it('every department, kids included, has at least 3 items in each category (D31, D34)', () => {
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
