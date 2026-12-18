import { describe, expect, it } from 'vitest'
import { ITEM_CATEGORIES, MODES } from '../src/outfit-engine/index.js'
import { LANGS, makeT } from '../src/ui/i18n.js'

describe.each(Object.keys(LANGS))('UI strings (%s)', (lang) => {
  const t = makeT(lang)
  const text = (key, vars) => {
    // makeT returns the key itself for a missing string, so look the key up in the dictionary instead
    expect(typeof key.split('.').reduce((o, k) => o?.[k], t.d), key).toBe('string')
    const s = t(key, vars)
    expect(s, key).not.toMatch(/\{\w+\}/) // every placeholder was filled
    return s
  }

  it('names every item category, as a label and inside a sentence', () => {
    for (const c of ITEM_CATEGORIES) {
      text(`categories.${c}`)
      text(`categoriesOf.${c}`)
    }
  })

  it('names the pieces that have no saved size, for a profile that lacks only some sizes', () => {
    const s = text('whyUnverified', { list: 'Dress / jumpsuit, Shoes' })
    expect(s).toContain('Dress / jumpsuit, Shoes')
  })

  it('shows the real piece count, and explains a look with a dress or jumpsuit', () => {
    text('pieces')
    // a full look has 5 pieces, or 4 with a dress; a basic look has 3, or 2 with a dress
    for (const mode of Object.values(MODES)) {
      const note = text('onePieceNote', { n: mode.length - 1, m: mode.length })
      expect(note).toContain(String(mode.length - 1))
      expect(note).toContain(String(mode.length))
    }
  })
})
