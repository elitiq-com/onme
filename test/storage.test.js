import { beforeEach, describe, expect, it } from 'vitest'
import { load, save, clearProfile, normalizePrefs } from '../src/ui/storage.js'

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

it('clears sizes from older liked kids outfits on disk and after reload, preserving adult looks', () => {
  const state = load()
  state.profile = { department: 'kids', sizes: { top: '5-6Y', shoes: '30' } }
  const adult = { itemIds: ['shirt', 'boots'], sizes: ['M', '38'] }
  state.saved = [
    { itemIds: ['expired-top', 'expired-shoes'], sizes: ['5-6Y', '30'] },
    { itemIds: ['kids-tee', 'trainers'], sizes: [null, '30'] },
    adult,
  ]
  save(state)
  clearProfile(load(), [{ id: 'kids-tee', department: 'kids' }])
  expect(store.get('onme.v1')).not.toMatch(/5-6Y|"30"/)
  const restored = load()
  expect(restored.profile).toBeNull()
  expect(restored.saved.map((look) => look.sizes)).toEqual([[], [], ['M', '38']])
  expect(restored.saved[2]).toEqual(adult)
})
