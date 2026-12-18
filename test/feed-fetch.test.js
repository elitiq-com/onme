import { describe, expect, it, vi } from 'vitest'
import { gzipSync } from 'node:zlib'
import { fetchImpact, getWithRetry, IMPACT_API } from '../src/feed-import/fetch.js'
import { impact } from '../src/feed-import/adapters.js'

const res = (body, status = 200) => ({ ok: status < 400, status, arrayBuffer: async () => (Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))) })
const noWait = { wait: async () => {} }

describe('feed fetching', () => {
  it('un-gzips Awin downloads and retries with back-off', async () => {
    const f = vi.fn().mockResolvedValueOnce(res('', 503)).mockResolvedValueOnce(res(gzipSync('a,b\n1,2')))
    expect(await getWithRetry('https://example.com/feed', {}, { fetchImpl: f, ...noWait })).toBe('a,b\n1,2')
    expect(f).toHaveBeenCalledTimes(2)
  })
  it('gives up after three tries without leaking the URL in the error', async () => {
    const f = vi.fn().mockResolvedValue(res('', 500))
    await expect(getWithRetry('https://example.com/apikey/SECRET', {}, { fetchImpl: f, ...noWait })).rejects.toThrow(/^HTTP 500$/)
    expect(f).toHaveBeenCalledTimes(3)
  })
  it('Impact: Basic auth, follows @nextpageuri and copies DateLastUpdated', async () => {
    const base = '/Mediapartners/SID1/Catalogs/77'
    const pages = {
      [base]: { Id: '77', DateLastUpdated: '2026-12-17T22:00:00Z' },
      [`${base}/Items?PageSize=1000&Page=1`]: { Items: [{ Id: 'a', Name: 'Tee' }], '@nextpageuri': `${base}/Items?PageSize=1000&Page=2` },
      [`${base}/Items?PageSize=1000&Page=2`]: { Items: [{ Id: 'b', Name: 'Jeans' }], '@nextpageuri': '' },
    }
    const f = vi.fn(async (url, { headers }) => {
      expect(headers.Authorization).toBe(`Basic ${Buffer.from('SID1:TOKEN').toString('base64')}`)
      return res(pages[url.slice(IMPACT_API.length)])
    })
    const text = await fetchImpact({ id: 'x', catalogId: '77' }, 'SID1', 'TOKEN', { fetchImpl: f, ...noWait })
    const rows = impact(text)
    expect(rows.map((r) => r.name)).toEqual(['Tee', 'Jeans'])
    expect(rows[0].updatedAt).toBe('2026-12-17T22:00:00.000Z')
    expect(f).toHaveBeenCalledTimes(3)
  })
  it('Impact: stops at the 20,000-item paging limit', async () => {
    const many = Array.from({ length: 1000 }, (_, k) => ({ Id: String(k) }))
    let calls = 0
    const f = async (url) => {
      calls++
      if (!url.includes('/Items')) return res({ DateLastUpdated: null })
      return res({ Items: many, '@nextpageuri': `/Mediapartners/s/Catalogs/1/Items?PageSize=1000&Page=${calls}` })
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const pages = JSON.parse(await fetchImpact({ id: 'x', catalogId: '1' }, 's', 't', { fetchImpl: f, ...noWait }))
    expect(pages.reduce((n, p) => n + p.Items.length, 0)).toBe(20_000)
    expect(calls).toBe(21)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
