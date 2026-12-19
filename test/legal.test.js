import { describe, expect, it } from 'vitest'
import { LANGS, makeT } from '../src/ui/i18n.js'
import { LEGAL_PAGES, legalLinksHtml, legalPageFromHash, legalPageHtml } from '../src/ui/legal.js'

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

describe('legal page addresses', () => {
  it('maps a hash to a page, and anything else to the app', () => {
    expect(legalPageFromHash('#terms')).toBe('terms')
    expect(legalPageFromHash('#/privacy')).toBe('privacy')
    expect(legalPageFromHash('#commission')).toBe('commission')
    for (const h of ['', '#', '#other', '#terms/x', undefined, null, '#__proto__']) expect(legalPageFromHash(h)).toBeNull()
  })
})

describe.each(Object.keys(LANGS))('legal pages (%s)', (lang) => {
  const t = makeT(lang)
  const textOf = (page) => legalPageHtml(t, page, esc).replace(/<[^>]+>/g, ' ')

  it('has a title, link text and at least three sections for every page', () => {
    for (const page of LEGAL_PAGES) {
      expect(typeof t.d.legal[page], page).toBe('string')
      const { title, sections } = t.d.legal.pages[page]
      expect(title.length).toBeGreaterThan(0)
      expect(sections.length).toBeGreaterThanOrEqual(3)
      for (const s of sections) {
        expect(s.h.length).toBeGreaterThan(0)
        expect(s.p.length).toBeGreaterThan(0)
        for (const p of s.p) expect(p).not.toMatch(/\{\w+\}/)
      }
      expect(legalPageHtml(t, page, esc)).toMatch(/^<h1 id="legalTitle" tabindex="-1">/)
    }
    for (const key of ['legal.back', 'legal.nav']) expect(typeof key.split('.').reduce((o, k) => o?.[k], t.d), key).toBe('string')
  })

  it('links the footer to all three pages', () => {
    const html = legalLinksHtml(t, esc)
    for (const page of LEGAL_PAGES) expect(html).toContain(`href="#${page}"`)
  })

  it('escapes the text it shows', () => {
    const fake = { d: { legal: { pages: { terms: { title: '<b>x</b>', sections: [{ h: 'a&b', p: ['<i>'] }] } } } } }
    const html = legalPageHtml(fake, 'terms', esc)
    expect(html).not.toContain('<b>')
    expect(html).toContain('a&amp;b')
  })

  it('discloses third-party photo requests even without a store click', () => {
    const privacy = textOf('privacy')
    const disclosure = {
      he: /תמונות מוצרים.*חנות או מרשת השותפים.*גם בלי ללחוץ.*כתובת ה-IP.*פרטים על הדפדפן/,
      en: /product photos.*store or its affiliate network.*even if you never click.*IP address.*browser details/,
      ar: /صور المنتجات.*المتجر أو شبكة التسويق بالعمولة.*حتى لو لم تنقر.*عنوان IP.*تفاصيل عن متصفحك/,
    }
    expect(privacy).toMatch(disclosure[lang])
    expect(privacy).not.toMatch(/אינה מבצעת בקשות רשת|makes no network requests|لا يرسل طلبات عبر الشبكة/)
  })

  it('covers what the issue asks the pages to say', () => {
    const he = lang === 'he'
    // terms: prices and stock as of the feed time, the purchase happens at the store
    expect(textOf('terms')).toMatch(lang === 'ar' ? /وقت استلام بيانات المنتجات/ : he ? /לזמן שבו התקבל פיד/ : /as of the time the store’s product feed was received/)
    expect(textOf('terms')).toMatch(lang === 'ar' ? /الشراء والدفع.*المتجر الذي يبيع/ : he ? /הרכישה, התשלום.*החנות שמוכרת/ : /between you and the store that sells it/)
    // privacy: measurements stay in the browser, no account
    expect(textOf('privacy')).toMatch(lang === 'ar' ? /في متصفحك فقط/ : he ? /רק בדפדפן שלכם/ : /only in your browser/)
    expect(textOf('privacy')).toMatch(lang === 'ar' ? /لا يتطلب.*التسجيل/ : he ? /אינה דורשת הרשמה/ : /no sign-up/)
    // commission: affiliate links earn a commission, which does not raise the price
    expect(textOf('commission')).toMatch(lang === 'ar' ? /عمولة/ : he ? /עמלה/ : /commission/)
    expect(textOf('commission')).toMatch(lang === 'ar' ? /لا يزيد السعر/ : he ? /אינו גבוה יותר/ : /not higher/)
  })
})
