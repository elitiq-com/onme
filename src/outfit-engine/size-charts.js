// Brand size charts: measurements (cm) → the store's own size label. Pure, no DOM, no storage.
// Format is documented in README.md → "Size charts".

/** Categories a chart can cover, and the measurement each one is read from. */
export const CHART_FIELDS = {
  top: ['chest'],
  outerwear: ['chest'],
  bottom: ['waist', 'hips'],
  shoes: ['foot'],
}

const META_KEYS = new Set(['mock', 'source', 'checkedAt'])
const isRange = (r) => Array.isArray(r) && r.length === 2 && r.every((n) => typeof n === 'number' && Number.isFinite(n))

function isHttpsSource(source) {
  if (typeof source !== 'string' || !/^https:\/\//i.test(source)) return false
  try {
    const url = new URL(source)
    return url.protocol === 'https:' && !!url.hostname
  } catch {
    return false
  }
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** A form value (string, number or empty) → a positive number, or null. */
function measure(v) {
  if (v == null || (typeof v === 'string' && v.trim() === '')) return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Suggests a size label from body measurements, or null.
 * `chart` is one store's chart (chart[department][category] = rows, smallest size first).
 * `body` values are strings from the form and may be empty.
 * Returns null when there is no chart, no relevant measurement, or any entered measurement is
 * outside every range. It never guesses a neighbouring size and never clamps.
 * If waist and hips point to different rows, the larger size is returned.
 */
export function suggestSize(chart, department, category, body) {
  const rows = chart?.[department]?.[category]
  const fields = CHART_FIELDS[category]
  if (!Array.isArray(rows) || !rows.length || !fields || !body) return null
  let best = -1
  let used = 0
  for (const f of fields) {
    const v = measure(body[f])
    if (v == null) continue
    if (!rows.some((r) => r?.[f])) continue // this chart does not use the measurement
    const at = rows.findIndex((r) => isRange(r[f]) && v >= r[f][0] && v < r[f][1])
    if (at < 0) return null
    used++
    best = Math.max(best, at)
  }
  return used ? rows[best].label : null
}

/** Only credit an accepted label while the item's store still recommends it. */
export function isSuggestedSize(charts, profile, item, size) {
  return size != null && profile?.sizeFrom?.[item.category] === size &&
    suggestSize(charts[item.merchantId], item.department, item.category, profile.body) === size
}

/**
 * Returns a list of human-readable problems with a size-chart file. Empty list = valid.
 * Pass `{ catalog }` to also check that each store exists and that each label is a size the
 * catalog sells for that store, department and category (used for the mock catalog).
 * A store without a chart is valid.
 */
export function validateSizeCharts(charts, { catalog } = {}) {
  const problems = []
  if (!charts || typeof charts !== 'object' || Array.isArray(charts)) return ['size charts must be an object keyed by merchantId']
  const merchantIds = catalog ? new Set(catalog.merchants.map((m) => m.id)) : null
  for (const [merchantId, chart] of Object.entries(charts)) {
    const at = `chart ${merchantId}`
    if (merchantIds && !merchantIds.has(merchantId)) problems.push(`${at}: unknown merchantId`)
    if (!chart || typeof chart !== 'object' || Array.isArray(chart)) {
      problems.push(`${at}: must be an object`)
      continue
    }
    if (chart.mock === true) {
      if (chart.source != null || chart.checkedAt != null) problems.push(`${at}: a mock chart has no source or checkedAt`)
    } else {
      if (chart.mock != null) problems.push(`${at}: mock must be true or absent`)
      if (!isHttpsSource(chart.source)) problems.push(`${at}: source must be an https URL when the chart is not mock`)
      if (!isCalendarDate(chart.checkedAt))
        problems.push(`${at}: checkedAt must be a YYYY-MM-DD date when the chart is not mock`)
    }
    for (const [dept, byCategory] of Object.entries(chart)) {
      if (META_KEYS.has(dept)) continue
      if (dept !== 'men' && dept !== 'women') {
        problems.push(`${at}: unknown key "${dept}" (expected mock, source, checkedAt, men or women)`)
        continue
      }
      if (!byCategory || typeof byCategory !== 'object' || Array.isArray(byCategory)) {
        problems.push(`${at}/${dept}: must be an object keyed by category`)
        continue
      }
      for (const [category, rows] of Object.entries(byCategory)) {
        const where = `${at}/${dept}/${category}`
        const fields = CHART_FIELDS[category]
        if (!fields) {
          problems.push(`${where}: unknown chart category (expected ${Object.keys(CHART_FIELDS).join(', ')})`)
          continue
        }
        if (!Array.isArray(rows) || !rows.length) {
          problems.push(`${where}: must be a non-empty list of rows`)
          continue
        }
        const known = catalog
          ? new Set(catalog.items.filter((i) => i.merchantId === merchantId && i.department === dept && i.category === category).flatMap((i) => Object.keys(i.sizes)))
          : null
        const labels = new Set()
        const used = new Set()
        rows.forEach((row, n) => {
          const r = `${where} row ${n + 1}`
          if (!row || typeof row.label !== 'string' || !row.label) return problems.push(`${r}: label missing`)
          if (labels.has(row.label)) problems.push(`${r}: label "${row.label}" repeated`)
          labels.add(row.label)
          if (known && !known.has(row.label)) problems.push(`${r}: "${row.label}" is not a size in the catalog for this store`)
          const keys = Object.keys(row).filter((k) => k !== 'label')
          for (const k of keys) if (!fields.includes(k)) problems.push(`${r}: "${k}" is not a measurement for ${category} (use ${fields.join(' and/or ')})`)
          const mine = keys.filter((k) => fields.includes(k))
          if (!mine.length) problems.push(`${r}: needs at least one of ${fields.join(', ')}`)
          for (const k of mine) {
            used.add(k)
            if (!isRange(row[k])) problems.push(`${r}: ${k} must be [min, max] in cm`)
            else if (!(row[k][0] > 0 && row[k][0] < row[k][1])) problems.push(`${r}: ${k} needs 0 < min < max`)
          }
        })
        for (const k of used) {
          const withK = rows.filter((r) => r && isRange(r[k]) && r[k][0] < r[k][1])
          if (rows.some((r) => r && r.label && !(k in r))) problems.push(`${where}: every row must give ${k} if any row does`)
          for (let a = 0; a < withK.length; a++)
            for (let b = a + 1; b < withK.length; b++) {
              const [x, y] = [withK[a][k], withK[b][k]]
              if (x[0] < y[1] && y[0] < x[1]) problems.push(`${where}: ${k} ranges of ${withK[a].label} and ${withK[b].label} overlap`)
              else if (y[1] <= x[0]) problems.push(`${where}: ${k} of ${withK[b].label} comes after ${withK[a].label} but is smaller (list smallest size first)`)
            }
        }
      }
    }
  }
  return problems
}

/**
 * Suggestions for the profile form: for each category, the distinct labels the stores' charts
 * give for this body, with the stores that give each one. Stores without a chart, or without a
 * usable answer, are left out. Result: { top: [{ label, merchantIds }], ... } (only categories with a suggestion).
 */
export function suggestionsFor(charts, merchantIds, department, body) {
  const out = {}
  for (const category of Object.keys(CHART_FIELDS)) {
    const byLabel = new Map()
    for (const id of merchantIds) {
      const label = suggestSize(charts?.[id], department, category, body)
      if (label == null) continue
      byLabel.set(label, [...(byLabel.get(label) || []), id])
    }
    if (byLabel.size) out[category] = [...byLabel].map(([label, ids]) => ({ label, merchantIds: ids }))
  }
  return out
}
