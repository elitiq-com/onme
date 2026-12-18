import { describe, expect, it } from 'vitest'
import { minimiseProfile, save, load } from '../src/ui/storage.js'
import { compareSizes } from '../src/ui/sizes.js'
import { makeT } from '../src/ui/i18n.js'
import { DEPARTMENTS } from '../src/outfit-engine/index.js'

describe('kids profile data minimisation (D33)', () => {
  const filled = {
    department: 'kids',
    sizes: { top: '5-6Y', bottom: '5-6Y', outerwear: '7-8Y', shoes: '30', extra: 'x' },
    fit: 'slim',
    body: { height: '115', weight: '20' },
    name: 'should not be kept',
    savedAt: '2026-12-18T10:00:00.000Z',
  }

  it('keeps only the department and the size labels', () => {
    expect(minimiseProfile(filled)).toEqual({
      department: 'kids',
      sizes: { top: '5-6Y', bottom: '5-6Y', outerwear: '7-8Y', shoes: '30' },
      savedAt: '2026-12-18T10:00:00.000Z',
    })
    expect(minimiseProfile({ department: 'kids', sizes: {}, fit: '', body: {}, skipped: true })).toEqual({ department: 'kids', sizes: {}, skipped: true })
  })

  it('leaves adult profiles as they are', () => {
    const adult = { department: 'women', sizes: { top: 'M' }, fit: 'regular', body: { height: '170' } }
    expect(minimiseProfile(adult)).toBe(adult)
    expect(minimiseProfile(null)).toBeNull()
  })

  it('nothing but size labels reaches storage for a kids profile, and delete still works', () => {
    // Node has no working localStorage, so storage uses its in-memory fallback: the same data it would write.
    const state = { lang: 'en', profile: filled, prefs: {}, taste: {}, saved: [] }
    save(state)
    expect(load().profile).toEqual(minimiseProfile(filled))
    expect(JSON.stringify(load())).not.toMatch(/height|weight|slim|should not be kept/)
    save({ ...state, profile: null })
    expect(load().profile).toBeNull()
  })

  it('has Hebrew and English strings for the kids department and its privacy note', () => {
    for (const lang of ['he', 'en']) {
      const t = makeT(lang)
      for (const d of DEPARTMENTS) expect(t(d)).not.toBe(d)
      expect(t('kidsNote')).not.toBe('kidsNote')
    }
  })
})

describe('size order in the profile form', () => {
  it('orders age labels by age, not as text', () => {
    expect(['13-14Y', '2-3Y', '9-10Y', '4-5Y', '11-12Y', '7Y'].sort(compareSizes)).toEqual(['2-3Y', '4-5Y', '7Y', '9-10Y', '11-12Y', '13-14Y'])
  })
  it('keeps letters in size order and numbers in numeric order, other systems after them', () => {
    expect(['XL', 'S', 'XXL', 'M', 'XS', 'L'].sort(compareSizes)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL'])
    expect(['38', '24', '30', '9', '42.5'].sort(compareSizes)).toEqual(['9', '24', '30', '38', '42.5'])
    expect(['UK 12', '28', 'UK 10', '30', 'US 2', 'UK 9'].sort(compareSizes)).toEqual(['28', '30', 'UK 9', 'UK 10', 'UK 12', 'US 2'])
  })
})
