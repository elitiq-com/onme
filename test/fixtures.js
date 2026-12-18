// Small hand-made catalog so test expectations are easy to check by hand.
// Prices in agorot. One store with free shipping keeps arithmetic simple,
// a second store is used where shipping matters.
export const merchants = [
  { id: 'a', name: 'Store A', shippingMinor: 0, freeShippingOverMinor: null, url: 'https://example.com/a' },
  { id: 'b', name: 'Store B', shippingMinor: 2000, freeShippingOverMinor: 30000, url: 'https://example.com/b' },
]

let n = 0
export function item(category, priceMinor, colors, sizes, extra = {}) {
  n++
  return {
    id: extra.id || `${category}-${n}`,
    name: extra.name || `${category} ${n}`,
    category,
    department: 'men',
    merchantId: extra.merchantId || 'a',
    priceMinor,
    currency: 'ILS',
    colors,
    fit: extra.fit ?? null,
    styles: extra.styles || ['casual'],
    sizes,
    image: `images/placeholders/${category}.svg`,
    sourceUrl: 'https://example.com/x',
  }
}

export const profile = { department: 'men', sizes: { top: 'XL', bottom: '46', outerwear: 'XXL', shoes: '44' }, fit: null }

/** Five categories, two or three items each. Cheapest full outfit = 100+100+100+100+100 = 500.00 ₪. */
export function smallCatalog() {
  return {
    merchants,
    items: [
      item('top', 10000, ['black'], { XL: 5 }, { id: 'top-cheap-black' }),
      item('top', 20000, ['white'], { XL: 5 }, { id: 'top-white' }),
      item('bottom', 10000, ['black'], { 46: 5 }, { id: 'bottom-cheap-black' }),
      item('bottom', 25000, ['beige'], { 46: 5 }, { id: 'bottom-beige' }),
      item('shoes', 10000, ['black'], { 43: 9, 44: 5, 45: 9 }, { id: 'shoes-cheap-black' }),
      item('shoes', 30000, ['white'], { 44: 5 }, { id: 'shoes-white' }),
      item('outerwear', 10000, ['grey'], { XXL: 5 }, { id: 'outer-cheap-grey' }),
      item('outerwear', 15000, ['black'], { XXL: 5 }, { id: 'outer-black' }),
      item('accessory', 10000, ['brown'], { ONE: 5 }, { id: 'acc-cheap-brown' }),
      item('accessory', 5000, ['white'], { ONE: 5 }, { id: 'acc-white' }),
    ],
  }
}

/** The same profile with a dress / jumpsuit size. Department labels in these fixtures are arbitrary: the engine only compares them. */
export const dressProfile = { ...profile, sizes: { ...profile.sizes, onepiece: 'M' } }

/**
 * smallCatalog() plus a black dress (120 ₪), a red dress (180 ₪) and a navy jumpsuit (250 ₪), all in size M.
 * Cheapest full look with a dress = 120 + 100 + 100 + 50 = 370 ₪ in 4 pieces, against 450 ₪ in 5 pieces with top + bottom.
 * Cheapest basic look with a dress = 120 + 100 = 220 ₪ in 2 pieces, against 300 ₪ in 3.
 */
export function dressCatalog() {
  const c = smallCatalog()
  c.items.push(
    item('onepiece', 12000, ['black'], { M: 5 }, { id: 'dress-black' }),
    item('onepiece', 18000, ['red'], { M: 5 }, { id: 'dress-red' }),
    item('onepiece', 25000, ['navy'], { M: 5 }, { id: 'jumpsuit-navy' }),
  )
  return c
}

export const prefs = (over = {}) => ({ budgetMinor: 100000, colors: [], colorMode: 'only', mode: 'full', ...over })

export const ids = (outfit) => outfit.items.map((x) => x.item.id)
