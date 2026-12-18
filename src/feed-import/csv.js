// Minimal RFC 4180 CSV parser: quoted fields, escaped quotes (""), newlines
// inside quotes, CRLF, a leading BOM, and any one-character delimiter.
// Returns an array of objects keyed by the header row.
export function parseCsv(text, { delimiter } = {}) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const d = delimiter || sniffDelimiter(text)
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"' && field === '') quoted = true
    else if (c === d) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else field += c
  }
  if (field !== '' || row.length) {
    row.push(field)
    if (row.length > 1 || row[0] !== '') rows.push(row)
  }
  if (!rows.length) return []
  const header = rows[0].map((h) => h.trim())
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, k) => [h, (r[k] ?? '').trim()])))
}

function sniffDelimiter(text) {
  const first = text.slice(0, text.search(/\r?\n/) >>> 0 || text.length)
  const counts = [',', '|', '\t', ';'].map((d) => [d, first.split(d).length])
  return counts.sort((a, b) => b[1] - a[1])[0][0]
}
