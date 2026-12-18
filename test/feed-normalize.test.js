import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/feed-import/csv.js'
import { normalizeCategory, normalizeColors, normalizeDepartments, normalizeSize, toMinor, stableId } from '../src/feed-import/normalize.js'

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
  it('maps gender fields and category context, adults only', () => {
    expect(normalizeDepartments('female')).toEqual(['women'])
    expect(normalizeDepartments('Male')).toEqual(['men'])
    expect(normalizeDepartments('unisex')).toEqual(['men', 'women'])
    expect(normalizeDepartments('', 'Women > Tops')).toEqual(['women'])
    expect(normalizeDepartments('', 'Men > Tops')).toEqual(['men'])
    expect(normalizeDepartments('', 'Womens shoes')).toEqual(['women']) // "women" must not read as "men"
    expect(normalizeDepartments('kids')).toBeNull()
    expect(normalizeDepartments('Maternity')).toBeNull()
    expect(normalizeDepartments('Unisex Newborn')).toBeNull()
    expect(normalizeDepartments('male', 'Boys > Tops')).toBeNull()
    expect(normalizeDepartments('', 'Accessories')).toBeNull()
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
