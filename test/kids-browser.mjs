import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { adapters } from '../src/feed-import/adapters.js'
import { buildCatalog, buildItems } from '../src/feed-import/build.js'

// Build synthetic feeds in memory so the test never replaces a local feed.
const { samples } = JSON.parse(readFileSync('feeds/sources.json', 'utf8'))
const parts = samples.map((source) => {
  const rows = adapters[source.network](readFileSync(source.file, 'utf8'))
  return { source, ...buildItems(rows, source) }
})
const catalog = buildCatalog(parts, new Date().toISOString(), { sample: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [{
    name: 'kids-sample',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/src/data/index.js')) return 'export const catalog = ' + JSON.stringify(catalog)
    },
  }],
})
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/chromium' })
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  const external = []
  await page.route('**/*', (route) => {
    const target = route.request().url()
    if (new URL(target).origin === new URL(url).origin) return route.continue()
    external.push(target)
    return route.abort()
  })
  await page.goto(url)
  const height = page.locator('[name=body_height]')
  await height.fill('500')
  await page.check('[name=department][value=kids]')
  assert.ok(await height.isDisabled())
  assert.ok(await page.isDisabled('[name=fit]'))
  await page.check('[name=department][value=women]')
  assert.ok(await height.isEnabled())
  assert.ok(await page.isEnabled('[name=fit]'))
  assert.equal(await height.evaluate((input) => input.validity.valid), false)
  await page.check('[name=department][value=kids]')
  for (const category of ['top', 'bottom', 'outerwear', 'shoes']) {
    await page.selectOption('[name=size_' + category + ']', category === 'shoes' ? '32' : '5-6Y')
  }
  await page.click('#profileForm [type=submit]')
  await page.click('#btnGo')
  await page.waitForSelector('.pic .ph')
  assert.equal(await page.locator('.pic .ph').count(), 5)
  assert.equal(await page.locator('.store-group .item').count(), 5)
  await page.click('[data-lang=ar]')
  // DOM text still says 5-6Y when the browser paints 6Y-5. Check glyph positions.
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const labels = await page.locator('#profileChip, .item .badge').evaluateAll((elements) => {
      const results = []
      for (const el of elements) {
        const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let node; (node = nodes.nextNode());) {
          for (const match of node.data.matchAll(/5-6Y/g)) {
            const range = document.createRange()
            results.push(Array.from(match[0], (_, i) => {
              range.setStart(node, match.index + i)
              range.setEnd(node, match.index + i + 1)
              return range.getBoundingClientRect().left
            }))
          }
        }
      }
      return results
    })
    assert.equal(labels.length, 6, 'three clothing sizes each in the header and badges')
    for (const positions of labels) assert.deepEqual(positions, positions.toSorted((a, b) => a - b))
  }
  await page.click('[data-act=like]')
  await page.click('#btnSizes')
  assert.ok(await height.isDisabled())
  await page.click('#btnClear')
  await page.reload()
  await page.waitForSelector('#profileForm')
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('onme.v1')))
  assert.equal(persisted.profile, null)
  assert.equal(persisted.saved.length, 1)
  assert.deepEqual(persisted.saved[0].sizes, [])
  assert.deepEqual(external, [])
  console.log('Kids sample outfit rendered locally and deletion cleared sizes.')
} finally {
  await browser?.close()
  await server.close()
}
