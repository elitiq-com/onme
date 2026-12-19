// Local-only persistence (spec: no account/backend in the MVP).
// Everything lives under one versioned key so a future schema change can migrate it.
import { COLORS, SIZED_CATEGORIES } from '../outfit-engine/constants.js'

const KEY = 'onme.v1'

const blank = () => ({
  lang: 'he',
  profile: null, // { department, sizes: {top,bottom,shoes,outerwear,onepiece}, sizeFrom: {category: label accepted from a size-chart suggestion}, fit, body: {...}, savedAt } (kids profiles use minimiseProfile)
  prefs: { budget: 1000, colors: [], avoidColors: [], colorMode: 'only', saleOnly: false, mode: 'full', occasion: '' },
  taste: {}, // itemId → -8..8
  saved: [], // [{ savedAt, totalMinor, itemIds, sizes, mode }]
})

/**
 * Older saved profiles have no `avoidColors`; unknown ids are dropped, and a color
 * can never be both liked and avoided (D33: avoiding wins if a stored value has both).
 */
export function normalizePrefs(prefs) {
  const known = (list) => [...new Set(Array.isArray(list) ? list : [])].filter((c) => COLORS.includes(c))
  const avoidColors = known(prefs.avoidColors)
  return { ...prefs, colors: known(prefs.colors).filter((c) => !avoidColors.includes(c)), avoidColors }
}

let memory = null // fallback when localStorage is blocked (private mode, sandboxed frames)

export function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return blank()
    const data = JSON.parse(raw)
    const b = blank()
    return { ...b, ...data, profile: minimiseProfile(data.profile ?? null), prefs: normalizePrefs({ ...b.prefs, ...data.prefs }) }
  } catch {
    return memory ? structuredClone(memory) : blank()
  }
}

/**
 * Data minimisation for children (D40): a kids profile keeps only the department and the size
 * labels. No fit, body measurements, name, age or birth date is stored for a child.
 */
export function minimiseProfile(profile) {
  if (!profile || profile.department !== 'kids') return profile
  const sizes = Object.fromEntries(SIZED_CATEGORIES.map((c) => [c, profile.sizes?.[c]]).filter(([, v]) => typeof v === 'string'))
  return { department: 'kids', sizes }
}

export function save(state) {
  const data = { lang: state.lang, profile: minimiseProfile(state.profile), prefs: state.prefs, taste: state.taste, saved: state.saved }
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    memory = structuredClone(data)
  }
}

export function clearProfile(state, items = []) {
  // Older likes included sizes. Age labels also identify looks whose feed items have expired.
  const kidsIds = new Set(items.filter((i) => i.department === 'kids').map((i) => i.id))
  for (const look of state.saved) {
    if (look.itemIds.some((id) => kidsIds.has(id)) || look.sizes.some((s) => /^\d+(-\d+)?Y$/.test(s))) {
      look.sizes = []
    }
  }
  state.profile = null
  state.taste = {}
  save(state)
}
