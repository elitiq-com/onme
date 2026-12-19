// Store health checks for the nightly import. Pure: no network, no file system, no clock
// (the caller passes `now`). Used by scripts/import-feeds.mjs.
//
// A store is flagged when
//   - the NEWEST `checkedAt` among its items is more than 48 hours before the import time
//     (one old, unchanged product must not raise an alert every night), or
//   - none of its items has a usable timestamp (freshness cannot be judged), or
//   - its item count is more than 30% below the previous successful import.
// Exactly 48 hours or exactly 30% does not warn.

export const MAX_AGE_HOURS = 48
export const MAX_DROP_PERCENT = 30

const HOUR = 3600 * 1000

/**
 * @param {Array<{checkedAt?: string|null}>} items items of ONE store
 * @returns {{ count: number, newestCheckedAt: string|null }}
 */
export function storeStats(items) {
  let newest = null
  for (const i of items) {
    const t = Date.parse(i.checkedAt)
    if (Number.isFinite(t) && (newest === null || t > newest)) newest = t
  }
  return { count: items.length, newestCheckedAt: newest === null ? null : new Date(newest).toISOString() }
}

/**
 * @param {object} args
 * @param {Record<string, {count: number, newestCheckedAt: string|null}>} args.stores stats per store id
 * @param {Record<string, number>|null} [args.previous] item counts per store id from the previous successful import
 * @param {string|Date} args.now import time
 * @returns {Array<{store: string, kind: 'stale'|'no-timestamp'|'count-drop', [k: string]: any}>}
 *   Only store ids, counts and whole hours: safe to publish.
 */
export function checkHealth({ stores, previous = null, now }) {
  const nowMs = new Date(now).getTime()
  const warnings = []
  for (const [store, s] of Object.entries(stores)) {
    if (s.newestCheckedAt == null) {
      warnings.push({ store, kind: 'no-timestamp', count: s.count })
    } else {
      const ageMs = nowMs - Date.parse(s.newestCheckedAt)
      if (ageMs > MAX_AGE_HOURS * HOUR) {
        warnings.push({ store, kind: 'stale', ageHours: Math.floor(ageMs / HOUR), limitHours: MAX_AGE_HOURS })
      }
    }
    const before = previous?.[store]
    // Integer arithmetic: (before - count) / before > 30%  <=>  (before - count) * 100 > before * 30
    if (Number.isInteger(before) && before > 0 && (before - s.count) * 100 > before * MAX_DROP_PERCENT) {
      warnings.push({
        store,
        kind: 'count-drop',
        before,
        count: s.count,
        dropPercent: Math.round(((before - s.count) / before) * 100),
        limitPercent: MAX_DROP_PERCENT,
      })
    }
  }
  return warnings
}

/** One plain-text line per warning. Contains only store ids, counts and ages. */
export function describeWarning(w) {
  switch (w.kind) {
    case 'stale':
      return `${w.store}: newest data is ${w.ageHours} h old (limit ${w.limitHours} h)`
    case 'no-timestamp':
      return `${w.store}: no item has a usable timestamp (${w.count} items), so the age of its data is unknown`
    case 'count-drop':
      return `${w.store}: item count fell from ${w.before} to ${w.count} (-${w.dropPercent}%, limit ${w.limitPercent}%)`
    default:
      return `${w.store}: ${w.kind}`
  }
}
