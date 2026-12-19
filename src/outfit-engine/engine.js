// ONME outfit engine – pure functions only (no DOM, storage, clock or network).
//
// buildOutfit()     picks a complete outfit within budget, swapping items that are
//                   out of stock in the user's exact size (spec §03, §04).
// revalidateOutfit() re-checks a shown outfit after stock/price changes and swaps
//                   only the items that broke (spec §12 "changing stock").
// nextLook()        picks the next ranked outfit that differs by ≥2 items (spec §04 step 5).
//
// A look follows one of two recipes (decision D34): top + bottom, or one dress/jumpsuit
// instead of both (one piece fewer). Both are searched and ranked together by the same score.
import {
  BEAM_WIDTH,
  ERRORS,
  MAX_CANDIDATES_PER_CATEGORY,
  MODES,
  NEUTRALS,
  ONE_PIECE,
  ONE_SIZE,
  SWAP_REASONS,
  WEIGHTS,
} from './constants.js'
import { savedLabels } from './sizes.js'

// ───────────────────────── helpers ─────────────────────────

/** The saved labels for a category (one label, several labels, or null when unknown). */
export function sizeFor(category, profile) {
  if (category === 'accessory') return ONE_SIZE
  const labels = savedLabels(profile?.sizes?.[category])
  return labels.length > 1 ? labels : labels[0] || null
}

/** Stock for one item in one size, with an optional override map { itemId: { size: n } }. */
export function stockOf(item, size, stockOverride) {
  if (Array.isArray(size)) return size.reduce((n, label) => n + stockOf(item, label, stockOverride), 0)
  const o = stockOverride?.[item.id]
  if (size == null) {
    // Size unknown: available if any size has stock.
    return Object.keys(item.sizes).reduce((n, s) => n + Math.max(0, o?.[s] ?? item.sizes[s] ?? 0), 0)
  }
  if (!(size in item.sizes)) return 0
  return Math.max(0, o?.[size] ?? item.sizes[size] ?? 0)
}

/** Item is made in the exact size (stock may be 0). Never a neighbouring size (spec §03). */
function madeInSize(item, size) {
  return Array.isArray(size) ? size.some((label) => madeInSize(item, label)) : size == null || size in item.sizes
}

// Select an actual label for display; when explaining a swap, prefer a
// label carried by the original item even if it has sold out.
function matchingSize(item, size, stockOverride) {
  if (!Array.isArray(size)) return size
  return size.find((label) => stockOf(item, label, stockOverride) > 0)
    || size.find((label) => madeInSize(item, label))
    || size.join(' / ')
}

function hasColor(item, colors) {
  return item.colors.some((c) => colors.includes(c))
}

/** Price breakdown per store, shipping included. All amounts in agorot. */
export function costOf(items, merchants) {
  const byMerchant = new Map()
  for (const it of items) byMerchant.set(it.merchantId, (byMerchant.get(it.merchantId) || 0) + it.priceMinor)
  let itemsMinor = 0
  let shippingMinor = 0
  const stores = []
  for (const [id, sub] of byMerchant) {
    const m = merchants[id]
    if (!m) throw new Error(`Unknown merchant ${id}`)
    const ship = m.freeShippingOverMinor != null && sub >= m.freeShippingOverMinor ? 0 : m.shippingMinor
    itemsMinor += sub
    shippingMinor += ship
    stores.push({ merchantId: id, itemsMinor: sub, shippingMinor: ship })
  }
  return { itemsMinor, shippingMinor, totalMinor: itemsMinor + shippingMinor, stores }
}

/** Confirmed saving in agorot; missing or non-discounted prices yield zero. */
export function savingOf(item) {
  return Number.isInteger(item.originalPriceMinor) && Number.isInteger(item.priceMinor) &&
    item.priceMinor > 0 && item.originalPriceMinor > item.priceMinor
    ? item.originalPriceMinor - item.priceMinor : 0
}

function normPrefs(prefs = {}) {
  return {
    budgetMinor: prefs.budgetMinor,
    colors: [...new Set(prefs.colors || [])],
    colorMode: prefs.colorMode === 'prefer' ? 'prefer' : 'only',
    forbiddenColors: [...new Set(prefs.forbiddenColors || [])],
    saleOnly: prefs.saleOnly === true,
    mode: prefs.mode === 'basic' ? 'basic' : 'full',
    occasion: prefs.occasion || null,
  }
}

// ───────────────────────── scoring ─────────────────────────

function itemScore(item, ctx) {
  const { prefs, profile, taste } = ctx
  let color = 0.5
  if (prefs.colors.length) color = prefs.colors.includes(item.colors[0]) ? 1 : hasColor(item, prefs.colors) ? 0.7 : 0
  const fit = profile?.fit && item.fit ? (item.fit === profile.fit ? 1 : 0.3) : 0.5
  const occ = prefs.occasion ? (item.styles.includes(prefs.occasion) ? 1 : 0) : 0.5
  const hist = ((taste[item.id] || 0) + 8) / 16
  return 0.45 * color + 0.2 * fit + 0.2 * occ + 0.15 * hist
}

/**
 * Spec §04 step 4: 100-point score. Signals without data are left out and the
 * remaining weights are scaled up so the maximum stays 100.
 * Works on partial outfits too (used while searching).
 */
export function scoreOutfit(items, ctx, cost = costOf(items, ctx.merchants)) {
  const { prefs, profile, taste } = ctx
  const parts = {}
  if (prefs.colors.length) {
    const present = new Set(items.flatMap((i) => i.colors))
    const covered = prefs.colors.filter((c) => present.has(c)).length
    const coverage = covered / Math.min(prefs.colors.length, Math.max(1, items.length))
    const matching = items.filter((i) => hasColor(i, prefs.colors)).length / Math.max(1, items.length)
    parts.colors = 0.5 * Math.min(1, coverage) + 0.5 * matching
  }
  const primaries = items.map((i) => i.colors[0])
  const distinct = new Set(primaries)
  const accents = [...distinct].filter((c) => !NEUTRALS.has(c)).length
  let harmony = 1 - 0.3 * Math.max(0, accents - 2) - (distinct.size > 4 ? 0.2 : 0) - (items.length > 2 && distinct.size === 1 ? 0.3 : 0)
  parts.harmony = Math.max(0, Math.min(1, harmony))
  parts.fit =
    items.reduce((s, i) => {
      const sizeOk = sizeFor(i.category, profile) ? 1 : 0.5
      const fitOk = profile?.fit && i.fit ? (i.fit === profile.fit ? 1 : 0.6) : 1
      return s + sizeOk * fitOk
    }, 0) / Math.max(1, items.length)
  if (prefs.occasion) parts.occasion = items.filter((i) => i.styles.includes(prefs.occasion)).length / Math.max(1, items.length)
  parts.savings = Math.max(0, 1 - cost.totalMinor / prefs.budgetMinor)
  parts.shipments = cost.stores.length <= 1 ? 1 : cost.stores.length === 2 ? 0.5 : 0
  if (Object.keys(taste).length) parts.history = items.reduce((s, i) => s + ((taste[i.id] || 0) + 8) / 16, 0) / Math.max(1, items.length)

  const used = Object.keys(parts)
  const totalWeight = used.reduce((s, k) => s + WEIGHTS[k], 0)
  const breakdown = {}
  let score = 0
  for (const k of used) {
    breakdown[k] = (WEIGHTS[k] / totalWeight) * 100 * parts[k]
    score += breakdown[k]
  }
  return { score: Math.round(score * 10) / 10, breakdown }
}

// ───────────────────────── candidates ─────────────────────────

/**
 * Filters the catalog per category of one recipe. Returns either { slots, ctx } or { error }.
 * Each slot has: made (made in the size, stock ignored) and inStock.
 */
function prepare({ catalog, profile, prefs, stockOverride, taste }, categories = MODES[prefs.mode]) {
  const merchants = Object.fromEntries(catalog.merchants.map((m) => [m.id, m]))
  const ctx = { prefs, profile, taste: taste || {}, merchants, stockOverride }
  if (!Number.isInteger(prefs.budgetMinor) || prefs.budgetMinor <= 0) {
    return { error: { code: ERRORS.INVALID_BUDGET } }
  }
  const dept = profile?.department || 'men'
  const slots = []
  for (const category of categories) {
    const size = sizeFor(category, profile)
    // A missing or invalid price is never treated as zero (spec §04 step 3).
    const availableItems = catalog.items.filter(
      (i) => i.department === dept && i.category === category && Number.isInteger(i.priceMinor) && i.priceMinor > 0 && merchants[i.merchantId],
    )
    if (!availableItems.length) return { error: { code: ERRORS.EMPTY_CATEGORY, category } }
    // Clearing avoided colors must still respect the sale-only filter.
    const listed = prefs.saleOnly ? availableItems.filter((i) => savingOf(i) > 0) : availableItems
    if (!listed.length) return { error: { code: ERRORS.NO_SALE_ITEMS, category } }
    const base = listed.filter((i) => !hasColor(i, prefs.forbiddenColors))
    if (!base.length) return { error: { code: ERRORS.COLOR_AVOIDED, category, colors: prefs.forbiddenColors } }
    const only = prefs.colorMode === 'only' && prefs.colors.length > 0
    const matchesColor = (i) => !only || hasColor(i, prefs.colors)
    const colored = only ? base.filter(matchesColor) : base
    const sortKey = (a, b) => b._s - a._s || a.priceMinor - b.priceMinor || (a.id < b.id ? -1 : 1)
    const made = colored
      .filter((i) => madeInSize(i, size))
      .map((i) => ({ ...i, _s: itemScore(i, ctx) }))
      .sort(sortKey)
    const inStock = made.filter((i) => stockOf(i, size, stockOverride) > 0)
    if (!inStock.length) {
      // Would clearing exclusions restore a matching item in this size?
      const available = (i) => madeInSize(i, size) && stockOf(i, size, stockOverride) > 0
      if (base.length < listed.length && listed.some((i) => matchesColor(i) && available(i))) {
        return { error: { code: ERRORS.COLOR_AVOIDED, category, colors: prefs.forbiddenColors } }
      }
      if (!colored.length) return { error: { code: ERRORS.COLOR_NO_MATCH, category, colors: prefs.colors } }
      const otherColors = only && base.some(available)
      return { error: { code: ERRORS.SIZE_UNAVAILABLE, category, size: Array.isArray(size) ? size.join(' / ') : size, availableInOtherColors: otherColors } }
    }
    slots.push({ category, size, made: made.slice(0, MAX_CANDIDATES_PER_CATEGORY), inStock: inStock.slice(0, MAX_CANDIDATES_PER_CATEGORY) })
  }
  return { slots, ctx }
}

/**
 * Every recipe the catalog can fill for this request (decision D34): the standard one
 * (top + bottom + …) and the same look with one dress/jumpsuit in place of top + bottom.
 * Returns { recipes: [slots, …], ctx } or { error }.
 * Only the standard recipe reports a shortage. The one-piece recipe is optional, so a
 * missing dress (none in the catalog, color, size or stock) is never an error, and a
 * dress can still make a look when top or bottom cannot be had.
 */
function prepareRecipes(input) {
  const standard = prepare(input)
  const onePiece = prepare(input, [ONE_PIECE, ...MODES[input.prefs.mode].filter((c) => c !== 'top' && c !== 'bottom')])
  const found = [standard, onePiece].filter((p) => !p.error)
  if (!found.length) return { error: standard.error }
  return { recipes: found.map((p) => p.slots), ctx: found[0].ctx }
}

// ───────────────────────── search ─────────────────────────

/**
 * Spec §04 step 2: build combinations slot by slot, keep the BEAM_WIDTH best
 * partial outfits, drop any partial whose cheapest completion is over budget.
 * Returns feasible full outfits (shipping included), best first.
 */
function beamSearch(lists, ctx) {
  const budget = ctx.prefs.budgetMinor
  const minRest = new Array(lists.length + 1).fill(0)
  for (let k = lists.length - 1; k >= 0; k--) minRest[k] = minRest[k + 1] + Math.min(...lists[k].map((i) => i.priceMinor))
  let beam = [{ items: [], itemsMinor: 0 }]
  for (let k = 0; k < lists.length; k++) {
    const next = []
    for (const p of beam) {
      for (const c of lists[k]) {
        const itemsMinor = p.itemsMinor + c.priceMinor
        if (itemsMinor + minRest[k + 1] > budget) continue // shipping ≥ 0, so this bound is safe
        const items = [...p.items, c]
        const cost = costOf(items, ctx.merchants)
        next.push({ items, itemsMinor, cost, ...scoreOutfit(items, ctx, cost) })
      }
    }
    next.sort((a, b) => b.score - a.score || a.cost.totalMinor - b.cost.totalMinor)
    beam = next.slice(0, BEAM_WIDTH)
    if (!beam.length) return []
  }
  return beam.filter((o) => o.cost.totalMinor <= budget)
}

/** Exact branch-and-bound search for the cheapest outfit (shipping included). */
function cheapest(lists, ctx) {
  const sorted = lists.map((l) => [...l].sort((a, b) => a.priceMinor - b.priceMinor))
  const minRest = new Array(sorted.length + 1).fill(0)
  for (let k = sorted.length - 1; k >= 0; k--) minRest[k] = minRest[k + 1] + sorted[k][0].priceMinor
  let best = null
  const pick = []
  const walk = (k, itemsMinor) => {
    if (best && itemsMinor + minRest[k] >= best.cost.totalMinor) return
    if (k === sorted.length) {
      const cost = costOf(pick, ctx.merchants)
      if (!best || cost.totalMinor < best.cost.totalMinor) best = { items: [...pick], cost }
      return
    }
    for (const c of sorted[k]) {
      pick.push(c)
      walk(k + 1, itemsMinor + c.priceMinor)
      pick.pop()
    }
  }
  walk(0, 0)
  return best
}

/** Beam search over every recipe, merged best first. Each outfit carries the slots it was built from. */
function rankRecipes(recipes, ctx, listOf) {
  return recipes
    .flatMap((slots) => beamSearch(slots.map(listOf), ctx).map((o) => ({ ...o, slots })))
    .sort((a, b) => b.score - a.score || a.cost.totalMinor - b.cost.totalMinor)
}

/** The cheapest in-stock outfit of any recipe, with the slots it was built from. */
function cheapestOf(recipes, ctx) {
  let best = null
  for (const slots of recipes) {
    const c = cheapest(
      slots.map((s) => s.inStock),
      ctx,
    )
    if (c && (!best || c.cost.totalMinor < best.cost.totalMinor)) best = { ...c, slots }
  }
  return best
}

/**
 * Brief §2.4: swap every item that is not in stock in the exact size for the
 * best item of the same category that is in stock, matches the color rules,
 * is not already in the outfit and keeps the total within budget.
 */
function repair(items, slots, ctx, isBroken, reasonFor) {
  let current = [...items]
  const swaps = []
  for (let k = 0; k < slots.length; k++) {
    if (!isBroken(current[k], slots[k])) continue
    const used = new Set(current.map((i) => i.id))
    let best = null
    for (const c of slots[k].inStock) {
      if (used.has(c.id)) continue
      const trial = current.map((x, j) => (j === k ? c : x))
      const cost = costOf(trial, ctx.merchants)
      if (cost.totalMinor > ctx.prefs.budgetMinor) continue
      const s = scoreOutfit(trial, ctx, cost).score
      if (!best || s > best.s) best = { c, s }
    }
    if (!best) return { ok: false, failedCategory: slots[k].category, size: slots[k].size }
    swaps.push({ category: slots[k].category, size: matchingSize(current[k], slots[k].size, ctx.stockOverride), reason: reasonFor(current[k]), from: pickPublic(current[k]), to: pickPublic(best.c) })
    current[k] = best.c
  }
  return { ok: true, items: current, swaps }
}

function pickPublic(i) {
  return { id: i.id, name: i.name, nameHe: i.nameHe, priceMinor: i.priceMinor, colors: i.colors }
}

function finish(items, slots, ctx, swaps = []) {
  const cost = costOf(items, ctx.merchants)
  const { score, breakdown } = scoreOutfit(items, ctx, cost)
  const present = new Set(items.flatMap((i) => i.colors))
  const clean = items.map(({ _s, ...i }) => i)
  return {
    items: clean.map((item, k) => ({ category: slots[k].category, size: matchingSize(item, slots[k].size, ctx.stockOverride), sizeVerified: slots[k].size != null, item })),
    ...cost,
    remainingMinor: ctx.prefs.budgetMinor - cost.totalMinor,
    score,
    breakdown,
    swaps,
    colorsCovered: ctx.prefs.colors.filter((c) => present.has(c)),
    colorsMissing: ctx.prefs.colors.filter((c) => !present.has(c)),
    key: clean.map((i) => i.id).join('|'),
  }
}

// ───────────────────────── public API ─────────────────────────

/**
 * @param {object} input
 * @param {object} input.catalog   { merchants: [...], items: [...] }
 * @param {object} input.profile   { department, sizes: { top, bottom, shoes, outerwear, onepiece }, fit } – category sizes may be a system-to-label map, a legacy string, or missing
 * @param {object} input.prefs     { budgetMinor, colors, colorMode: 'only'|'prefer', forbiddenColors, saleOnly, mode: 'full'|'basic', occasion }
 * @param {object} [input.stockOverride] { itemId: { size: stock } }
 * @param {object} [input.taste]   { itemId: -8..8 } learned likes/dislikes
 * @returns {{ ok: true, outfit, ranked } | { ok: false, error }}
 */
export function buildOutfit(input) {
  const prefs = normPrefs(input.prefs)
  const prep = prepareRecipes({ ...input, prefs })
  if (prep.error) return { ok: false, error: prep.error }
  const { recipes, ctx } = prep

  // 1. Ideal ranking: items made in the exact size, stock ignored. Every recipe competes in one list.
  const ideal = rankRecipes(recipes, ctx, (s) => s.made)
  // 2. Repair: swap the ones that are out of stock in that size.
  const ranked = []
  const seen = new Set()
  const broken = (item, slot) => stockOf(item, slot.size, ctx.stockOverride) <= 0
  for (const o of ideal.slice(0, 40)) {
    const r = repair(o.items, o.slots, ctx, broken, () => SWAP_REASONS.SIZE_OUT_OF_STOCK)
    if (!r.ok) continue
    const out = finish(r.items, o.slots, ctx, r.swaps)
    if (seen.has(out.key)) continue
    seen.add(out.key)
    ranked.push(out)
  }
  // 3. Nothing repairable: search in-stock items directly.
  if (!ranked.length) {
    for (const o of rankRecipes(recipes, ctx, (s) => s.inStock)) {
      const out = finish(o.items, o.slots, ctx)
      if (!seen.has(out.key)) seen.add(out.key) && ranked.push(out)
    }
  }
  // 4. Widen the search before declaring a shortage (spec §04 step 2).
  if (!ranked.length) {
    const c = cheapestOf(recipes, ctx)
    if (c && c.cost.totalMinor <= prefs.budgetMinor) ranked.push(finish(c.items, c.slots, ctx))
    else return { ok: false, error: budgetError(c, input, prefs) }
  }
  return { ok: true, outfit: ranked[0], ranked }
}

function budgetError(cheapestFull, input, prefs) {
  const error = {
    code: ERRORS.BUDGET_TOO_LOW,
    budgetMinor: prefs.budgetMinor,
    cheapestMinor: cheapestFull.cost.totalMinor,
    gapMinor: cheapestFull.cost.totalMinor - prefs.budgetMinor,
    mode: prefs.mode,
  }
  if (prefs.mode === 'full') {
    // Spec §04: offer the basic look (3 pieces, or 2 with a dress), never raise the budget silently.
    const basic = prepareRecipes({ ...input, prefs: { ...prefs, mode: 'basic' } })
    if (!basic.error) {
      const c = cheapestOf(basic.recipes, basic.ctx)
      error.basicCheapestMinor = c.cost.totalMinor
      error.basicFits = c.cost.totalMinor <= prefs.budgetMinor
    }
  }
  return error
}

/**
 * Spec §12: after stock or price changes, keep the outfit and swap only the
 * items that broke. Falls back to a fresh outfit if a swap is impossible.
 * @returns {{ ok: true, outfit, ranked?, rebuilt: boolean, failedCategory? } | { ok: false, error }}
 */
export function revalidateOutfit(input, outfit) {
  const prefs = normPrefs(input.prefs)
  const prep = prepareRecipes({ ...input, prefs })
  if (prep.error) return { ok: false, error: prep.error }
  const { recipes, ctx } = prep
  const byId = new Map(input.catalog.items.map((i) => [i.id, i]))
  const oldPrice = new Map(outfit.items.map((x) => [x.item.id, x.item.priceMinor]))
  // The outfit keeps its own recipe (a dress is swapped for a dress). If that recipe can no longer be built, start fresh.
  const slots = recipes.find((s) => outfit.items.length === s.length && outfit.items.every((x, k) => x.category === s[k].category))

  // Rebuild for a changed color constraint so it isn't reported as a stock swap.
  const hasAvoidedColor = outfit.items.some(({ item }) => hasColor(byId.get(item.id) ?? item, prefs.forbiddenColors))
  const department = input.profile?.department || 'men'
  const changedDepartment = outfit.items.some(({ item }) => (byId.get(item.id) ?? item).department !== department)
  if (slots && !hasAvoidedColor && !changedDepartment) {
    // Refresh items from the catalog. Removed items become placeholders that must be swapped.
    let items = outfit.items.map((x) => byId.get(x.item.id) || { ...x.item, _removed: true })
    const saleEnded = (i) => prefs.saleOnly && savingOf(i) === 0
    const reason = (i) => i._removed ? SWAP_REASONS.ITEM_REMOVED : saleEnded(i) ? SWAP_REASONS.SALE_ENDED : SWAP_REASONS.SIZE_OUT_OF_STOCK
    const broken = (item, slot) => item._removed || saleEnded(item) || !madeInSize(item, slot.size) || stockOf(item, slot.size, ctx.stockOverride) <= 0
    let r = repair(items, slots, ctx, broken, reason)
    if (r.ok && costOf(r.items, ctx.merchants).totalMinor > prefs.budgetMinor) {
      // Prices rose past the budget: swap the items whose price went up (spec §08).
      const rose = (item) => item.priceMinor > (oldPrice.get(item.id) ?? item.priceMinor)
      const swaps = r.swaps
      let fixed = r.items
      for (let k = 0; k < slots.length && costOf(fixed, ctx.merchants).totalMinor > prefs.budgetMinor; k++) {
        if (!rose(fixed[k])) continue
        const one = repair(fixed, slots, ctx, (item, slot) => item === fixed[k] && slot === slots[k], () => SWAP_REASONS.PRICE_INCREASE)
        if (one.ok) {
          fixed = one.items
          swaps.push(...one.swaps)
        }
      }
      r = costOf(fixed, ctx.merchants).totalMinor <= prefs.budgetMinor ? { ok: true, items: fixed, swaps } : { ok: false, failedCategory: null }
    }
    if (r.ok) return { ok: true, rebuilt: false, outfit: finish(r.items, slots, ctx, r.swaps) }
    const fresh = buildOutfit(input)
    return fresh.ok ? { ...fresh, rebuilt: true, failedCategory: r.failedCategory } : fresh
  }
  const fresh = buildOutfit(input)
  return fresh.ok ? { ...fresh, rebuilt: true } : fresh
}

/**
 * Spec §04 step 5: "another look" replaces at least two items when possible.
 * A dress in place of top + bottom (or the reverse) replaces two pieces, though it adds only one.
 * @param ranked  outfits from buildOutfit
 * @param current the outfit on screen
 * @param shownKeys keys already shown in this session (skipped while others remain)
 */
export function nextLook(ranked, current, shownKeys = new Set()) {
  const ids = new Set(current.items.map((x) => x.item.id))
  const diff = (o) => {
    const next = new Set(o.items.map((x) => x.item.id))
    const added = o.items.filter((x) => !ids.has(x.item.id)).length
    const dropped = current.items.filter((x) => !next.has(x.item.id)).length
    return Math.max(added, dropped)
  }
  const fresh = ranked.filter((o) => o.key !== current.key && !shownKeys.has(o.key))
  const pool = fresh.length ? fresh : ranked.filter((o) => o.key !== current.key)
  return pool.find((o) => diff(o) >= 2) || pool[0] || null
}
