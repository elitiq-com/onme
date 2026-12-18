// Click-out links. Spec ("money path"): every exit to a store gets a random
// click id, linked to the store and the look. Never body data, sizes or photos.
// The parameter name depends on the affiliate network (see docs/phase2-feeds.md).
export const CLICK_PARAM = { awin: 'clickref', impact: 'subId1' }

export function clickId(lookKey) {
  const rand = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 10)
  let h = 0
  for (const c of lookKey) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return `onme-${h.toString(36)}-${rand}`
}

/** Adds the network's click reference to an affiliate link. Returns null for non-https links. */
export function trackedLink(item, ref) {
  const raw = item.deepLink || item.sourceUrl
  if (!/^https:\/\//.test(raw || '')) return null
  const param = CLICK_PARAM[item.network]
  if (!param || !item.deepLink) return raw
  // String insertion, not URLSearchParams: re-serialising would re-encode Awin's
  // ued= (the encoded store address). Awin's clickref goes before ued=, which must stay last.
  const pair = `${param}=${encodeURIComponent(ref)}`
  const ued = raw.search(/[?&]ued=/)
  if (ued !== -1) return `${raw.slice(0, ued + 1)}${pair}&${raw.slice(ued + 1)}`
  const [base, hash = ''] = raw.split('#')
  return `${base}${base.includes('?') ? (/[?&]$/.test(base) ? '' : '&') : '?'}${pair}${hash ? `#${hash}` : ''}`
}
