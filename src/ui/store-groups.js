// Groups a look by store. Pure: no DOM, no network, so it is unit-tested.
// The look is bought in one separate order per store, each with its own shipping (D10).
import { clickId as defaultClickId, trackedLink } from './links.js'

/**
 * @param outfit   { items: [{ item, ... }], stores: [{ merchantId, itemsMinor, shippingMinor }], key }
 *                 (stores come from the engine's costOf(), so totals match the look total)
 * @param merchantsById  { [id]: { name, ... } }
 * @param opts     { isFeed, clickId }  Links exist only in feed mode (D15) and only when trackedLink() gives one.
 *                 Every link gets its own fresh click id (D32).
 * @returns [{ merchantId, name, entries, itemsMinor, shippingMinor, totalMinor, links: [{ itemId, href }] }]
 */
export function groupByStore(outfit, merchantsById, { isFeed = false, clickId = defaultClickId } = {}) {
  return outfit.stores.map((s) => {
    const entries = outfit.items.filter((e) => e.item.merchantId === s.merchantId)
    const links = isFeed
      ? entries.flatMap((e) => {
          const href = trackedLink(e.item, clickId(outfit.key))
          return href ? [{ itemId: e.item.id, href }] : []
        })
      : []
    return {
      merchantId: s.merchantId,
      name: merchantsById[s.merchantId]?.name ?? s.merchantId,
      entries,
      itemsMinor: s.itemsMinor,
      shippingMinor: s.shippingMinor,
      totalMinor: s.itemsMinor + s.shippingMinor,
      links,
    }
  })
}
