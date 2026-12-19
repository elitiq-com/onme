// Maps free-text feed values onto ONME's fixed vocabularies.
// Every function returns null when it is not sure: the importer then drops the
// row and records why, instead of guessing (spec §03: no size conversion without a chart).
import { ONE_PIECE } from '../outfit-engine/constants.js'

// ───────────── colors ─────────────
// Longest phrases first so "navy blue" wins over "blue", "off white" over "white".
const COLOR_WORDS = [
  ['off white', 'white'], ['off-white', 'white'], ['light blue', 'blue'], ['sky blue', 'blue'], ['navy blue', 'navy'],
  ['dark blue', 'navy'], ['dark green', 'green'], ['light grey', 'grey'], ['dark grey', 'grey'], ['light gray', 'grey'],
  ['dark gray', 'grey'], ['dusty pink', 'pink'],
  ['black', 'black'], ['jet', 'black'], ['white', 'white'], ['ivory', 'white'], ['cream', 'white'], ['ecru', 'white'],
  ['grey', 'grey'], ['gray', 'grey'], ['charcoal', 'grey'], ['silver', 'grey'], ['marl', 'grey'],
  ['beige', 'beige'], ['sand', 'beige'], ['camel', 'beige'], ['stone', 'beige'], ['taupe', 'beige'], ['nude', 'beige'], ['oatmeal', 'beige'], ['gold', 'beige'],
  ['navy', 'navy'], ['indigo', 'navy'],
  ['blue', 'blue'], ['denim', 'blue'], ['cobalt', 'blue'], ['turquoise', 'blue'],
  ['brown', 'brown'], ['chocolate', 'brown'], ['tan', 'brown'], ['cognac', 'brown'], ['mocha', 'brown'], ['rust', 'brown'],
  ['olive', 'olive'], ['khaki', 'olive'], ['army', 'olive'],
  ['green', 'green'], ['mint', 'green'], ['sage', 'green'], ['emerald', 'green'],
  ['burgundy', 'burgundy'], ['wine', 'burgundy'], ['maroon', 'burgundy'], ['bordeaux', 'burgundy'], ['plum', 'burgundy'],
  ['pink', 'pink'], ['rose', 'pink'], ['blush', 'pink'], ['fuchsia', 'pink'], ['lilac', 'pink'],
  ['red', 'red'], ['scarlet', 'red'], ['coral', 'red'],
  // Hebrew
  ['כחול כהה', 'navy'], ['שחור', 'black'], ['לבן', 'white'], ['אפור', 'grey'], ['בז׳', 'beige'], ['בז\'', 'beige'], ['כחול', 'blue'],
  ['תכלת', 'blue'], ['חום', 'brown'], ['זית', 'olive'], ['ירוק', 'green'], ['בורדו', 'burgundy'], ['ורוד', 'pink'], ['אדום', 'red'],
].sort((a, b) => b[0].length - a[0].length)

/** "Black/White" → ['black','white'] (first = main color). Unknown → null. */
export function normalizeColors(text) {
  if (!text) return null
  let s = ` ${String(text).toLowerCase().replace(/[_/,&+|-]+/g, ' ')} `
  const found = []
  for (const [word, color] of COLOR_WORDS) {
    const at = s.indexOf(` ${word} `)
    if (at === -1) continue
    found.push([at, color])
    s = s.slice(0, at) + ' '.repeat(word.length + 1) + s.slice(at + word.length + 1)
  }
  const colors = [...new Set(found.sort((a, b) => a[0] - b[0]).map((f) => f[1]))]
  return colors.length ? colors : null
}

// ───────────── categories ─────────────
const W = (list) => new RegExp(`(^|[^a-z])(${list.join('|')})([^a-z]|$)`, 'i')
const EXCLUDE = W(['playsuits?', '(night|sleep)[ -]?dress(es)?', 'bikinis?', 'swim\\w*', 'underwear', 'bras?', 'briefs?', 'boxers?', 'socks?', 'pyjamas?', 'pajamas?', 'lingerie', 'nightwear', 'tights', 'bodysuits?', 'gift ?cards?', 'beauty', 'fragrance', 'perfume', 'makeup'])
// A dress or jumpsuit is one item that replaces top + bottom (decision D37). The singular "dress"
// in front of another word of the same phrase only describes that word (dress shirt, dress shoes,
// dress chinos, dress-up): it is no dress. A dress ends its phrase, or is followed by punctuation, a
// spaced dash, a number or a joining word ("dress in satin", "dress with belt"). "Dresses" and
// "jumpsuit(s)" are always the garment. A path separator (">") counts as the same phrase, so the
// men's "Dress > Shirts" stays a shirt.
const JOINERS = 'with|in|for|and|by|from|to|of|on|at'
const ONE_PIECE_WORDS = new RegExp(
  `(^|[^a-z])(dresses|jumpsuits?|dress(?!(\\s*>\\s*|\\s+|-)(?!(${JOINERS})(?![a-z]))[a-z]))(?![a-z])`,
  'i',
)
const RULES = [
  ['bottom', W(['jeans', 'trousers?', 'pants', 'chinos?', 'shorts', 'skirts?', 'leggings', 'joggers?', 'cargos?', 'culottes'])],
  ['outerwear', W(['jackets?', 'coats?', 'blazers?', 'parkas?', 'puffers?', 'trench', 'gilets?', 'overcoats?', 'bombers?', 'anoraks?', 'windbreakers?'])],
  ['shoes', W(['shoes?', 'sneakers?', 'trainers?', 'boots?', 'sandals?', 'loafers?', 'heels', 'pumps', 'mules?', 'flats', 'espadrilles?', 'slides', 'brogues?', 'derbys?', 'oxfords'])],
  ['accessory', W(['bags?', 'belts?', 'scarf', 'scarves', 'hats?', 'caps?', 'beanies?', 'wallets?', 'sunglasses', 'earrings?', 'necklaces?', 'bracelets?', 'jewell?ery', 'watch(es)?', 'ties?', 'gloves', 'backpacks?', 'totes?', 'clutch(es)?', 'card ?holders?'])],
  ['top', W(['t-?shirts?', 'tees?', 'shirts?', 'blouses?', 'tops?', 'polos?', 'sweaters?', 'jumpers?', 'sweatshirts?', 'hoodies?', 'cardigans?', 'knit(wear)?', 'tanks?', 'camis(oles?)?', 'vests?', 'overshirts?'])],
]

function classify(text) {
  if (!text) return null
  if (EXCLUDE.test(text)) return 'excluded'
  // Before the other garment words: in "shirt dress" or "jumper dress" the dress is the garment.
  if (ONE_PIECE_WORDS.test(text)) return ONE_PIECE
  for (const [cat, re] of RULES) if (re.test(text)) return cat
  return null
}

/** Category from the feed's category path first, then from the product name. */
export function normalizeCategory(categoryText, name) {
  const fromCat = classify(categoryText)
  if (fromCat === 'excluded') return null
  const fromName = classify(name)
  if (fromName === 'excluded') return null
  // A dress word that the other text contradicts (a "Tops" row named "Sweater dress", a
  // "Dresses & Skirts" path with a skirt in it) is unclear: drop the row, never guess (D37).
  if (fromCat && fromName && fromCat !== fromName && (fromCat === ONE_PIECE || fromName === ONE_PIECE)) return null
  return fromCat || fromName
}

// ───────────── departments ─────────────
const WORDS = (list) => new RegExp(`(^|[^a-z])(${list.join('|')})([^a-z]|$)`)
// Whole words only, so "Boyfriend jeans" or "Girlfriend tee" stay adult items.
const BABY = WORDS(['baby', 'babies', 'babys', 'infants?', 'newborns?', 'maternity', '(baby|infant|newborn|maternity)(wear|clothes|clothing)'])
const KIDS = WORDS(['kids?', 'kidswear', 'child', 'children', 'childrens', 'childrenswear', 'boys?', 'girls?', 'juniors?', 'teens?', 'teenagers?', 'toddlers?'])
const TODDLER = WORDS(['toddlers?'])

/**
 * Men, women, both for unisex, or kids (about ages 2–14, one department: decision D40).
 * Baby (newborn, infant) and maternity → null: they stay excluded.
 */
export function normalizeDepartments(genderText, ...context) {
  const g = ` ${String(genderText || '').toLowerCase()} `
  const ctx = ` ${context.join(' ').toLowerCase()} `
  if (BABY.test(g) || BABY.test(ctx)) return null
  if (KIDS.test(g) || KIDS.test(ctx)) return ['kids']
  if (/unisex/.test(g)) return ['men', 'women']
  if (/(^|[^a-z])(female|women|womens|woman|ladies|f)([^a-z]|$)/.test(g)) return ['women']
  if (/(^|[^a-z])(male|men|mens|man|m)([^a-z]|$)/.test(g)) return ['men']
  if (/(^|[^a-z])(women|womens|woman|ladies)([^a-z]|$)/.test(ctx)) return ['women']
  if (/(^|[^a-z])(men|mens|man)([^a-z]|$)/.test(ctx)) return ['men']
  if (/unisex/.test(ctx)) return ['men', 'women']
  return null
}

/** Toddler rows (e.g. Impact AgeGroup "Toddler") count as kids only in sizes from 2 years up (D40). */
export function isToddler(genderText, ...context) {
  return TODDLER.test(` ${[genderText, ...context].join(' ').toLowerCase()} `)
}

// ───────────── sizes ─────────────
const LETTER = {
  xxs: 'XXS', '2xs': 'XXS', 'xx-small': 'XXS', xs: 'XS', 'x-small': 'XS', 'extra small': 'XS', s: 'S', small: 'S',
  m: 'M', medium: 'M', l: 'L', large: 'L', xl: 'XL', 'x-large': 'XL', 'extra large': 'XL', xxl: 'XXL', '2xl': 'XXL',
  'xx-large': 'XXL', xxxl: '3XL', '3xl': '3XL', '4xl': '4XL',
}
const ONE = new Set(['', 'one size', 'onesize', 'one-size', 'os', 'o/s', 'no size', 'n/a', 'one', 'osfa'])

/** Kids shoes use EU 24–38 (D40); adult shoes EU 33–50. */
const EU_SHOES = { kids: [24, 38], adult: [33, 50] }

/**
 * Age label → canonical "3-4Y" / "7Y", or null. Needs an age word ("Age 3-4") or a year unit
 * ("3-4 Years", "3-4 yrs", "3-4Y"), so adult labels such as "8-10" are never read as ages.
 * The label is only rewritten, never converted to another system (D28).
 */
export function normalizeAge(text) {
  const s = String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  const m = s.match(/^(ages? |aged )?(\d{1,2})(?: ?(?:-|–|\/|to) ?(\d{1,2}))? ?(y|yr|yrs|year|years)?\.?$/)
  if (!m || (!m[1] && !m[4])) return null
  const from = Number(m[2])
  const to = m[3] == null ? null : Number(m[3])
  if (from > 14 || (to != null && (to <= from || to > 14))) return null
  return to == null ? `${from}Y` : `${from}-${to}Y`
}

/**
 * True when a kids row is really a baby item and must be dropped (D40): sizes in months,
 * newborn sizes, ages under 2 and EU shoes below 24. A toddler row is kept only when its size
 * shows 2 years or older (an age label from 2Y, or EU kids shoes 24–38).
 */
export function isBabySize(text, category, { toddler = false } = {}) {
  const s = String(text ?? '').trim().toLowerCase()
  if (/\d ?(m|mths?|months?)$/.test(s) || /(^|[^a-z])(newborn|tiny ?baby|nb|prem(ature)?)([^a-z]|$)/.test(s)) return true
  // Shoes are not read as ages: US youth shoe sizes are written "1Y"–"7Y".
  const age = category === 'shoes' ? null : normalizeAge(s)
  if (age) return Number.parseInt(age, 10) < 2
  if (category === 'shoes') {
    // "22", "EU 22" or the EU part of "6 (22)". Bare 10–15 are UK/US labels, not judged here.
    const eu = s.match(/^(?:eu ?)?(\d{2})(?:[.,]5)?$/) || s.match(/\((?:eu ?)?(\d{2})(?:[.,]5)?\)$/)
    const v = eu ? Number(eu[1]) : NaN
    if (v >= 16 && v < EU_SHOES.kids[0]) return true
    if (v >= EU_SHOES.kids[0] && v <= EU_SHOES.kids[1]) return false
  }
  return toddler // a toddler row whose size does not show its age (letters, UK/US, one size)
}

/**
 * Returns a canonical size label, or null when the label is not understood.
 * Sizes keep their own system (EU / UK / US / letters / age) – nothing is converted.
 * @param {object} [opts] { shoeSystem: 'EU'|'UK'|'US' } for bare shoe numbers below 16;
 *                        { kids: true } for kids rows: age labels, EU kids shoes 24–38 (D40)
 */
export function normalizeSize(text, category, opts = {}) {
  const raw = String(text ?? '').trim()
  const s = raw.toLowerCase().replace(/\s+/g, ' ')
  if (category === 'accessory') return ONE.has(s) ? 'ONE' : null
  if (ONE.has(s)) return null // a one-size top or shoe cannot be matched to a profile
  if (opts.kids && category !== 'shoes') {
    const age = normalizeAge(s)
    return age && Number.parseInt(age, 10) >= 2 ? age : null
  }
  if (category === 'top' || category === 'outerwear' || category === ONE_PIECE) {
    const l = LETTER[s.replace(/^(size|uk|eu|us) /, '')]
    if (l) return l
    return systemNumber(s, ['uk', 'us', 'eu']) // e.g. "UK 10", "EU 48"
  }
  if (category === 'bottom') {
    const l = LETTER[s]
    if (l) return l
    const wl = s.match(/^w ?(\d{2}) ?[/x ]? ?l ?(\d{2})$/) // W32 L32
    if (wl) return `W${wl[1]} L${wl[2]}`
    const w = s.match(/^w ?(\d{2})$/)
    if (w) return `W${w[1]}`
    const sys = systemNumber(s, ['uk', 'us'])
    if (sys) return sys
    const eu = s.replace(/^eu /, '').match(/^(\d{2})$/)
    if (eu && +eu[1] >= 30 && +eu[1] <= 64) return eu[1]
    return null
  }
  if (category === 'shoes') {
    const [lo, hi] = opts.kids ? EU_SHOES.kids : EU_SHOES.adult
    const t = s.replace(/½/g, '.5').replace(/ 1\/2/g, '.5').replace(',', '.')
    const both = t.match(/^(?:uk |us )?\d{1,2}(?:\.5)? ?\((?:eu )?(\d{2}(?:\.5)?)\)$/) // Awin: "11 (45)" – the store's own EU label
    if (both && +both[1] >= lo && +both[1] <= hi) return both[1]
    const sys = t.match(/^(uk|us|eu) ?(\d{1,2}(\.5)?)$/)
    if (sys && sys[1] === 'eu' && opts.kids && (+sys[2] < lo || +sys[2] > hi)) return null
    if (sys) return sys[1] === 'eu' ? sys[2] : `${sys[1].toUpperCase()} ${sys[2]}`
    const n = t.match(/^(\d{1,2}(\.5)?)$/)
    if (!n) return null
    const v = Number(n[1])
    if (v >= lo && v <= hi) return n[1] // EU
    if (v < 16 && (opts.shoeSystem === 'UK' || opts.shoeSystem === 'US')) return `${opts.shoeSystem} ${n[1]}`
    return null
  }
  return null
}

function systemNumber(s, systems) {
  const m = s.match(/^(uk|us|eu) ?(\d{1,2})$/)
  if (!m || !systems.includes(m[1])) return null
  return m[1] === 'eu' ? m[2] : `${m[1].toUpperCase()} ${m[2]}`
}

// ───────────── money ─────────────
/** "29.99", "29,99", "ILS 129.90", "₪129" → agorot integer, or null. Never 0 for missing. */
export function toMinor(value) {
  if (value == null) return null
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null
  if (/[-−]/.test(String(value))) return null
  const m = String(value).replace(/[^\d.,]/g, '').match(/^(\d+)(?:[.,](\d{1,2}))?$/)
  if (!m) return null
  const minor = Number(m[1]) * 100 + Number((m[2] || '0').padEnd(2, '0'))
  return minor > 0 ? minor : null
}

/** Stable short id (FNV-1a, base36) so item ids survive re-imports. */
export function stableId(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}
