import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/feed-import/csv.js'
import { isBabySize, isToddler, normalizeAge, normalizeCategory, normalizeColors, normalizeDepartments, normalizeSize, toMinor, stableId } from '../src/feed-import/normalize.js'

describe('CSV parser', () => {
  it('handles quotes, escaped quotes, embedded commas/newlines, CRLF and BOM', () => {
    const text = '﻿id,name,price\r\n1,"Shirt, white",29.99\r\n2,"Say ""hi""\nthere",10\r\n'
    expect(parseCsv(text)).toEqual([
      { id: '1', name: 'Shirt, white', price: '29.99' },
      { id: '2', name: 'Say "hi"\nthere', price: '10' },
    ])
  })
  it('sniffs pipe and tab delimiters', () => {
    expect(parseCsv('a|b\n1|2')).toEqual([{ a: '1', b: '2' }])
    expect(parseCsv('a\tb\n1\t2')).toEqual([{ a: '1', b: '2' }])
  })
})

describe('colors', () => {
  it.each([
    ['Black', ['black']],
    ['Navy Blue', ['navy']],
    ['light blue', ['blue']],
    ['Off-White', ['white']],
    ['Black/White', ['black', 'white']],
    ['Washed Denim', ['blue']],
    ['Khaki', ['olive']],
    ['שחור', ['black']],
    ['כחול כהה', ['navy']],
  ])('%s → %j', (text, want) => expect(normalizeColors(text)).toEqual(want))
  it('returns null for unknown colors', () => {
    expect(normalizeColors('Aurora Borealis')).toBeNull()
    expect(normalizeColors('')).toBeNull()
  })
})

describe('categories', () => {
  it.each([
    ['Men > Jeans', 'Slim boot-cut jeans', 'bottom'],
    ['Women > Shoes > Boots', 'Leather ankle boots', 'shoes'],
    ['', 'Wool blend overcoat', 'outerwear'],
    ['Men > Tops', 'Oxford shirt', 'top'],
    ['Accessories', 'Leather belt', 'accessory'],
    ['Women > Knitwear', 'Ribbed cardigan', 'top'],
  ])('%s / %s → %s', (cat, name, want) => expect(normalizeCategory(cat, name)).toBe(want))
  it('excludes dresses, swimwear, underwear and socks (decision D5)', () => {
    expect(normalizeCategory('Women > Dresses', 'Midi dress')).toBeNull()
    expect(normalizeCategory('', 'Shirt dress')).toBeNull()
    expect(normalizeCategory('Swimwear', 'Bikini top')).toBeNull()
    expect(normalizeCategory('Men', 'Sport socks 3 pack')).toBeNull()
  })
})

describe('departments', () => {
  it('maps gender fields and category context for adults', () => {
    expect(normalizeDepartments('female')).toEqual(['women'])
    expect(normalizeDepartments('Male')).toEqual(['men'])
    expect(normalizeDepartments('unisex')).toEqual(['men', 'women'])
    expect(normalizeDepartments('', 'Women > Tops')).toEqual(['women'])
    expect(normalizeDepartments('', 'Men > Tops')).toEqual(['men'])
    expect(normalizeDepartments('', 'Womens shoes')).toEqual(['women']) // "women" must not read as "men"
    expect(normalizeDepartments('', 'Accessories')).toBeNull()
  })
  it('maps kid, child, boy, girl, junior, teen and Impact AgeGroup Kids / Toddler to one kids department (D34)', () => {
    expect(normalizeDepartments('kids')).toEqual(['kids'])
    expect(normalizeDepartments('Boys')).toEqual(['kids'])
    expect(normalizeDepartments('Girls')).toEqual(['kids'])
    expect(normalizeDepartments('Junior')).toEqual(['kids'])
    expect(normalizeDepartments('Teen')).toEqual(['kids'])
    expect(normalizeDepartments('', "Children's > Shoes")).toEqual(['kids'])
    expect(normalizeDepartments('male', 'Boys > Tops')).toEqual(['kids']) // a boy's item, not a men's item
    expect(normalizeDepartments('Unisex Kids')).toEqual(['kids']) // Impact: Gender + AgeGroup
    expect(normalizeDepartments('Female Toddler')).toEqual(['kids']) // kept only in sizes from 2Y up (build step)
    expect(normalizeDepartments('Male Adult')).toEqual(['men'])
  })
  it('keeps dropping baby, infant, newborn and maternity', () => {
    expect(normalizeDepartments('Maternity')).toBeNull()
    expect(normalizeDepartments('Unisex Newborn')).toBeNull()
    expect(normalizeDepartments('Unisex Infant')).toBeNull()
    expect(normalizeDepartments('Baby')).toBeNull()
    expect(normalizeDepartments('', 'Baby > Girls > Tops')).toBeNull()
  })
  it('matches whole words, so "Boyfriend jeans" and "Girlfriend tee" stay adult', () => {
    expect(normalizeDepartments('female', 'Women > Jeans', 'Boyfriend jeans')).toEqual(['women'])
    expect(normalizeDepartments('', 'Women > Tops', 'Girlfriend tee')).toEqual(['women'])
    expect(isToddler('Unisex Toddler')).toBe(true)
    expect(isToddler('Unisex Kids', 'Kids > Tops')).toBe(false)
  })
})

describe('sizes (no conversion between systems)', () => {
  it.each([
    ['XL', 'top', {}, 'XL'],
    ['X-Large', 'outerwear', {}, 'XL'],
    ['2XL', 'top', {}, 'XXL'],
    ['UK 10', 'top', {}, 'UK 10'],
    ['46', 'bottom', {}, '46'],
    ['W32 L32', 'bottom', {}, 'W32 L32'],
    ['W32/L34', 'bottom', {}, 'W32 L34'],
    ['EU 44', 'shoes', {}, '44'],
    ['44', 'shoes', {}, '44'],
    ['42 1/2', 'shoes', {}, '42.5'],
    ['UK 9', 'shoes', {}, 'UK 9'],
    ['9', 'shoes', { shoeSystem: 'UK' }, 'UK 9'],
    ['11 (45)', 'shoes', {}, '45'],
    ['O/S', 'accessory', {}, 'ONE'],
    ['One Size', 'accessory', {}, 'ONE'],
    ['', 'accessory', {}, 'ONE'],
  ])('%s (%s) → %s', (text, cat, opts, want) => expect(normalizeSize(text, cat, opts)).toBe(want))
  it('refuses labels it cannot place', () => {
    expect(normalizeSize('9', 'shoes')).toBeNull() // bare small number with no system configured
    expect(normalizeSize('One Size', 'top')).toBeNull()
    expect(normalizeSize('85cm', 'accessory')).toBeNull()
    expect(normalizeSize('Petite 8', 'bottom')).toBeNull()
  })
})

describe('kids sizes (D34: age labels, EU kids shoes, never converted)', () => {
  const kids = { kids: true }
  it.each([
    ['Age 3-4', 'top', kids, '3-4Y'],
    ['3-4 Years', 'bottom', kids, '3-4Y'],
    ['3-4 yrs', 'outerwear', kids, '3-4Y'],
    ['3-4Y', 'top', kids, '3-4Y'],
    ['13-14 years', 'top', kids, '13-14Y'],
    ['Ages 9 to 10 years', 'bottom', kids, '9-10Y'],
    ['7Y', 'top', kids, '7Y'],
    ['Age 7', 'top', kids, '7Y'],
    ['M', 'top', kids, 'M'], // the store's own letter label is kept as it is
    ['28', 'shoes', kids, '28'],
    ['EU 24', 'shoes', kids, '24'],
    ['38', 'shoes', kids, '38'],
    ['12 (31)', 'shoes', kids, '31'],
    ['UK 10', 'shoes', kids, 'UK 10'],
    ['10', 'shoes', { ...kids, shoeSystem: 'UK' }, 'UK 10'],
    ['One Size', 'accessory', kids, 'ONE'],
  ])('%s (%s) → %s', (text, cat, opts, want) => expect(normalizeSize(text, cat, opts)).toBe(want))
  it('refuses what is not a kids label, and never reads adult labels as ages', () => {
    expect(normalizeSize('3-4Y', 'top')).toBeNull() // age labels only on kids rows
    expect(normalizeSize('28', 'shoes')).toBeNull() // EU 28 is not an adult shoe size
    expect(normalizeSize('8-10', 'top', kids)).toBeNull() // no age word or year unit: not an age
    expect(normalizeSize('22', 'shoes', kids)).toBeNull() // below EU kids 24
    expect(normalizeSize('EU 40', 'shoes', kids)).toBeNull() // above EU kids 38
    expect(normalizeAge('16-18Y')).toBeNull()
    expect(normalizeAge('4-3Y')).toBeNull()
    expect(normalizeAge('46')).toBeNull()
  })
  it('spots baby sizes on kids rows; toddler rows pass only from 2Y up', () => {
    for (const [text, cat] of [['18-24M', 'top'], ['3-6 months', 'bottom'], ['Newborn', 'top'], ['1-2Y', 'top'], ['22', 'shoes'], ['EU 23', 'shoes'], ['6 (22)', 'shoes']])
      expect(isBabySize(text, cat), text).toBe(true)
    for (const [text, cat] of [['2-3Y', 'top'], ['Age 13-14', 'bottom'], ['M', 'top'], ['24', 'shoes'], ['UK 10', 'shoes'], ['1Y', 'shoes'], ['One Size', 'accessory']])
      expect(isBabySize(text, cat), text).toBe(false)
    const toddler = { toddler: true }
    expect(isBabySize('2-3Y', 'top', toddler)).toBe(false)
    expect(isBabySize('25', 'shoes', toddler)).toBe(false)
    expect(isBabySize('18-24M', 'top', toddler)).toBe(true)
    expect(isBabySize('M', 'top', toddler)).toBe(true) // age not shown
    expect(isBabySize('UK 8', 'shoes', toddler)).toBe(true)
    expect(isBabySize('One Size', 'accessory', toddler)).toBe(true)
  })
})

describe('money and ids', () => {
  it('parses prices to agorot and never returns 0 for junk', () => {
    expect(toMinor('29.99')).toBe(2999)
    expect(toMinor('129,9')).toBe(12990)
    expect(toMinor('ILS 149')).toBe(14900)
    expect(toMinor(59.5)).toBe(5950)
    expect(toMinor('')).toBeNull()
    expect(toMinor('0.00')).toBeNull()
    expect(toMinor('free')).toBeNull()
  })
  it('stable ids do not change between runs', () => {
    expect(stableId('asos|men|123')).toBe(stableId('asos|men|123'))
    expect(stableId('asos|men|123')).not.toBe(stableId('asos|men|124'))
  })
})
