import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { listFiles, versionOf, fillWorker } from '../scripts/sw-plugin.mjs'
import { pricesAsOf, formatAsOf, registerWorker } from '../src/ui/pwa.js'
import { LANGS, makeT } from '../src/ui/i18n.js'

const swSource = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')

function fakeDist(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'onme-sw-'))
  const files = { 'index.html': '<html>', 'manifest.webmanifest': '{}', 'assets/index-abc.js': 'a', 'assets/index-abc.css': 'b', 'images/icon.svg': '<svg/>', 'images/placeholders/top.svg': '<svg/>', 'sw.js': swSource, ...extra }
  for (const [f, c] of Object.entries(files)) {
    mkdirSync(join(dir, f, '..'), { recursive: true })
    writeFileSync(join(dir, f), c)
  }
  return dir
}

describe('service worker build step', () => {
  it('lists the shell, hashed assets and images, relative, without the worker', () => {
    expect(listFiles(fakeDist())).toEqual(['assets/index-abc.css', 'assets/index-abc.js', 'images/icon.svg', 'images/placeholders/top.svg', 'index.html', 'manifest.webmanifest'])
  })

  it('changes the cache version when any file changes, and only then', () => {
    const a = fakeDist()
    const b = fakeDist()
    const c = fakeDist({ 'assets/index-abc.js': 'changed' })
    const v = (d) => versionOf(d, listFiles(d))
    expect(v(a)).toBe(v(b))
    expect(v(a)).not.toBe(v(c))
  })

  it('fills the placeholders and refuses a worker without them', () => {
    const out = fillWorker(swSource, ['index.html', 'assets/x.js'], 'v1')
    expect(out).toContain("const VERSION = 'v1'")
    expect(out).toContain('const PRECACHE = ["index.html","assets/x.js"]')
    expect(() => fillWorker('nothing', [], 'v1')).toThrow()
  })
})

// Runs the real public/sw.js against a small fake Cache API.
function runWorker(version, files, { online = () => true, precacheBody = (req) => `body:${req.url}` } = {}) {
  const stores = runWorker.stores
  const listeners = {}
  const cache = (name) => (stores[name] ??= new Map())
  const caches = {
    open: async (n) => ({
      addAll: async (inputs) => {
        for (const input of inputs) {
          const req = new Request(input)
          cache(n).set(req.url, precacheBody(req))
        }
      },
      put: async (r, v) => cache(n).set(r.url, v),
    }),
    keys: async () => [...Object.keys(stores)],
    delete: async (k) => delete stores[k],
    match: async (r, o) => cache(o.cacheName).get(typeof r === 'string' ? r : r.url),
  }
  const scope = 'https://example.com/onme/'
  const self = {
    registration: { scope },
    location: new URL(scope),
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(),
    addEventListener: (n, f) => (listeners[n] = f),
  }
  const src = fillWorker(swSource, files, version)
  vm.runInNewContext(src, { self, caches, URL, Request, Response: { error: () => 'error' }, fetch: async () => { if (!online()) throw new Error('offline'); return 'network' } })
  const waits = []
  const ev = (extra) => ({ waitUntil: (p) => waits.push(p), ...extra })
  return { listeners, self, ev, waits, cache, scope }
}
runWorker.stores = {}

describe('public/sw.js', () => {
  it('precaches under the scope, drops old caches on activate, and serves the shell offline', async () => {
    runWorker.stores = {}
    runWorker.stores['onme-old'] = new Map()
    runWorker.stores['other-app'] = new Map()
    let online = true
    const w = runWorker('v2', ['index.html', 'assets/a.js'], { online: () => online })
    w.listeners.install(w.ev())
    await Promise.all(w.waits.splice(0))
    expect([...w.cache('onme-v2').keys()]).toEqual([w.scope + 'index.html', w.scope + 'assets/a.js'])
    expect(w.self.skipWaiting).not.toHaveBeenCalled() // waits for the page's go-ahead

    w.listeners.activate(w.ev())
    await Promise.all(w.waits.splice(0))
    expect(Object.keys(runWorker.stores).sort()).toEqual(['onme-v2', 'other-app'])
    expect(w.self.clients.claim).toHaveBeenCalled()

    let answer
    const respond = (req) => w.listeners.fetch({ request: req, respondWith: (p) => (answer = p) })
    online = false
    respond({ method: 'GET', mode: 'navigate', url: w.scope + '?x=1' })
    expect(await answer).toBe('body:' + w.scope + 'index.html')
    respond({ method: 'GET', mode: 'no-cors', url: w.scope + 'assets/a.js' })
    expect(await answer).toBe('body:' + w.scope + 'assets/a.js')
    online = true
    respond({ method: 'GET', mode: 'navigate', url: w.scope })
    expect(await answer).toBe('network') // network first when online
  })

  it('precaches the new HTML and matching bundle even when the previous HTML is still fresh', async () => {
    runWorker.stores = {}
    const httpCache = new Map()
    for (const version of ['v1', 'v2']) {
      const bundle = 'assets/' + version + '.js'
      const w = runWorker(version, ['index.html', bundle], {
        precacheBody(req) {
          if (req.cache !== 'reload' && httpCache.has(req.url)) return httpCache.get(req.url)
          const body = req.url.endsWith('index.html') ? bundle : version
          httpCache.set(req.url, body)
          return body
        },
      })
      w.listeners.install(w.ev())
      await Promise.all(w.waits.splice(0))
      w.listeners.activate(w.ev())
      await Promise.all(w.waits.splice(0))
      const cached = w.cache('onme-' + version)
      const script = cached.get(w.scope + 'index.html')
      expect(script).toBe(bundle)
      expect(cached.get(w.scope + script)).toBe(version)
    }
  })

  it('ignores other origins and non-GET requests, and skips waiting on request', () => {
    const w = runWorker('v3', ['index.html'])
    const respond = vi.fn()
    w.listeners.fetch({ request: { method: 'GET', mode: 'no-cors', url: 'https://cdn.other.com/a.jpg' }, respondWith: respond })
    w.listeners.fetch({ request: { method: 'POST', mode: 'cors', url: w.scope + 'x' }, respondWith: respond })
    expect(respond).not.toHaveBeenCalled()
    w.listeners.message({ data: { type: 'SKIP_WAITING' } })
    expect(w.self.skipWaiting).toHaveBeenCalled()
  })
})

describe('offline notice and update flow', () => {
  it('uses the oldest feed check, else the catalog version, as the price time', () => {
    expect(pricesAsOf({ version: '2026-12-18', oldestCheckedAt: '2026-12-17T10:00:00Z' })).toBe('2026-12-17T10:00:00Z')
    expect(pricesAsOf({ version: '2026-12-18' })).toBe('2026-12-18')
    expect(formatAsOf('2026-12-18', 'en-IL')).toMatch(/2026/)
  })

  it('has the strings in every supported language', () => {
    for (const lang of Object.keys(LANGS)) {
      const t = makeT(lang)
      for (const k of ['offlineBanner', 'updateReady', 'updateReload']) expect(t(k)).not.toBe(k)
      expect(t('offlineBanner', { time: 'TIME' })).toContain('TIME')
    }
  })

  function fakeNav(controller) {
    const sw = new EventTarget()
    sw.controller = controller
    const reg = Object.assign(new EventTarget(), { waiting: null, installing: null })
    sw.register = async () => reg
    return { nav: { serviceWorker: sw }, sw, reg }
  }
  const tick = () => new Promise((r) => setTimeout(r))

  it('offers an update only when a worker was already in control, and reloads once after the go-ahead', async () => {
    const { nav, sw, reg } = fakeNav({})
    const onUpdate = vi.fn()
    const reload = vi.fn()
    await registerWorker({ onUpdate, nav, reload })
    const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() })
    reg.installing = worker
    reg.dispatchEvent(new Event('updatefound'))
    worker.state = 'installed'
    worker.dispatchEvent(new Event('statechange'))
    expect(onUpdate).toHaveBeenCalledTimes(1)
    onUpdate.mock.calls[0][0]()
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    sw.dispatchEvent(new Event('controllerchange'))
    sw.dispatchEvent(new Event('controllerchange'))
    await tick()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not prompt or reload on the very first install', async () => {
    const { nav, sw, reg } = fakeNav(null)
    const onUpdate = vi.fn()
    const reload = vi.fn()
    await registerWorker({ onUpdate, nav, reload })
    const worker = Object.assign(new EventTarget(), { state: 'installed', postMessage: vi.fn() })
    reg.installing = worker
    reg.dispatchEvent(new Event('updatefound'))
    worker.dispatchEvent(new Event('statechange'))
    sw.dispatchEvent(new Event('controllerchange')) // clients.claim on first activation
    expect(onUpdate).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads a tab opened before first install when a later update takes control', async () => {
    const { nav, sw, reg } = fakeNav(null)
    const onUpdate = vi.fn()
    const reload = vi.fn()
    await registerWorker({ onUpdate, nav, reload })
    sw.controller = {}
    sw.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()

    const update = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() })
    reg.installing = update
    reg.dispatchEvent(new Event('updatefound'))
    update.state = 'installed'
    update.dispatchEvent(new Event('statechange'))
    expect(onUpdate).toHaveBeenCalledTimes(1)
    onUpdate.mock.calls[0][0]()
    expect(update.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    sw.controller = update
    sw.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it.each([false, true])('observes an install already in progress once (updatefound later: %s)', async (updateFound) => {
    const { nav, reg } = fakeNav({})
    const onUpdate = vi.fn()
    const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() })
    reg.installing = worker
    await registerWorker({ onUpdate, nav })
    if (updateFound) reg.dispatchEvent(new Event('updatefound'))
    expect(onUpdate).not.toHaveBeenCalled()

    reg.installing = null
    worker.state = 'installed'
    worker.dispatchEvent(new Event('statechange'))
    expect(onUpdate).toHaveBeenCalledTimes(1)
    onUpdate.mock.calls[0][0]()
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  })

  it('does nothing without service worker support', () => {
    expect(registerWorker({ onUpdate: vi.fn(), nav: {} })).toBeNull()
  })
})
