// Generates src/data/catalog.json – the mock catalog.
// Deterministic: running it twice gives the same file. Edit the tables below
// (or edit the JSON directly) and run `npm run catalog:validate` afterwards.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/data/catalog.json', import.meta.url))

const merchants = [
  { id: 'linea', name: 'Linea', shippingMinor: 2990, freeShippingOverMinor: 39900, url: 'https://example.com/linea' },
  { id: 'basso', name: 'Basso', shippingMinor: 1990, freeShippingOverMinor: 24900, url: 'https://example.com/basso' },
  { id: 'urbano', name: 'Urbano', shippingMinor: 3490, freeShippingOverMinor: 49900, url: 'https://example.com/urbano' },
]

const SIZES = {
  men: {
    top: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    outerwear: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    bottom: ['44', '46', '48', '50', '52', '54', '56'],
    shoes: ['39', '40', '41', '42', '43', '44', '45', '46'],
    accessory: ['ONE'],
  },
  women: {
    top: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    outerwear: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    bottom: ['34', '36', '38', '40', '42', '44', '46'],
    shoes: ['36', '37', '38', '39', '40', '41', '42'],
    accessory: ['ONE'],
    onepiece: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  },
  // Kids, about ages 2–14 (D40): age labels, EU kids shoes 24–38. Exact labels, never converted.
  kids: {
    top: ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y'],
    outerwear: ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y'],
    bottom: ['2-3Y', '3-4Y', '4-5Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y'],
    shoes: ['24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38'],
    accessory: ['ONE'],
  },
}

// [code, English name, Hebrew name, ILS price, colors, fit, styles, merchant]
const T = (code, en, he, ils, colors, fit, styles, m) => ({ code, en, he, ils, colors, fit, styles, m })
const items = {
  men: {
    top: [
      T('01', 'Oxford cotton shirt', 'חולצת אוקספורד כותנה', 139, ['white'], 'regular', ['business', 'casual'], 'linea'),
      T('02', 'Heavy cotton T-shirt', 'טי־שירט כותנה עבה', 59, ['black'], 'relaxed', ['casual', 'minimal'], 'basso'),
      T('03', 'Linen-blend shirt', 'חולצת פשתן', 159, ['beige'], 'relaxed', ['casual'], 'linea'),
      T('04', 'Fine-knit polo', 'פולו סריג דק', 119, ['navy'], 'slim', ['business', 'casual'], 'urbano'),
      T('05', 'Striped poplin shirt', 'חולצת פופלין מפוספסת', 129, ['blue', 'white'], 'regular', ['business'], 'basso'),
      T('06', 'Crew-neck sweatshirt', 'סווטשירט צווארון עגול', 149, ['grey'], 'relaxed', ['casual', 'sport'], 'urbano'),
      T('07', 'Overshirt in twill', 'אוברשירט טוויל', 179, ['olive'], 'regular', ['casual'], 'linea'),
      T('08', 'Merino crew sweater', 'סוודר מרינו', 199, ['burgundy'], 'regular', ['business', 'minimal'], 'urbano'),
      T('09', 'Basic white T-shirt', 'טי־שירט לבן בסיסי', 49, ['white'], 'regular', ['casual', 'minimal'], 'basso'),
    ],
    bottom: [
      T('01', 'Slim chinos', 'צ׳ינו בגזרה צרה', 159, ['beige'], 'slim', ['business', 'casual'], 'linea'),
      T('02', 'Straight jeans', 'ג׳ינס ישר', 179, ['blue'], 'regular', ['casual'], 'basso'),
      T('03', 'Black tailored trousers', 'מכנסי חליפה שחורים', 219, ['black'], 'slim', ['business', 'evening'], 'urbano'),
      T('04', 'Relaxed cargo trousers', 'מכנסי דגמ״ח רחבים', 169, ['olive'], 'relaxed', ['casual'], 'linea'),
      T('05', 'Grey wool-blend trousers', 'מכנסי צמר אפורים', 239, ['grey'], 'regular', ['business'], 'urbano'),
      T('06', 'Jogger trousers', 'מכנסי ג׳וגר', 119, ['black'], 'relaxed', ['sport', 'casual'], 'basso'),
      T('07', 'Navy chinos', 'צ׳ינו כחול כהה', 149, ['navy'], 'regular', ['business', 'casual'], 'basso'),
      T('08', 'Washed black jeans', 'ג׳ינס שחור משופשף', 189, ['black'], 'slim', ['casual', 'evening'], 'linea'),
      T('09', 'Brown corduroy trousers', 'מכנסי קורדרוי חומים', 199, ['brown'], 'regular', ['casual'], 'urbano'),
    ],
    outerwear: [
      T('01', 'Wool-blend overcoat', 'מעיל צמר ארוך', 549, ['grey'], 'regular', ['business', 'evening'], 'urbano'),
      T('02', 'Denim jacket', 'ז׳קט ג׳ינס', 249, ['blue'], 'regular', ['casual'], 'basso'),
      T('03', 'Faux-leather biker jacket', 'ז׳קט ביקר דמוי עור', 399, ['black'], 'slim', ['evening', 'casual'], 'linea'),
      T('04', 'Cotton bomber', 'ז׳קט בומבר', 279, ['olive'], 'relaxed', ['casual'], 'basso'),
      T('05', 'Unstructured blazer', 'בלייזר רך', 449, ['navy'], 'slim', ['business', 'evening'], 'urbano'),
      T('06', 'Beige trench coat', 'מעיל טרנץ׳ בז׳', 499, ['beige'], 'regular', ['business', 'minimal'], 'linea'),
      T('07', 'Quilted vest', 'וסט מרופד', 199, ['black'], 'regular', ['casual', 'sport'], 'basso'),
      T('08', 'Suede-effect jacket', 'ז׳קט דמוי זמש', 359, ['brown'], 'regular', ['casual'], 'urbano'),
      T('09', 'Zip-up hoodie', 'קפוצ׳ון רוכסן', 169, ['grey'], 'relaxed', ['sport', 'casual'], 'basso'),
    ],
    shoes: [
      T('01', 'Leather derby shoes', 'נעלי דרבי מעור', 399, ['black'], null, ['business', 'evening'], 'urbano'),
      T('02', 'White leather sneakers', 'סניקרס עור לבנות', 299, ['white'], null, ['casual', 'minimal'], 'linea'),
      T('03', 'Suede chelsea boots', 'מגפוני צ׳לסי זמש', 449, ['brown'], null, ['casual', 'evening'], 'urbano'),
      T('04', 'Canvas trainers', 'נעלי קנבס', 149, ['navy', 'white'], null, ['casual'], 'basso'),
      T('05', 'Running-style sneakers', 'סניקרס ריצה', 259, ['grey'], null, ['sport', 'casual'], 'basso'),
      T('06', 'Leather loafers', 'מוקסינים מעור', 349, ['brown'], null, ['business'], 'linea'),
      T('07', 'Black chunky sneakers', 'סניקרס שחורות עבות', 279, ['black'], null, ['casual', 'sport'], 'basso'),
      T('08', 'Beige suede sneakers', 'סניקרס זמש בז׳', 239, ['beige'], null, ['casual', 'minimal'], 'linea'),
      T('09', 'Sport sandals', 'סנדלי ספורט', 169, ['black'], null, ['sport', 'casual'], 'urbano'),
    ],
    accessory: [
      T('01', 'Leather belt', 'חגורת עור', 99, ['brown'], null, ['business', 'casual'], 'linea'),
      T('02', 'Black leather belt', 'חגורת עור שחורה', 99, ['black'], null, ['business', 'evening'], 'urbano'),
      T('03', 'Wool scarf', 'צעיף צמר', 129, ['grey'], null, ['casual', 'business'], 'urbano'),
      T('04', 'Baseball cap', 'כובע מצחייה', 59, ['navy'], null, ['casual', 'sport'], 'basso'),
      T('05', 'Canvas tote bag', 'תיק טוט קנבס', 79, ['beige'], null, ['casual', 'minimal'], 'basso'),
      T('06', 'Knit beanie', 'כובע גרב', 49, ['black'], null, ['casual'], 'basso'),
      T('07', 'Leather card holder', 'ארנק כרטיסים מעור', 89, ['brown'], null, ['business', 'minimal'], 'linea'),
      T('08', 'Burgundy wool scarf', 'צעיף צמר בורדו', 139, ['burgundy'], null, ['casual', 'evening'], 'urbano'),
      T('09', 'Crossbody bag', 'תיק צד', 149, ['olive'], null, ['casual'], 'linea'),
    ],
  },
  women: {
    top: [
      T('01', 'Satin-finish blouse', 'חולצת סאטן', 169, ['white'], 'regular', ['business', 'evening'], 'urbano'),
      T('02', 'Rib-knit top', 'טופ ריב', 69, ['black'], 'slim', ['casual', 'minimal'], 'basso'),
      T('03', 'Oversized poplin shirt', 'חולצת פופלין אוברסייז', 149, ['blue'], 'relaxed', ['casual', 'business'], 'linea'),
      T('04', 'Fine-knit cardigan', 'קרדיגן סריג דק', 159, ['beige'], 'regular', ['casual', 'minimal'], 'linea'),
      T('05', 'Linen-blend top', 'טופ פשתן', 119, ['pink'], 'relaxed', ['casual'], 'basso'),
      T('06', 'Cotton T-shirt', 'טי־שירט כותנה', 55, ['white'], 'regular', ['casual', 'minimal'], 'basso'),
      T('07', 'Soft turtleneck', 'גולף רך', 129, ['grey'], 'slim', ['business', 'minimal'], 'urbano'),
      T('08', 'Printed shirt', 'חולצה מודפסת', 139, ['green', 'white'], 'regular', ['casual'], 'linea'),
      T('09', 'Burgundy knit top', 'טופ סריג בורדו', 99, ['burgundy'], 'slim', ['evening', 'casual'], 'urbano'),
    ],
    bottom: [
      T('01', 'Wide-leg trousers', 'מכנסיים רחבים', 189, ['black'], 'relaxed', ['business', 'evening'], 'urbano'),
      T('02', 'High-waist jeans', 'ג׳ינס מותן גבוה', 179, ['blue'], 'regular', ['casual'], 'basso'),
      T('03', 'Pleated midi skirt', 'חצאית מידי פליסה', 169, ['beige'], 'regular', ['business', 'evening'], 'linea'),
      T('04', 'Straight-leg trousers', 'מכנסיים ישרים', 199, ['grey'], 'regular', ['business'], 'urbano'),
      T('05', 'Denim mini skirt', 'חצאית ג׳ינס קצרה', 119, ['blue'], 'slim', ['casual'], 'basso'),
      T('06', 'Linen trousers', 'מכנסי פשתן', 159, ['white'], 'relaxed', ['casual', 'minimal'], 'linea'),
      T('07', 'Cargo trousers', 'מכנסי דגמ״ח', 149, ['olive'], 'relaxed', ['casual'], 'basso'),
      T('08', 'Leggings', 'טייץ', 79, ['black'], 'slim', ['sport', 'casual'], 'basso'),
      T('09', 'Satin slip skirt', 'חצאית סאטן', 179, ['burgundy'], 'regular', ['evening'], 'urbano'),
    ],
    outerwear: [
      T('01', 'Tailored blazer', 'בלייזר מחויט', 399, ['black'], 'regular', ['business', 'evening'], 'urbano'),
      T('02', 'Oversized trench', 'טרנץ׳ אוברסייז', 499, ['beige'], 'relaxed', ['business', 'minimal'], 'linea'),
      T('03', 'Cropped denim jacket', 'ז׳קט ג׳ינס קצר', 229, ['blue'], 'regular', ['casual'], 'basso'),
      T('04', 'Faux-leather jacket', 'ז׳קט דמוי עור', 349, ['black'], 'slim', ['evening', 'casual'], 'linea'),
      T('05', 'Wool-blend coat', 'מעיל צמר', 549, ['grey'], 'regular', ['business'], 'urbano'),
      T('06', 'Quilted jacket', 'ז׳קט מרופד', 279, ['olive'], 'regular', ['casual'], 'basso'),
      T('07', 'Chunky cardigan coat', 'קרדיגן ארוך עבה', 259, ['brown'], 'relaxed', ['casual', 'minimal'], 'linea'),
      T('08', 'Pink boxy blazer', 'בלייזר ורוד', 329, ['pink'], 'relaxed', ['evening', 'business'], 'urbano'),
      T('09', 'Zip track jacket', 'ז׳קט טרנינג', 179, ['navy'], 'regular', ['sport'], 'basso'),
    ],
    shoes: [
      T('01', 'Leather ankle boots', 'מגפונים מעור', 449, ['black'], null, ['casual', 'evening'], 'urbano'),
      T('02', 'White sneakers', 'סניקרס לבנות', 249, ['white'], null, ['casual', 'minimal'], 'basso'),
      T('03', 'Slingback heels', 'נעלי עקב פתוחות', 299, ['beige'], null, ['business', 'evening'], 'linea'),
      T('04', 'Ballet flats', 'נעלי בובה', 179, ['black'], null, ['business', 'casual'], 'linea'),
      T('05', 'Strappy sandals', 'סנדלי רצועות', 199, ['brown'], null, ['casual', 'evening'], 'basso'),
      T('06', 'Loafers', 'מוקסינים', 279, ['burgundy'], null, ['business'], 'urbano'),
      T('07', 'Running sneakers', 'סניקרס ריצה', 289, ['pink', 'white'], null, ['sport'], 'basso'),
      T('08', 'Block-heel mules', 'כפכפי עקב רחב', 229, ['white'], null, ['evening', 'minimal'], 'linea'),
      T('09', 'Suede knee boots', 'מגפיים זמש', 549, ['brown'], null, ['evening', 'casual'], 'urbano'),
    ],
    accessory: [
      T('01', 'Leather shoulder bag', 'תיק כתף מעור', 249, ['black'], null, ['business', 'evening'], 'urbano'),
      T('02', 'Straw tote', 'תיק קש', 129, ['beige'], null, ['casual'], 'basso'),
      T('03', 'Silk-feel scarf', 'צעיף משי', 99, ['pink'], null, ['evening', 'casual'], 'linea'),
      T('04', 'Thin leather belt', 'חגורת עור דקה', 89, ['brown'], null, ['business', 'casual'], 'linea'),
      T('05', 'Mini crossbody bag', 'תיק צד קטן', 159, ['burgundy'], null, ['evening'], 'urbano'),
      T('06', 'Knit beanie', 'כובע גרב', 49, ['grey'], null, ['casual'], 'basso'),
      T('07', 'Gold-tone hoops', 'עגילי חישוק', 59, ['beige'], null, ['evening', 'minimal'], 'basso'),
      T('08', 'Canvas tote', 'תיק טוט קנבס', 69, ['white'], null, ['casual', 'minimal'], 'basso'),
      T('09', 'Wool scarf', 'צעיף צמר', 119, ['navy'], null, ['casual', 'business'], 'urbano'),
    ],
    // Dresses and jumpsuits replace top + bottom (decision D34). Only the women's department has them,
    // which also shows that a department without any still works.
    onepiece: [
      T('01', 'Satin slip dress', 'שמלת סאטן', 219, ['burgundy'], 'regular', ['evening'], 'urbano'),
      T('02', 'Linen shirt dress', 'שמלת חולצה מפשתן', 189, ['beige'], 'relaxed', ['casual', 'business'], 'linea'),
      T('03', 'Knit midi dress', 'שמלת סריג מידי', 169, ['grey'], 'slim', ['casual', 'minimal'], 'basso'),
      T('04', 'Floral wrap dress', 'שמלת מעטפת פרחונית', 199, ['green', 'white'], 'regular', ['casual', 'evening'], 'linea'),
      T('05', 'Tailored jumpsuit', 'אוברול מחויט', 289, ['black'], 'regular', ['business', 'evening'], 'urbano'),
      T('06', 'Denim jumpsuit', 'אוברול ג׳ינס', 229, ['blue'], 'relaxed', ['casual'], 'basso'),
    ],
  },
  kids: {
    top: [
      T('01', 'Striped long-sleeve tee', 'חולצת פסים שרוול ארוך', 49, ['navy', 'white'], 'regular', ['casual'], 'basso'),
      T('02', 'Graphic cotton T-shirt', 'טי־שירט כותנה מודפס', 39, ['red'], 'regular', ['casual', 'sport'], 'basso'),
      T('03', 'Cotton poplin shirt', 'חולצת פופלין כותנה', 79, ['white'], 'regular', ['evening', 'casual'], 'linea'),
      T('04', 'Hooded sweatshirt', 'סווטשירט עם קפוצ׳ון', 89, ['grey'], 'relaxed', ['casual', 'sport'], 'urbano'),
      T('05', 'Rib-knit cardigan', 'קרדיגן סריג ריב', 99, ['pink'], 'regular', ['casual', 'minimal'], 'linea'),
      T('06', 'Fleece pullover', 'סווטשירט פליז', 79, ['green'], 'relaxed', ['casual', 'sport'], 'urbano'),
    ],
    bottom: [
      T('01', 'Pull-on jeans', 'ג׳ינס עם גומי', 89, ['blue'], 'regular', ['casual'], 'basso'),
      T('02', 'Cotton joggers', 'מכנסי ג׳וגר כותנה', 59, ['grey'], 'relaxed', ['sport', 'casual'], 'basso'),
      T('03', 'Twill chinos', 'מכנסי צ׳ינו טוויל', 99, ['beige'], 'regular', ['evening', 'casual'], 'linea'),
      T('04', 'Pleated skirt', 'חצאית קפלים', 79, ['navy'], 'regular', ['evening', 'casual'], 'linea'),
      T('05', 'Cargo trousers', 'מכנסי דגמ״ח', 89, ['olive'], 'relaxed', ['casual'], 'urbano'),
      T('06', 'Cotton leggings', 'טייץ כותנה', 39, ['black'], 'slim', ['sport', 'casual'], 'urbano'),
    ],
    outerwear: [
      T('01', 'Hooded rain jacket', 'מעיל גשם עם כובע', 149, ['red'], 'regular', ['casual', 'sport'], 'urbano'),
      T('02', 'Light puffer jacket', 'מעיל מרופד קל', 179, ['navy'], 'regular', ['casual'], 'basso'),
      T('03', 'Denim jacket', 'ז׳קט ג׳ינס', 129, ['blue'], 'regular', ['casual'], 'basso'),
      T('04', 'Zip fleece jacket', 'ז׳קט פליז עם רוכסן', 99, ['grey'], 'relaxed', ['sport', 'casual'], 'urbano'),
      T('05', 'Corduroy jacket', 'ז׳קט קורדרוי', 139, ['brown'], 'regular', ['casual', 'evening'], 'linea'),
      T('06', 'Cotton bomber jacket', 'ז׳קט בומבר כותנה', 119, ['olive'], 'regular', ['casual'], 'linea'),
    ],
    shoes: [
      T('01', 'Velcro sneakers', 'סניקרס עם סקוטש', 149, ['white'], null, ['casual', 'sport'], 'basso'),
      T('02', 'Canvas trainers', 'נעלי קנבס', 89, ['navy'], null, ['casual'], 'basso'),
      T('03', 'Running shoes', 'נעלי ריצה', 169, ['grey'], null, ['sport'], 'urbano'),
      T('04', 'Leather lace-up shoes', 'נעלי שרוכים מעור', 179, ['black'], null, ['evening', 'casual'], 'linea'),
      T('05', 'Rain boots', 'מגפי גשם', 99, ['green'], null, ['casual'], 'urbano'),
      T('06', 'Sport sandals', 'סנדלי ספורט', 99, ['blue'], null, ['sport', 'casual'], 'linea'),
    ],
    accessory: [
      T('01', 'Knit beanie', 'כובע גרב', 39, ['red'], null, ['casual'], 'basso'),
      T('02', 'Small backpack', 'תיק גב קטן', 99, ['navy'], null, ['casual', 'sport'], 'urbano'),
      T('03', 'Baseball cap', 'כובע מצחייה', 39, ['blue'], null, ['sport', 'casual'], 'basso'),
      T('04', 'Fleece scarf', 'צעיף פליז', 45, ['grey'], null, ['casual'], 'linea'),
      T('05', 'Canvas belt', 'חגורת בד', 35, ['brown'], null, ['casual', 'minimal'], 'linea'),
      T('06', 'Sun hat', 'כובע שמש', 49, ['beige'], null, ['casual'], 'urbano'),
    ],
  },
}

// Small deterministic PRNG so stock looks varied but never changes between runs.
function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

// Stock levels that the tests and the spec's acceptance example rely on.
// Spec §03: profile XL / pants 46 / jacket XXL / shoes 44, shoe 44 missing → swap.
const pinned = {
  'm-shoes-01': { 44: 0 }, // black derby: best black shoe, but not in 44
  'm-shoes-02': { 44: 0 }, // white sneakers: not in 44 either
  'w-shoes-04': { 38: 0 },
  // Kids (D40). The seed above overflows for ids longer than ~10 characters, so every kids bottom
  // and outer layer gets the same stock (sold out in 4-5Y/5-6Y and in 3-4Y/7-8Y). These pins give
  // each age a real choice and keep a few sold-out sizes for the swap demo. The PRNG is left as it
  // is, because changing it would change the stock of every existing item.
  'k-shoes-01': { 30: 0 }, // white velcro sneakers: the only white kids shoe, not in 30
  'k-shoes-02': { 24: 6 },
  'k-shoes-03': { 24: 9 },
  'k-shoes-05': { 24: 4 },
  'k-bottom-01': { '4-5Y': 6, '5-6Y': 0 }, // jeans: sold out in 5-6Y
  'k-bottom-02': { '4-5Y': 14, '5-6Y': 9 },
  'k-bottom-03': { '4-5Y': 0, '5-6Y': 12 },
  'k-bottom-04': { '4-5Y': 8, '5-6Y': 5 },
  'k-bottom-05': { '4-5Y': 11, '5-6Y': 17 },
  'k-bottom-06': { '4-5Y': 20, '5-6Y': 3 },
  'k-outerwear-01': { '3-4Y': 7, '7-8Y': 0 }, // rain jacket: sold out in 7-8Y
  'k-outerwear-02': { '3-4Y': 12, '7-8Y': 9 },
  'k-outerwear-03': { '3-4Y': 0, '7-8Y': 15 },
  'k-outerwear-04': { '3-4Y': 18, '7-8Y': 6 },
  'k-outerwear-05': { '3-4Y': 4, '7-8Y': 11 },
  'k-outerwear-06': { '3-4Y': 9, '7-8Y': 3 },
  // Dresses: ids this long overflow the seed above, so all six would share one stock pattern.
  // Pin a few sold-out sizes so a dress swap shows up (and can be tested) on this catalog.
  'w-onepiece-01': { XL: 0 },
  'w-onepiece-02': { M: 0 },
  'w-onepiece-04': { S: 0, L: 0 },
}

const out = []
for (const dept of ['men', 'women', 'kids']) {
  for (const category of ['top', 'bottom', 'outerwear', 'shoes', 'accessory', 'onepiece']) {
    for (const t of items[dept][category] || []) {
      const id = `${dept[0]}-${category}-${t.code}`
      const r = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7))
      const sizes = {}
      for (const s of SIZES[dept][category]) {
        const roll = r()
        sizes[s] = category === 'accessory' ? 5 + Math.floor(roll * 30) : roll < 0.14 ? 0 : roll < 0.3 ? 1 + Math.floor(roll * 6) : 3 + Math.floor(roll * 25)
      }
      Object.assign(sizes, pinned[id] || {})
      out.push({
        id,
        name: t.en,
        nameHe: t.he,
        category,
        department: dept,
        merchantId: t.m,
        priceMinor: Math.round(t.ils * 100) - 10, // ₪139 → 138.90
        // Synthetic sale prices for the demo, on a subset of each category.
        ...(Number(t.code) % 2 === 1 ? { originalPriceMinor: Math.round(t.ils * 125) - 10 } : {}),
        currency: 'ILS',
        colors: t.colors,
        fit: t.fit,
        styles: t.styles,
        sizes,
        image: `images/placeholders/${category}.svg`,
        sourceUrl: `${merchants.find((m) => m.id === t.m).url}/p/${id}`,
      })
    }
  }
}

const catalog = {
  version: '2026-12-18',
  note: 'Mock data for the ONME MVP. Stores, products, prices and stock are invented. Not real offers.',
  currency: 'ILS',
  merchants: merchants.map((m) => ({ ...m, mock: true })),
  items: out,
}
writeFileSync(OUT, JSON.stringify(catalog, null, 2) + '\n')
console.log(`Wrote ${out.length} items, ${merchants.length} stores → ${OUT}`)
