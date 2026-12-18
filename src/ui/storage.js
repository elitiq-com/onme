// Local-only persistence (spec: no account/backend in the MVP).
// Everything lives under one versioned key so a future schema change can migrate it.
const KEY = 'onme.v1'

const blank = () => ({
  lang: 'he',
  profile: null, // { department, sizes: {top,bottom,shoes,outerwear}, sizeFrom: {category: label accepted from a size-chart suggestion}, fit, body: {...}, savedAt }
  prefs: { budget: 1000, colors: [], colorMode: 'only', mode: 'full', occasion: '' },
  taste: {}, // itemId → -8..8
  saved: [], // [{ savedAt, totalMinor, itemIds, sizes, mode }]
})

let memory = null // fallback when localStorage is blocked (private mode, sandboxed frames)

export function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return blank()
    const data = JSON.parse(raw)
    const b = blank()
    return { ...b, ...data, prefs: { ...b.prefs, ...data.prefs } }
  } catch {
    return memory ? structuredClone(memory) : blank()
  }
}

export function save(state) {
  const data = { lang: state.lang, profile: state.profile, prefs: state.prefs, taste: state.taste, saved: state.saved }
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
