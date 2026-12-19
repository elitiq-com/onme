// Picks the catalog the app runs on.
// catalog.feed.json is written by `npm run feeds:import` (real affiliate feeds, in CI)
// or `npm run feeds:sample` (synthetic sample feeds, local testing). It is never committed.
// If it is missing or covers no department fully, the mock catalog is used.
import mock from './catalog.json'
import { DEPARTMENTS } from '../outfit-engine/constants.js'

const found = import.meta.glob('./catalog.feed.json', { eager: true, import: 'default' })
const feed = found['./catalog.feed.json']

export const catalog =
  feed && Array.isArray(feed.departments) && feed.departments.length
    ? feed
    : { ...mock, source: 'mock', departments: DEPARTMENTS.filter((d) => mock.items.some((i) => i.department === d)) }
