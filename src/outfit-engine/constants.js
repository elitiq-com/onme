// Shared constants for the outfit engine. No DOM, no storage, no network.

/** Spec §04: basic = top, bottom, shoes. Full adds an outer layer and an accessory. */
export const CATEGORIES = ['top', 'bottom', 'shoes', 'outerwear', 'accessory']
export const MODES = { full: CATEGORIES, basic: CATEGORIES.slice(0, 3) }
/** Kids is one department for about ages 2–14, not split by gender. Baby and maternity are excluded (D34). */
export const DEPARTMENTS = ['men', 'women', 'kids']
export const FITS = ['slim', 'regular', 'relaxed']
export const STYLES = ['casual', 'business', 'sport', 'evening', 'minimal']

/** Normalized color names. Order is the order shown in the UI. */
export const COLORS = ['black', 'white', 'grey', 'beige', 'navy', 'blue', 'brown', 'olive', 'green', 'burgundy', 'pink', 'red']
export const NEUTRALS = new Set(['black', 'white', 'grey', 'beige', 'navy', 'brown'])

/** Spec §04 step 4: points out of 100. Missing signals are redistributed. */
export const WEIGHTS = { colors: 30, harmony: 20, fit: 20, occasion: 10, savings: 10, shipments: 5, history: 5 }

/** Spec §04 step 2. */
export const MAX_CANDIDATES_PER_CATEGORY = 30
export const BEAM_WIDTH = 100

/** One-size items (accessories) use this size key. */
export const ONE_SIZE = 'ONE'

export const ERRORS = {
  INVALID_BUDGET: 'INVALID_BUDGET',
  EMPTY_CATEGORY: 'EMPTY_CATEGORY',
  COLOR_NO_MATCH: 'COLOR_NO_MATCH',
  COLOR_AVOIDED: 'COLOR_AVOIDED',
  SIZE_UNAVAILABLE: 'SIZE_UNAVAILABLE',
  BUDGET_TOO_LOW: 'BUDGET_TOO_LOW',
}

export const SWAP_REASONS = {
  SIZE_OUT_OF_STOCK: 'SIZE_OUT_OF_STOCK',
  ITEM_REMOVED: 'ITEM_REMOVED',
  PRICE_INCREASE: 'PRICE_INCREASE',
}
