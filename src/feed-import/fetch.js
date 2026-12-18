// Network fetching for the importer (Node only). `fetchImpl` is injectable for tests.
import { gunzipSync } from 'node:zlib'

export async function getWithRetry(url, headers = {}, { fetchImpl = fetch, tries = 3, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(120_000), redirect: 'follow' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      return (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString('utf8')
    } catch (e) {
      last = e
      if (attempt < tries) await wait(2000 * attempt ** 2) // back off: 2 s, 8 s
    }
  }
  throw last
}

// Impact Partner API v16: Basic auth AccountSID:AuthToken, Page/PageSize paging via @nextpageuri.
// /Catalogs/{id}/Items cannot page past 20,000 items (the API answers 400), so stop there.
export const IMPACT_API = 'https://api.impact.com'
export const IMPACT_MAX_ITEMS = 20_000

/** Returns a JSON string: an array of pages { Items: [...] }, each item tagged with the catalog's DateLastUpdated. */
export async function fetchImpact(source, sid, token, opts = {}) {
  const auth = { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`, Accept: 'application/json' }
  const base = `/Mediapartners/${encodeURIComponent(sid)}/Catalogs/${encodeURIComponent(source.catalogId)}`
  const catalog = JSON.parse(await getWithRetry(IMPACT_API + base, auth, opts))
  const pages = []
  let next = `${base}/Items?PageSize=1000&Page=1`
  let count = 0
  while (next && count < IMPACT_MAX_ITEMS) {
    const page = JSON.parse(await getWithRetry(IMPACT_API + next, auth, opts))
    const items = (page.Items || []).map((i) => ({ ...i, _DateLastUpdated: catalog.DateLastUpdated || null }))
    pages.push({ Items: items })
    count += items.length
    next = page['@nextpageuri'] || null
  }
  if (next) console.warn(`  ${source.id}: stopped at ${count} items (Impact's 20,000-item paging limit)`)
  return JSON.stringify(pages)
}
