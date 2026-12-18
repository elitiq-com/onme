import { beforeEach, describe, expect, it } from 'vitest'
import { load, save, normalizePrefs } from '../src/ui/storage.js'

// Minimal localStorage stand-in (the tests run in Node).
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
}

beforeEach(() => store.clear())

describe('avoided colors in the saved profile', () => {
  it('starts with none', () => {
    expect(load().prefs.avoidColors).toEqual([])
  })

  it('round-trips through localStorage', () => {
    const s = load()
    s.prefs.avoidColors = ['red', 'green']
    s.prefs.colors = ['black']
    save(s)
    const back = load()
    expect(back.prefs.avoidColors).toEqual(['red', 'green'])
    expect(back.prefs.colors).toEqual(['black'])
  })

  it('loads an older profile without the field as []', () => {
    store.set('onme.v1', JSON.stringify({ lang: 'en', profile: null, prefs: { budget: 700, colors: ['black'], colorMode: 'prefer', mode: 'basic', occasion: '' }, taste: {}, saved: [] }))
    const s = load()
    expect(s.prefs.avoidColors).toEqual([])
    expect(s.prefs.colors).toEqual(['black'])
    expect(s.prefs.budget).toBe(700)
  })

  it('never keeps a color both liked and avoided, and drops unknown ids', () => {
    const p = normalizePrefs({ colors: ['black', 'red', 'black'], avoidColors: ['red', 'not-a-color', 'red'] })
    expect(p.avoidColors).toEqual(['red'])
    expect(p.colors).toEqual(['black'])
  })

  it('survives a non-array value from a damaged profile', () => {
    expect(normalizePrefs({ colors: 'black', avoidColors: null })).toMatchObject({ colors: [], avoidColors: [] })
  })
})
