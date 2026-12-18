import { describe, expect, it } from 'vitest'
import { DICTS, LANGS, makeT } from '../src/ui/i18n.js'
import { COLORS } from '../src/outfit-engine/index.js'

// Every key path of a dictionary, e.g. "err.BUDGET_TOO_LOW".
const paths = (o, prefix = '') =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? paths(v, `${prefix}${k}.`) : [`${prefix}${k}`]))

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o)

describe('UI languages', () => {
  it('offers Hebrew, English and Arabic with direction, locale and own name', () => {
    expect(Object.keys(LANGS).sort()).toEqual(['ar', 'en', 'he'])
    expect(LANGS.ar).toMatchObject({ dir: 'rtl', locale: 'ar-IL', name: 'العربية' })
    expect(LANGS.he.dir).toBe('rtl')
    expect(LANGS.en.dir).toBe('ltr')
    for (const l of Object.values(LANGS)) expect(l.name).toBeTruthy()
  })

  it('has a dictionary for every language', () => {
    expect(Object.keys(DICTS).sort()).toEqual(Object.keys(LANGS).sort())
  })

  it('all dictionaries have exactly the same keys', () => {
    const he = paths(DICTS.he).sort()
    for (const lang of ['en', 'ar']) {
      const keys = paths(DICTS[lang]).sort()
      expect(keys.filter((k) => !he.includes(k)), `${lang} has extra keys`).toEqual([])
      expect(he.filter((k) => !keys.includes(k)), `${lang} is missing keys`).toEqual([])
    }
  })

  it('has a non-empty string for every key, and the same {placeholders} as Hebrew', () => {
    for (const lang of ['en', 'ar'])
      for (const k of paths(DICTS.he)) {
        const v = get(DICTS[lang], k)
        expect(typeof v, `${lang}.${k}`).toBe('string')
        expect(v.trim(), `${lang}.${k}`).not.toBe('')
        expect(placeholders(v), `${lang}.${k} placeholders`).toEqual(placeholders(get(DICTS.he, k)))
      }
  })

  it('names every engine color in every language', () => {
    for (const lang of Object.keys(LANGS)) for (const c of COLORS) expect(makeT(lang)(`colorNames.${c}`)).not.toBe(`colorNames.${c}`)
  })

  it('fills placeholders in Arabic', () => {
    expect(makeT('ar')('reasons.SIZE_OUT_OF_STOCK', { size: 'M' })).toContain('M')
  })

  it('localizes counts and scores in Arabic while keeping catalog sizes exact', () => {
    const t = makeT('ar')
    expect(t('modeFull', { n: t.number(5) })).toContain('٥')
    expect(t('whyStores', { n: t.number(2) })).toContain('٢')
    expect(t('whyScore', { score: t.number(88), max: t.number(100) })).toContain('٨٨ من ١٠٠')
    expect(t('reasons.SIZE_OUT_OF_STOCK', { size: 'EU 44' })).toContain('EU 44')
  })

  it('formats ILS prices with the Arabic locale (ar-IL)', () => {
    const s = new Intl.NumberFormat(LANGS.ar.locale, { style: 'currency', currency: 'ILS' }).format(1234.5)
    expect(s).toContain('₪')
    expect(s).toMatch(/[0-9٠-٩]/)
  })
})
