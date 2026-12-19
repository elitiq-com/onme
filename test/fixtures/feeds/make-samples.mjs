// Writes SYNTHETIC sample feeds (awin-sample.csv, impact-sample.json) used by the
// importer tests and `npm run feeds:sample`. Brands, products and links are invented.
// Run: node test/fixtures/feeds/make-samples.mjs
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (f) => fileURLToPath(new URL(f, import.meta.url))
let seed = 7
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))

// [gender, category path, name, colour, price ₪, sizes]
const L = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const awinProducts = [
  ['male', 'Men > Tops > Shirts', 'Oxford shirt, regular fit', 'White', 129.9, L],
  ['male', 'Men > Tops > T-Shirts', 'Heavyweight tee', 'Black', 59.9, L],
  ['male', 'Men > Knitwear', 'Merino crew jumper', 'Navy', 189.9, L],
  ['male', 'Men > Tops', 'Linen overshirt', 'Khaki', 159.9, L],
  ['male', 'Men > Jeans', 'Straight jeans', 'Washed Denim', 179.9, ['44', '46', '48', '50', '52']],
  ['male', 'Men > Trousers', 'Tailored trousers', 'Charcoal', 219.9, ['44', '46', '48', '50', '52']],
  ['male', 'Men > Trousers', 'Chinos', 'Stone', 149.9, ['44', '46', '48', '50']],
  ['male', 'Men > Shoes > Trainers', 'Leather trainers', 'White', 299.9, ['UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11']],
  ['male', 'Men > Shoes > Boots', 'Chelsea boots', 'Brown', 399.9, ['UK 8', 'UK 9', 'UK 10']],
  ['male', 'Men > Shoes', 'Derby shoes', 'Black', 349.9, ['8', '9', '10', '11']],
  ['male', 'Men > Coats & Jackets', 'Wool blend overcoat', 'Grey', 499.9, L],
  ['male', 'Men > Coats & Jackets', 'Denim jacket', 'Light Blue', 239.9, L],
  ['male', 'Men > Coats & Jackets', 'Bomber jacket', 'Olive', 269.9, L],
  ['male', 'Men > Accessories', 'Leather belt', 'Brown', 89.9, ['One Size']],
  ['male', 'Men > Accessories', 'Wool scarf', 'Burgundy', 119.9, ['One Size']],
  ['male', 'Men > Accessories', 'Canvas tote bag', 'Beige', 69.9, ['']],
  ['female', 'Women > Tops', 'Satin blouse', 'Ivory', 149.9, L],
  ['female', 'Women > Tops', 'Rib tank top', 'Black', 49.9, L],
  ['female', 'Women > Knitwear', 'Soft cardigan', 'Oatmeal', 139.9, L],
  ['female', 'Women > Jeans', 'High-rise wide jeans', 'Mid Blue Denim', 189.9, ['34', '36', '38', '40', '42']],
  ['female', 'Women > Skirts', 'Pleated midi skirt', 'Camel', 169.9, ['34', '36', '38', '40']],
  ['female', 'Women > Trousers', 'Wide-leg trousers', 'Black', 179.9, ['34', '36', '38', '40', '42']],
  ['female', 'Women > Shoes', 'Ballet flats', 'Black', 159.9, ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7']],
  ['female', 'Women > Shoes > Boots', 'Ankle boots', 'Dark Brown', 379.9, ['UK 4', 'UK 5', 'UK 6']],
  ['female', 'Women > Shoes', 'White trainers', 'White', 249.9, ['UK 4', 'UK 5', 'UK 6', 'UK 7']],
  ['female', 'Women > Coats & Jackets', 'Tailored blazer', 'Black', 349.9, L],
  ['female', 'Women > Coats & Jackets', 'Trench coat', 'Sand', 449.9, L],
  ['female', 'Women > Coats & Jackets', 'Cropped denim jacket', 'Blue', 219.9, L],
  ['female', 'Women > Accessories > Bags', 'Leather shoulder bag', 'Black', 229.9, ['One Size']],
  ['female', 'Women > Accessories', 'Silk-feel scarf', 'Pink', 89.9, ['One Size']],
  ['female', 'Women > Accessories', 'Thin leather belt', 'Tan', 79.9, ['One Size']],
  // a dress is kept, as a one-piece item (decision D34). Its position matters: it fixes the PRNG sequence below.
  ['female', 'Women > Dresses', 'Shirt dress', 'Blue', 199.9, ['S', 'M']],
  // rows the importer must drop
  ['kids', 'Kids > Tops', 'Kids tee', 'Red', 39.9, ['7Y', '8Y']], // not adult
  ['male', 'Men > Tops', 'Graphic tee', 'Aurora Borealis', 69.9, ['M']], // unknown colour
  ['male', 'Men > Socks', 'Sport socks 3 pack', 'White', 29.9, ['One Size']], // category not used
]

// Column names as documented by Awin (Legacy feed + fashion vertical). No item_group_id in this format.
const awinHeader = ['aw_deep_link', 'product_name', 'aw_product_id', 'merchant_product_id', 'merchant_image_url', 'description', 'merchant_category', 'search_price', 'merchant_name', 'merchant_id', 'currency', 'merchant_deep_link', 'last_updated', 'brand_name', 'colour', 'suitable_for', 'size', 'stock_quantity', 'in_stock', 'pre_order', 'size_stock_amount']
const awLink = (id, dest) => `https://www.awin1.com/cread.php?awinmid=0000&awinaffid=000000&ued=${encodeURIComponent(dest)}`
const lines = [awinHeader.join(',')]
let id = 1000
awinProducts.forEach(([gender, cat, name, colour, price, sizes], p) => {
  for (const size of sizes) {
    const qty = rnd() < 0.15 ? 0 : 1 + Math.floor(rnd() * 20)
    id++
    lines.push(
      [
        awLink(id, `https://example.com/north/p/${p}`),
        name,
        id,
        `SN-${p}-${size || 'OS'}`,
        `https://example.com/img/sample-north/${p}.jpg`,
        `Synthetic sample product ${p}`,
        cat,
        price.toFixed(2),
        'Sample Store North',
        '0000',
        'ILS',
        `https://example.com/north/p/${p}`,
        '2026-12-18 03:00:00',
        p % 2 ? 'Northwind' : 'Calla',
        colour,
        gender,
        size,
        qty,
        qty > 0 ? 1 : 0,
        '',
        '',
      ]
        .map(csvCell)
        .join(','),
    )
  }
})
const row = (o) => awinHeader.map((h) => csvCell(o[h] ?? '')).join(',')
const common = { merchant_name: 'Sample Store North', merchant_id: '0000', last_updated: '2026-12-18 03:00:00', brand_name: 'Calla' }
// One row carrying every size (size_stock_amount), as Awin allows.
lines.push(row({ ...common, aw_deep_link: awLink(1, 'https://example.com/north/p/sw'), product_name: 'Crew sweatshirt', aw_product_id: 1, merchant_category: 'Men > Tops > Sweatshirts', search_price: '139.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/sw', colour: 'Grey Marl', suitable_for: 'Male', in_stock: 1, size_stock_amount: 'S:0|M:4|L:9|XL:2' }))
// Shoe sizes written "UK (EU)".
for (const [size, q] of [['8 (42)', 3], ['9 (43)', 5], ['10 (44)', 0]])
  lines.push(row({ ...common, aw_deep_link: awLink(2, 'https://example.com/north/p/lo'), product_name: 'Suede loafers', aw_product_id: `2-${size}`, merchant_category: 'Men > Shoes > Loafers', search_price: '289.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/lo', colour: 'Tan', suitable_for: 'Male', size, stock_quantity: q, in_stock: q ? 1 : 0 }))
// Pre-order: kept, but no size counts as available.
lines.push(row({ ...common, aw_deep_link: awLink(3, 'https://example.com/north/p/po'), product_name: 'Puffer jacket', aw_product_id: 3, merchant_category: 'Men > Coats & Jackets', search_price: '399.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/po', colour: 'Black', suitable_for: 'Male', size: 'L', stock_quantity: 10, in_stock: 1, pre_order: 1 }))
// Blank in_stock means no stock (Awin).
lines.push(row({ ...common, aw_deep_link: awLink(4, 'https://example.com/north/p/bl'), product_name: 'Linen shirt', aw_product_id: 4, merchant_category: 'Men > Tops > Shirts', search_price: '119.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/bl', colour: 'Sky Blue', suitable_for: 'Male', size: 'M', in_stock: '' }))
// A jumpsuit is kept as a one-piece item; "dress shirt" is a shirt, not a dress (decision D37).
lines.push(row({ ...common, aw_deep_link: awLink(8, 'https://example.com/north/p/js'), product_name: 'Wide-leg jumpsuit', aw_product_id: 8, merchant_category: 'Women > Jumpsuits', search_price: '249.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/js', colour: 'Black', suitable_for: 'Female', in_stock: 1, size_stock_amount: 'S:4|M:6|L:0|XL:2' }))
lines.push(row({ ...common, aw_deep_link: awLink(9, 'https://example.com/north/p/ds'), product_name: 'Dress shirt, slim fit', aw_product_id: 9, merchant_category: 'Men > Tops > Shirts', search_price: '139.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/ds', colour: 'Light Blue', suitable_for: 'Male', in_stock: 1, size_stock_amount: 'M:3|L:5|XL:2' }))
// more rows the importer must drop
lines.push(row({ ...common, aw_deep_link: awLink(10, 'https://example.com/north/p/ps'), product_name: 'Floral playsuit', aw_product_id: 10, merchant_category: 'Women > Playsuits', search_price: '129.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/ps', colour: 'Pink', suitable_for: 'Female', in_stock: 1, size_stock_amount: 'S:2|M:3' })) // playsuits stay out (a short jumpsuit; not asked for)
lines.push(row({ ...common, aw_deep_link: awLink(5, 'https://example.com/north/p/x1'), product_name: 'Basic tee', aw_product_id: 5, merchant_category: 'Men > Tops', search_price: '19.99', currency: 'USD', merchant_deep_link: 'https://example.com/north/p/x1', colour: 'Grey', suitable_for: 'Male', size: 'M', stock_quantity: 5, in_stock: 1 })) // USD
lines.push(row({ ...common, aw_deep_link: awLink(6, 'https://example.com/north/p/x2'), product_name: 'Polo shirt', aw_product_id: 6, merchant_category: 'Men > Tops', search_price: '', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/x2', colour: 'Navy', suitable_for: 'Male', size: 'M', stock_quantity: 5, in_stock: 1 })) // no price
lines.push(row({ ...common, aw_deep_link: awLink(7, 'https://example.com/north/p/x3'), product_name: 'Maternity jeans', aw_product_id: 7, merchant_category: 'Women > Jeans', search_price: '159.90', currency: 'ILS', merchant_deep_link: 'https://example.com/north/p/x3', colour: 'Blue', suitable_for: 'Maternity', size: '38', stock_quantity: 5, in_stock: 1 })) // not offered
// Kids (decision D38), appended after the generated rows so the rows above stay as they were.
// Feed age labels in several spellings; shoes as UK labels and bare EU kids sizes. Stock is explicit.
// [suitable_for, category path, name, colour, price ₪, [[size, stock], …]]
const awinKids = [
  ['Girls', 'Kids > Girls > Tops', 'Girls rib top', 'Pink', 49.9, [['Age 3-4', 4], ['Age 5-6', 7], ['Age 7-8', 0]]],
  ['Boys', 'Kids > Boys > Jeans', 'Boys slim jeans', 'Blue', 89.9, [['3-4 Years', 3], ['5-6 Years', 5], ['7-8 Years', 2]]],
  ['Kids', 'Kids > Trousers', 'Kids joggers', 'Grey', 59.9, [['3-4 yrs', 6], ['5-6 yrs', 4]]],
  ['Kids', 'Kids > Coats & Jackets', 'Kids puffer jacket', 'Navy', 149.9, [['3-4Y', 2], ['5-6Y', 5], ['7-8Y', 3]]],
  ['Kids', 'Kids > Coats & Jackets', 'Kids denim jacket', 'Light Blue', 119.9, [['Age 5-6', 3], ['Age 7-8', 1]]],
  ['Kids', 'Kids > Shoes', 'Kids canvas trainers', 'Navy', 89.9, [['UK 10', 4], ['UK 11', 0], ['UK 12', 3]]],
  ['Kids', 'Kids > Shoes', 'Kids sneakers', 'White', 129.9, [['28', 2], ['29', 5], ['30', 4]]],
  ['Kids', 'Kids > Accessories', 'Kids beanie', 'Red', 34.9, [['One Size', 9]]],
  ['Kids', 'Kids > Accessories', 'Kids backpack', 'Navy', 99.9, [['One Size', 3]]],
  // rows the importer must drop: baby items stay excluded
  ['Baby', 'Baby > Tops', 'Baby tee', 'White', 29.9, [['3-6M', 5]]], // baby department
  ['Kids', 'Kids > Tops', 'Kids long sleeve tee', 'Green', 39.9, [['18-24M', 5]]], // baby size (months)
  ['Kids', 'Kids > Shoes', 'Kids first shoes', 'Brown', 99.9, [['22', 5]]], // EU baby shoe size
]
awinKids.forEach(([suitable, cat, name, colour, price, sizes], p) => {
  for (const [size, q] of sizes)
    lines.push(row({ ...common, aw_deep_link: awLink(100 + p, `https://example.com/north/p/k${p}`), product_name: name, aw_product_id: `K${p}-${size}`, merchant_category: cat, search_price: price.toFixed(2), currency: 'ILS', merchant_deep_link: `https://example.com/north/p/k${p}`, colour, suitable_for: suitable, size, stock_quantity: q, in_stock: q ? 1 : 0 }))
})
writeFileSync(here('./awin-sample.csv'), lines.join('\n') + '\n')

// Impact sample: a smaller second store, EU shoe sizes, Colors as an array.
const impactProducts = [
  ['Female', 'Tops', 'Linen shirt', ['White'], 119.9, ['S', 'M', 'L']],
  ['Female', 'Bottoms', 'Linen trousers', ['Beige'], 149.9, ['36', '38', '40']],
  ['Female', 'Shoes', 'Strappy sandals', ['Brown'], 189.9, ['37', '38', '39', '40']],
  ['Female', 'Outerwear', 'Quilted jacket', ['Olive'], 259.9, ['S', 'M', 'L']],
  ['Female', 'Accessories', 'Straw tote', ['Beige'], 119.9, ['One Size']],
  ['Male', 'Tops', 'Polo shirt', ['Navy'], 109.9, ['M', 'L', 'XL']],
  ['Male', 'Bottoms', 'Cargo trousers', ['Olive'], 169.9, ['46', '48', '50']],
  ['Male', 'Shoes', 'Running sneakers', ['Grey'], 279.9, ['42', '43', '44', '45']],
  ['Unisex', 'Accessories', 'Baseball cap', ['Navy'], 59.9, ['One Size']],
  ['Male', 'Outerwear', 'Zip hoodie jacket', ['Grey'], 189.9, ['M', 'L', 'XL']],
  ['Unisex', 'Kids > Tops', 'Kids rain jacket', ['Red'], 99.9, ['M'], 'Kids'], // dropped: M is not an age label
  ['Female', 'Dresses', 'Wrap dress', ['Green'], 189.9, ['XS', 'S', 'M', 'L']], // kept: a one-piece item, appended last so earlier rows keep their random stock
]
const items = []
impactProducts.forEach(([gender, cat, name, colors, price, sizes, ageGroup = 'Adult'], p) => {
  sizes.forEach((size, k) => {
    const r = rnd()
    items.push({
      Id: `IS-${p}-${k}`,
      CatalogId: '0000',
      CatalogItemId: `IS-${p}-${size}`,
      Name: name,
      Manufacturer: 'Southpaw',
      Url: `https://example.com/c/1234567/654321/4321?prodsku=IS-${p}`, // partner tracking URL
      ImageUrl: `https://example.com/img/sample-south/${p}.jpg`,
      CurrentPrice: price,
      Currency: 'ILS',
      StockAvailability: r < 0.12 ? 'OutOfStock' : r < 0.18 ? 'PreOrder' : r < 0.22 ? 'BackOrder' : r < 0.3 ? 'LimitedAvailability' : 'InStock',
      Gender: gender,
      AgeGroup: ageGroup,
      Category: cat,
      Size: size,
      Colors: colors,
      ItemGroupId: `IS-${p}`,
      _DateLastUpdated: '2026-12-18T02:00:00Z', // copied from the catalog by the importer
    })
  })
})
// Make sure every documented StockAvailability value appears at least once.
;['OutOfStock', 'PreOrder', 'BackOrder', 'LimitedAvailability'].forEach((v, k) => (items[3 + k * 5].StockAvailability = v))
// Kids (D38), appended after the generated items. AgeGroup Kids → kids; Toddler only from 2Y up;
// Infant stays excluded. Stock is explicit.
// [Gender, AgeGroup, Category, name, Colors, price ₪, [[size, StockAvailability], …]]
const impactKids = [
  ['Unisex', 'Kids', 'Kids > Bottoms', 'Kids cargo shorts', ['Olive'], 69.9, [['9-10Y', 'InStock'], ['11-12Y', 'InStock']]],
  ['Unisex', 'Kids', 'Kids > Outerwear', 'Kids rain coat', ['Navy'], 129.9, [['3-4Y', 'InStock'], ['5-6Y', 'OutOfStock']]],
  ['Unisex', 'Kids', 'Kids > Shoes', 'Kids running shoes', ['Grey'], 149.9, [['30', 'InStock'], ['31', 'LimitedAvailability'], ['32', 'InStock']]],
  ['Unisex', 'Kids', 'Kids > Accessories', 'Kids cap', ['Blue'], 39.9, [['One Size', 'InStock']]],
  ['Unisex', 'Toddler', 'Toddler > Tops', 'Toddler tee', ['Green'], 34.9, [['18-24M', 'InStock'], ['2-3Y', 'InStock']]], // 18-24M dropped
  ['Unisex', 'Toddler', 'Toddler > Accessories', 'Toddler sun hat', ['Beige'], 39.9, [['One Size', 'InStock']]], // dropped: no age shown
  ['Unisex', 'Infant', 'Infant > Tops', 'Infant tee', ['White'], 29.9, [['6-12M', 'InStock']]], // dropped: infant
]
impactKids.forEach(([gender, ageGroup, cat, name, colors, price, sizes], p) => {
  for (const [size, stock] of sizes)
    items.push({
      Id: `IK-${p}-${size}`,
      CatalogId: '0000',
      CatalogItemId: `IK-${p}-${size}`,
      Name: name,
      Manufacturer: 'Southpaw',
      Url: `https://example.com/c/1234567/654321/4321?prodsku=IK-${p}`,
      ImageUrl: `https://example.com/img/sample-south/k${p}.jpg`,
      CurrentPrice: price,
      Currency: 'ILS',
      StockAvailability: stock,
      Gender: gender,
      AgeGroup: ageGroup,
      Category: cat,
      Size: size,
      Colors: colors,
      ItemGroupId: `IK-${p}`,
      _DateLastUpdated: '2026-12-18T02:00:00Z',
    })
})
writeFileSync(here('./impact-sample.json'), JSON.stringify({ Items: items }, null, 2) + '\n')
console.log(`awin-sample.csv: ${lines.length - 1} rows, impact-sample.json: ${items.length} items`)
