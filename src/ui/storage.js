// Local-only persistence (spec: no account/backend in the MVP).
// Everything lives under one versioned key so a future schema change can migrate it.
const KEY = 'onme.v1'

const blank = () => ({
  lang: 'he',
  profile: null, // { department, sizes: {top,bottom,shoes,outerwear}, fit, body: {...}, savedAt }; kids: see minimiseProfile
  prefs: { budget: 1000, colors: [], colorMode: 'only', mode: 'full', occasion: '' },
  taste: {}, // itemId → -8..8
  saved: [], // [{ savedAt, totalMinor, itemIds, sizes, mode }]
})

const SIZED = ['top', 'bottom', 'outerwear', 'shoes'] // accessories are one size

let memory = null // fallback when localStorage is blocked (private mode, sandboxed frames)

export function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return blank()
    const data = JSON.parse(raw)
    const b = blank()
    return { ...b, ...data, profile: minimiseProfile(data.profile ?? null), prefs: { ...b.prefs, ...data.prefs } }
  } catch {
    return memory ? structuredClone(memory) : blank()
  }
}

/**
 * Data minimisation for children (D33): a kids profile keeps only the department and the size
 * labels. No fit, body measurements, name, age or birth date is stored for a child.
 */
export function minimiseProfile(profile) {
  if (!profile || profile.department !== 'kids') return profile
  const sizes = Object.fromEntries(SIZED.map((c) => [c, profile.sizes?.[c]]).filter(([, v]) => typeof v === 'string'))
  return { department: 'kids', sizes, ...(profile.skipped ? { skipped: true } : {}), ...(profile.savedAt ? { savedAt: profile.savedAt } : {}) }
}

export function save(state) {
  const data = { lang: state.lang, profile: minimiseProfile(state.profile), prefs: state.prefs, taste: state.taste, saved: state.saved }
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    memory = structuredClone(data)
  }
}

export function clearProfile(state) {
  state.profile = null
  state.taste = {}
  save(state)
}
