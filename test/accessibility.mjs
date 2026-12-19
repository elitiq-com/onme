// Run separately from the engine tests. This needs Chromium and the mock catalog.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { COLORS } from '../src/outfit-engine/index.js'
import { LANGS, makeT } from '../src/ui/i18n.js'

let browser, server
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
  server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
  await server.listen()
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function audit(page) {
  const violations = await page.evaluate(async () => {
    const { violations } = await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    return violations.map(({ id, nodes }) => [id, nodes.map((n) => n.failureSummary)])
  })
  assert.deepEqual(violations, [])
  const root = page.locator('dialog[open], html:not(:has(dialog[open]))')
  assert.ok(await root.evaluate((el) => el.scrollWidth <= el.clientWidth), 'no horizontal scrolling')
}

const languages = ['he', 'en', 'ar']
for (const lang of languages) {
  test(`Keyboard flow and WCAG 2.1 A/AA checks (${lang})`, { timeout: 60000 }, async (ctx) => {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' })
    ctx.after(() => page.close())
    page.setDefaultTimeout(3000)
    const t = makeT(lang)
    const press = (key) => page.keyboard.press(key)
    const focused = async (selector) => {
      await page.waitForSelector(`${selector}:focus`)
      assert.ok(await page.evaluate(() => {
        const el = document.activeElement
        const rect = el.getBoundingClientRect()
        const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return getComputedStyle(el).outlineStyle !== 'none' && el.contains(center)
      }), `visible keyboard focus on ${selector}`)
    }
    const tab = async (selector, reverse = false) => {
      await press(reverse ? 'Shift+Tab' : 'Tab')
      await focused(selector)
    }
    await page.addInitScript({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') })
    await page.goto(server.resolvedUrls.local[0])
    await page.locator('dialog[open]').waitFor()
    await press('Escape')
    await focused('#btnSizes')
    if (lang !== 'he') {
      await tab('#btnSaved')
      const preceding = languages.slice(0, languages.indexOf(lang))
      for (const code of preceding) await tab(`[data-lang=${code}]`)
      await tab(`[data-lang=${lang}]`)
      await press('Enter')
      await focused(`[data-lang=${lang}][aria-pressed=true]`)
      for (const code of preceding.reverse()) await tab(`[data-lang=${code}]`, true)
      await tab('#btnSaved', true)
      await tab('#btnSizes', true)
    }
    assert.equal(await page.locator('html').getAttribute('lang'), lang)
    assert.equal(await page.locator('html').getAttribute('dir'), LANGS[lang].dir)
    await press('Enter')
    await focused('[data-close]')
    assert.ok(await page.getByRole('dialog', { name: t('profileTitle') }).isVisible())
    await tab('#btnSkip', true)
    await tab('[data-close]')
    await audit(page)
    await tab('[name=department]:checked')
    for (const field of ['size_top', 'size_bottom', 'size_outerwear', 'size_shoes', 'fit']) await tab(`[name=${field}]`)
    await tab('#btnExample')
    await press('Enter')
    assert.equal(await page.locator('#dlg').getByRole('status').innerText(), t('exampleNote'))
    for (let i = 0; i < 7; i++) await tab('input[type=number]')
    await tab('[type=submit]')
    await press('Enter')
    await focused('#btnSizes')
    await tab('#btnSaved')
    for (const code of languages) await tab(`[data-lang=${code}]`)
    await tab('#budget')
    await tab('#slider')
    await press('ArrowUp')
    assert.equal(await page.locator('#budget').inputValue(), '1010')
    await tab('[data-mode=full]')
    await tab('[data-mode=basic]')
    for (const color of COLORS) {
      await tab(`[data-color=${color}]`)
      const name = t(`colorNames.${color}`)
      const chip = page.getByRole('button', { name, exact: true, pressed: false })
      assert.equal(await chip.innerText(), name)
      await tab(`[data-avoid=${color}]`)
      assert.ok(await page.getByRole('button', { name: t('avoidColor', { color: name }), exact: true, pressed: false }).isVisible())
    }
    await tab('[data-color=red]', true)
    const redMark = () => page.locator('[data-color=red] i').evaluate((dot) => getComputedStyle(dot, '::after').content)
    assert.equal(await redMark(), 'none')
    await press('Space') // red has no matching top
    assert.ok(await page.getByRole('button', { name: t('colorNames.red'), exact: true, pressed: true }).isVisible())
    assert.match(await redMark(), /✓/)
    await tab('[data-avoid=red]')
    await tab('[data-cmode=only]')
    await tab('[data-cmode=prefer]')
    await tab('#saleOnly')
    assert.ok(await page.getByRole('checkbox', { name: t('saleOnly'), checked: false }).isVisible())
    await tab('#occasion')
    await tab('#btnGo')
    await press('Enter')
    await focused('#resultTitle')
    assert.equal(await page.locator('#status').innerText(), await page.locator('#errorReason').innerText())
    await audit(page)
    await tab('[data-fix=prefer]')
    await press('Enter')
    await focused('#resultTitle')
    assert.equal(await page.getByRole('article').count(), 5)
    const stores = await page.locator('.store-group').count()
    assert.ok(stores > 0)
    assert.equal(await page.locator('.store-group article').count(), 5)
    assert.equal(await page.locator('#ordersNote').innerText(), stores === 1 ? t('ordersOne') : t('ordersMany', { n: stores }))
    assert.equal(await page.locator('[data-open-all], a.out').count(), 0)
    await audit(page)

    await tab('#result [data-act=like]')
    await press('Enter')
    assert.ok((await page.locator('#status').innerText()).includes(t('saved')))
    for (const action of ['another', 'dislike', 'simulate']) {
      const selector = `#result [data-act=${action}]`
      await tab(selector)
      await press('Enter')
      await focused(selector)
    }
    assert.ok((await page.locator('#status').innerText()).includes(t('swapTitle')))
    await tab('[data-act=reset]')
    await press('Enter')
    await focused('#resultTitle')
    for (const action of ['like', 'another', 'dislike', 'simulate']) await tab(`#result [data-act=${action}]`)
    await tab('a.ext')
    await tab('#sticky [data-act=like]')
    await press('Enter')
    await tab('#sticky [data-act=another]')
    await press('Enter')
    await focused('#sticky [data-act=another]')

    await page.reload()
    await tab('#btnSizes')
    await tab('#btnSaved')
    await press('Enter')
    await focused('[data-close]')
    await audit(page)
    await tab('[data-remove="1"]', true)
    assert.equal(await page.locator('[data-remove="1"]').getAttribute('aria-label'), t('removeLook', { n: t.number(2) }))
    await press('Enter')
    await focused('[data-remove="0"]')
    await press('Enter')
    await focused('[data-close]')
    await tab('[data-close]')
    await press('Escape')
    await focused('#btnSaved')
  })
}

test('Desktop guest can correct the budget without losing focus', { timeout: 30000 }, async (ctx) => {
  const page = await browser.newPage()
  ctx.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('dialog[open]').waitFor()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#btnSizes:focus')
  const tabTo = async (selector, key = 'Tab') => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press(key)
      if (await page.locator(`${selector}:focus`).count()) return
    }
    assert.fail(`Cannot reach ${selector} with ${key}`)
  }
  await tabTo('#budget')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await tabTo('#btnGo')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#resultTitle:focus')
  const budget = page.locator('#budget[aria-describedby=errorReason]')
  assert.equal(await budget.getAttribute('aria-invalid'), 'true')
  await tabTo('#budget', 'Shift+Tab')
  await page.keyboard.type('1000')
  await page.waitForSelector('.item .badge.warn')
  await page.waitForSelector('#budget:focus:not([aria-invalid]):not([aria-describedby])')
})

test('Adult size suggestions clear when switching to a kids profile', async (ctx) => {
  const page = await browser.newPage()
  ctx.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0])
  await page.fill('[name=body_chest]', '100')
  const suggestion = page.locator('[data-suggest=top]').first()
  const label = await suggestion.getAttribute('data-label')
  await suggestion.click()
  assert.equal(await page.inputValue('[name=size_top]'), label)
  await page.check('[name=department][value=kids]')
  assert.equal(await page.textContent('#sizeSuggest'), '')
  assert.equal(await page.inputValue('[name=size_top]'), '')
  await page.selectOption('[name=size_top]', '5-6Y')
  await page.click('#profileForm [type=submit]')
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('onme.v1')).profile)
  assert.deepEqual(Object.keys(profile).sort(), ['department', 'sizes'])
  assert.equal(profile.department, 'kids')
  assert.deepEqual(profile.sizes.top, { age: '5-6Y' })
})

test('Arabic suggestions keep the exact size label in left-to-right order', async (ctx) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } })
  ctx.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('dialog[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.click('[data-lang=ar]')
  await page.click('#btnSizes')
  await page.fill('[name=body_chest]', '100')
  const suggestion = page.locator('[data-suggest=top]').first()
  const label = await suggestion.getAttribute('data-label')
  assert.equal(await suggestion.textContent(), makeT('ar')('suggestUse', { size: label }))
  assert.equal(await suggestion.locator('bdi[dir=ltr]').textContent(), label)
  await suggestion.click()
  assert.equal(await page.inputValue('[name=size_top]'), label)
})

test('A suggested size and a manual size in another system save independently', async (ctx) => {
  const page = await browser.newPage()
  ctx.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.addInitScript(() => {
    const profile = { department: 'men', sizes: { top: { UK: 'UK 10' } } }
    localStorage.setItem('onme.v1', JSON.stringify({ profile }))
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.click('#btnSizes')
  await page.fill('[name=body_chest]', '100')
  const suggestion = page.locator('[data-suggest=top]').first()
  const label = await suggestion.getAttribute('data-label')
  await suggestion.click()
  const uk = page.locator('[name=size_top][data-system=UK]')
  assert.equal(await uk.inputValue(), 'UK 10')
  await uk.selectOption('')
  await uk.selectOption('UK 10')
  await page.click('#profileForm [type=submit]')
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('onme.v1')).profile)
  assert.deepEqual(profile.sizes.top, { letters: label, UK: 'UK 10' })
  assert.equal(profile.sizeFrom.top, label)
})
