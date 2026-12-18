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

export const prefs = (over = {}) => ({ budgetMinor: 100000, colors: [], colorMode: 'only', mode: 'full', ...over })

export const ids = (outfit) => outfit.items.map((x) => x.item.id)
