import './styles.css'
import { catalog } from './data/index.js'
import sizeCharts from './data/size-charts.json'
import { clickId, trackedLink } from './ui/links.js'
import { groupByStore } from './ui/store-groups.js'
import { buildOutfit, revalidateOutfit, nextLook, costOf, savingOf, isSuggestedSize, suggestionsFor, COLORS, STYLES, FITS, DEPARTMENTS, ONE_PIECE, SIZED_CATEGORIES } from './outfit-engine/index.js'
import { LANGS, makeT } from './ui/i18n.js'
import { pricesAsOf, formatAsOf, registerWorker } from './ui/pwa.js'
import { load, save, clearProfile, minimiseProfile } from './ui/storage.js'
import { compareSizes } from './ui/sizes.js'
import { savedLabels, sizeSystem } from './outfit-engine/sizes.js'

const HEX = {
  black: '#202125', white: '#fdfdfa', grey: '#8a8b90', beige: '#dcc39e', navy: '#233451', blue: '#4f79b8',
  brown: '#7a5642', olive: '#76764f', green: '#3f7d55', burgundy: '#7d2c3c', pink: '#ecbccb', red: '#c23a32',
}
const BODY_FIELDS = ['height', 'weight', 'chest', 'waist', 'hips', 'inseam', 'foot']
const merchantsById = Object.fromEntries(catalog.merchants.map((m) => [m.id, m]))
const isFeed = catalog.source === 'affiliate-feed' || catalog.source === 'sample-feed'
const deptOk = (d) => catalog.departments.includes(d)

const state = load()
if (!LANGS[state.lang]) state.lang = 'he'
let t = makeT(state.lang)
let current = null // outfit on screen
let ranked = []
let shownKeys = new Set()
let error = null
let notice = null // { type: 'rebuilt', category, size }
let stockOverride = {} // simulated stock changes, this tab only
let started = false
let offline = typeof navigator !== 'undefined' && navigator.onLine === false
let applyUpdate = null // set when a new deploy is waiting

const $ = (sel, root = document) => root.querySelector(sel)
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const money = (minor) => new Intl.NumberFormat(LANGS[state.lang].locale, { style: 'currency', currency: 'ILS', minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(minor / 100)
// Catalog items carry only `name` (English) and `nameHe`; Arabic shows the English name (D42).
const itemName = (i) => (state.lang === 'he' ? i.nameHe || i.name : i.name)
// Keep English names and catalog sizes in reading order within Arabic text.
const catalogHtml = (value) => (state.lang === 'ar' ? `<bdi dir="ltr">${esc(value)}</bdi>` : esc(value))
const itemHtml = (i) => catalogHtml(itemName(i))
const colorList = (cs) => cs.map((c) => t(`colorNames.${c}`)).join(state.lang === 'ar' ? '، ' : ', ')
const catName = (c) => t(`categories.${c}`)

// ───────────────────────── engine input ─────────────────────────

function engineInput() {
  const p = state.profile || { department: catalog.departments[0], sizes: {} }
  return {
    catalog,
    profile: { department: p.department, sizes: p.sizes || {}, fit: p.fit || null },
    prefs: {
      budgetMinor: Math.round(Number(state.prefs.budget) * 100),
      colors: state.prefs.colors,
      forbiddenColors: state.prefs.avoidColors,
      colorMode: state.prefs.colorMode,
      saleOnly: state.prefs.saleOnly,
      mode: state.prefs.mode,
      occasion: state.prefs.occasion || null,
    },
    stockOverride,
    taste: state.taste,
  }
}

function compute({ focusResult = false } = {}) {
  clearTimeout(debounce)
  started = true
  notice = null
  const r = buildOutfit(engineInput())
  if (r.ok) {
    current = r.outfit
    ranked = r.ranked
    shownKeys = new Set([current.key])
    error = null
  } else {
    current = null
    ranked = []
    error = r.error
  }
  renderResult(focusResult)
}

let debounce
function recomputeSoon() {
  if (!started) return
  clearTimeout(debounce)
  debounce = setTimeout(() => compute(), 250)
}

// ───────────────────────── shell ─────────────────────────

function renderShell() {
  const L = LANGS[state.lang]
  document.documentElement.lang = state.lang
  document.documentElement.dir = L.dir
  document.title = `ONME · ${t('heroTitle')}`
  $('#app').innerHTML = `
    <div id="pwaStatus"></div>
    <header class="top">
      <div>
        <div class="logo">ONME<span aria-hidden="true">.</span></div>
        <div class="profile-chip" id="profileChip"></div>
      </div>
      <nav aria-label="ONME">
        <button type="button" id="btnSizes">${esc(t('mySizes'))}</button>
        <button type="button" id="btnSaved">♡ ${esc(t('saved'))} <span id="savedCount"></span></button>
        <span class="langs" role="group" aria-label="Language / שפה / اللغة">
          ${Object.entries(LANGS).map(([code, l]) => `<button type="button" class="lang-btn" data-lang="${code}" lang="${code}" aria-pressed="${code === state.lang}">${esc(l.name)}</button>`).join('')}
        </span>
      </nav>
    </header>
    <main>
      <div class="layout">
        <section class="card prefs" aria-labelledby="hero">
          <small style="letter-spacing:.2em">ONME / MVP</small>
          <h1 id="hero">${esc(t('heroTitle'))}</h1>
          <p class="muted" style="margin:0">${esc(t('heroSub'))}</p>

          <div class="field">
            <label for="budget">${esc(t('budget'))}</label>
            <div class="budget-row"><input id="budget" type="number" inputmode="decimal" min="1" max="99999" step="1" value="${esc(state.prefs.budget)}" /></div>
            <input id="slider" type="range" min="100" max="3000" step="10" value="${esc(Math.min(3000, state.prefs.budget))}" aria-label="${esc(t('budget'))}" />
          </div>

          <div class="field">
            <span class="label" id="lblMode">${esc(t('look'))}</span>
            <div class="seg" role="group" aria-labelledby="lblMode">
              <button type="button" data-mode="full">${esc(t('modeFull', { n: t.number(5) }))}</button>
              <button type="button" data-mode="basic">${esc(t('modeBasic', { n: t.number(3) }))}</button>
            </div>
          </div>

          <div class="field">
            <span class="label" id="lblColors">${esc(t('colors'))} <small>· ${esc(t('colorsHint'))}</small></span>
            <div class="chips" role="group" aria-labelledby="lblColors">
              ${COLORS.map(
                (c) => `<span class="chip-pair"><button type="button" class="chip" data-color="${c}"><i aria-hidden="true" style="background:${HEX[c]}"></i><span class="cname">${esc(t(`colorNames.${c}`))}</span><span class="visually-hidden" data-avoided-state></span></button><button type="button" class="avoid" data-avoid="${c}" title="${esc(t('avoidColor', { color: t(`colorNames.${c}`) }))}" aria-label="${esc(t('avoidColor', { color: t(`colorNames.${c}`) }))}">⊘</button></span>`,
              ).join('')}
            </div>
            <p class="hint" id="avoidHint"><small>${esc(t('avoidHint'))}</small></p>
          </div>

          <div class="field">
            <span class="label" id="lblCMode">${esc(t('colorMode'))}</span>
            <div class="seg" role="group" aria-labelledby="lblCMode">
              <button type="button" data-cmode="only">${esc(t('colorOnly'))}</button>
              <button type="button" data-cmode="prefer">${esc(t('colorPrefer'))}</button>
            </div>
          </div>

          <div class="field">
            <label><input id="saleOnly" type="checkbox" /> ${esc(t('saleOnly'))}</label>
          </div>

          <div class="field">
            <label for="occasion">${esc(t('occasion'))}</label>
            <select id="occasion">
              <option value="">${esc(t('occasionAny'))}</option>
              ${STYLES.map((s) => `<option value="${s}" ${state.prefs.occasion === s ? 'selected' : ''}>${esc(t(`styles.${s}`))}</option>`).join('')}
            </select>
          </div>

          <button type="button" class="lime cta" id="btnGo">${esc(t('dressMe'))}</button>
        </section>

        <section class="card result" id="result" aria-labelledby="resultTitle"></section>
      </div>

      <section class="card manual" aria-labelledby="manualTitle">
        <div>
          <h2 id="manualTitle" style="font-size:18px">${esc(t('manualTitle'))}</h2>
          <small>${esc(t('manualText'))}</small>
        </div>
        <a class="ext" href="https://www.zara.com/il/he/" target="_blank" rel="noopener noreferrer">${esc(t('zara'))}</a>
      </section>
    </main>
    <footer><p>${esc(dataLine())}${isFeed ? ' ' + esc(t('commission')) : ' ' + esc(t('disclosure'))}</p><p lang="en" dir="ltr">Catalog ${esc(catalog.version)} · ${catalog.items.length} items · ${catalog.merchants.length} ${isFeed ? 'stores' : 'mock stores'}</p></footer>
    <div id="status" role="status" class="visually-hidden"></div>
    <div class="sticky" id="sticky" aria-hidden="true"></div>
  `
  wireShell()
  renderPwaStatus()
  syncPrefs()
  renderProfileChip()
  renderResult()
}

function renderPwaStatus() {
  const el = $('#pwaStatus')
  if (!el) return
  const asOf = formatAsOf(pricesAsOf(catalog), LANGS[state.lang].locale)
  el.innerHTML =
    (offline ? `<div class="banner" role="status">${esc(t('offlineBanner', { time: asOf }))}</div>` : '') +
    (applyUpdate ? `<div class="banner update" role="status"><span>${esc(t('updateReady'))}</span> <button type="button" id="btnUpdate">${esc(t('updateReload'))}</button></div>` : '')
  const b = $('#btnUpdate')
  if (b) b.onclick = () => applyUpdate()
}

function wireShell() {
  $('#btnSizes').onclick = openProfile
  $('#btnSaved').onclick = openSaved
  for (const b of document.querySelectorAll('[data-lang]'))
    b.onclick = () => {
      if (b.dataset.lang === state.lang) return
      state.lang = b.dataset.lang
      t = makeT(state.lang)
      save(state)
      renderShell()
      $(`[data-lang="${state.lang}"]`).focus()
    }
  const budget = $('#budget')
  budget.oninput = () => {
    state.prefs.budget = budget.value === '' ? '' : Number(budget.value)
    $('#slider').value = Math.min(3000, Number(budget.value) || 0)
    save(state)
    recomputeSoon()
  }
  $('#slider').oninput = (e) => {
    state.prefs.budget = Number(e.target.value)
    budget.value = e.target.value
    save(state)
    recomputeSoon()
  }
  for (const b of document.querySelectorAll('[data-mode]'))
    b.onclick = () => {
      state.prefs.mode = b.dataset.mode
      save(state)
      syncPrefs()
      recomputeSoon()
    }
  for (const b of document.querySelectorAll('[data-cmode]'))
    b.onclick = () => {
      state.prefs.colorMode = b.dataset.cmode
      save(state)
      syncPrefs()
      recomputeSoon()
    }
  for (const b of document.querySelectorAll('[data-color]'))
    b.onclick = () => {
      const c = b.dataset.color
      const cs = state.prefs.colors
      state.prefs.colors = cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]
      // A color is never both liked and avoided (D33): liking it lifts the avoidance.
      state.prefs.avoidColors = state.prefs.avoidColors.filter((x) => x !== c || !state.prefs.colors.includes(c))
      save(state)
      syncPrefs()
      recomputeSoon()
    }
  for (const b of document.querySelectorAll('[data-avoid]'))
    b.onclick = () => {
      const c = b.dataset.avoid
      const av = state.prefs.avoidColors
      state.prefs.avoidColors = av.includes(c) ? av.filter((x) => x !== c) : [...av, c]
      if (state.prefs.avoidColors.includes(c)) state.prefs.colors = state.prefs.colors.filter((x) => x !== c)
      save(state)
      syncPrefs()
      recomputeSoon()
    }
  $('#saleOnly').onchange = (e) => {
    state.prefs.saleOnly = e.target.checked
    save(state)
    if (started) compute()
  }
  $('#occasion').onchange = (e) => {
    state.prefs.occasion = e.target.value
    save(state)
    recomputeSoon()
  }
  $('#btnGo').onclick = () => compute({ focusResult: true })
}

/** Update toggle states in place so focus is never lost. */
function syncPrefs() {
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.prefs.mode))
  for (const b of document.querySelectorAll('[data-cmode]')) b.setAttribute('aria-pressed', String(b.dataset.cmode === state.prefs.colorMode))
  for (const b of document.querySelectorAll('[data-color]')) {
    const avoided = state.prefs.avoidColors.includes(b.dataset.color)
    b.setAttribute('aria-pressed', String(state.prefs.colors.includes(b.dataset.color)))
    b.classList.toggle('avoided', avoided)
    b.querySelector('[data-avoided-state]').textContent = avoided ? ` (${t('avoidedState')})` : ''
  }
  for (const b of document.querySelectorAll('[data-avoid]')) b.setAttribute('aria-pressed', String(state.prefs.avoidColors.includes(b.dataset.avoid)))
  $('#saleOnly').checked = state.prefs.saleOnly === true
  $('#savedCount').textContent = state.saved.length ? `(${t.number(state.saved.length)})` : ''
}

function renderProfileChip() {
  const p = state.profile
  const el = $('#profileChip')
  if (!p) return (el.textContent = '')
  const sizes = SIZED_CATEGORIES.flatMap((c) => savedLabels(p.sizes?.[c]))
  el.innerHTML = t('profileSummary', { dept: esc(t(p.department)), sizes: sizes.length ? sizes.map(catalogHtml).join(' · ') : esc(t('guest')) })
}

// ───────────────────────── result ─────────────────────────

function dataLine() {
  if (catalog.source === 'mock') return t('dataMock')
  if (catalog.source === 'sample-feed') return t('dataSample')
  const date = new Date(catalog.oldestCheckedAt).toLocaleString(LANGS[state.lang].locale, { dateStyle: 'medium', timeStyle: 'short' })
  return t('dataFeed', { stores: catalog.merchants.map((m) => m.name).join(', '), date })
}
const isStale = () => isFeed && Date.now() - new Date(catalog.oldestCheckedAt).getTime() > 48 * 3600 * 1000

function pic(item) {
  if (/^https:\/\//.test(item.image))
    return `<img class="photo" loading="lazy" referrerpolicy="no-referrer" src="${esc(item.image)}" alt="${esc(itemName(item))}"
      data-ph="images/placeholders/${esc(item.category)}.svg" data-ink="${HEX[item.colors[0]]}">`
  const src = esc(item.image)
  return `<span class="ph-wrap"><span class="ph" aria-hidden="true"
    style="background:${HEX[item.colors[0]]};-webkit-mask-image:url('${src}');mask-image:url('${src}')"></span></span>`
}

function renderResult(focusResult = false) {
  // A previous save confirmation can cover the focused action after a swap.
  document.querySelectorAll('.toast').forEach((el) => el.remove())
  const el = $('#result')
  const sticky = $('#sticky')
  const active = document.activeElement
  const container = active.closest('#result, #sticky')
  const action = active.dataset.act
  // A previous save notification can cover the focused action after regrouping.
  document.querySelectorAll('.toast').forEach((toast) => toast.remove())
  drawResult(el, sticky)
  const budget = $('#budget')
  if (started && error?.code === 'INVALID_BUDGET') {
    budget.setAttribute('aria-invalid', 'true')
    budget.setAttribute('aria-describedby', 'errorReason')
  } else {
    budget.removeAttribute('aria-invalid')
    budget.removeAttribute('aria-describedby')
  }
  if (!started) return

  // Keep the keyboard in the same action row across replacements. When the
  // action disappears (e.g. an error was fixed), start at the new heading.
  const title = $('#resultTitle')
  const replacement = action && container?.querySelector(`[data-act="${action}"]:enabled`)
  if (focusResult || (container && !replacement)) {
    title.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'start' })
  } else {
    replacement?.focus()
  }

  // Announce a short update instead of reading every card on each input.
  const message = error ? $('#errorReason').textContent : [
    $('.price', el).textContent,
    ...Array.from(el.querySelectorAll('.notice'), (n) => n.textContent),
  ].join(' · ')
  $('#status').textContent = document.activeElement === title ? message : `${title.textContent}. ${message}`
}

function drawResult(el, sticky) {
  sticky.classList.remove('on')
  sticky.replaceChildren()
  if (!started) {
    el.innerHTML = `<h2 id="resultTitle" class="visually-hidden">${esc(t('resultTitle'))}</h2><div class="placeholder-msg"><div><div style="font-size:40px">✧</div>${esc(t('heroSub'))}</div></div>`
    return
  }
  if (error) return renderError(el)
  const o = current
  const swappedIds = new Set(o.swaps.map((s) => s.to.id))
  const storeLines = o.stores
    .map((s) => `<span>${esc(t('shipping'))} · ${esc(merchantsById[s.merchantId].name)}</span><span>${s.shippingMinor ? money(s.shippingMinor) : esc(t('free'))}</span>`)
    .join('')
  const why = []
  if (o.colorsCovered.length) why.push(t('whyColors', { list: colorList(o.colorsCovered) }))
  if (o.colorsMissing.length) why.push(t('whyMissing', { list: colorList(o.colorsMissing) }))
  why.push(o.stores.length === 1 ? t('whyOneStore') : t('whyStores', { n: t.number(o.stores.length) }))
  // Name the pieces without a saved size: a profile can lack just one (for example the dress size).
  const unverified = o.items.filter((x) => !x.sizeVerified)
  if (unverified.length) why.push(t('whyUnverified', { list: unverified.map((x) => catName(x.category)).join(state.lang === 'ar' ? '، ' : ', ') }))
  why.push(t('whyScore', { score: t.number(Math.round(o.score)), max: t.number(100) }))
  const shoe = o.items.find((x) => x.category === 'shoes')
  const groups = groupByStore(o, merchantsById, { isFeed })
  const renderGroup = (g, gi) => {
    const links = Object.fromEntries(g.links.map((l) => [l.itemId, l.href]))
    return `<section class="store-group" aria-labelledby="store-${gi}">
      <h3 id="store-${gi}">${esc(g.name)}</h3>
      <div class="items">${g.entries.map((e) => renderItem(e, links[e.item.id])).join('')}</div>
      <div class="summary store-sum">
        <span>${esc(t('itemsTotal'))}</span><span>${money(g.itemsMinor)}</span>
        <span>${esc(t('shipping'))}</span><span>${g.shippingMinor ? money(g.shippingMinor) : esc(t('free'))}</span>
        <span class="tot">${esc(t('storeTotal', { store: g.name }))}</span><span class="tot">${money(g.totalMinor)}</span>
      </div>
      ${g.links.length > 1 ? `<div class="open-all"><button type="button" data-open-all="${esc(g.merchantId)}">${esc(t('openAll', { store: g.name }))} ↗</button><small>${esc(t('openAllHint'))}</small></div>` : ''}
    </section>`
  }
  const renderItem = ({ item, size, sizeVerified, category }, href) => {
    const saving = savingOf(item)
    const sz = size === 'ONE' ? esc(t('oneSize')) : `${esc(t('size'))} ${catalogHtml(size)}`
    return `<article class="item ${swappedIds.has(item.id) ? 'swapped' : ''}">
            <div class="pic">${pic(item)}<span class="tag">${esc(isFeed ? merchantsById[item.merchantId].name : t('mockStore'))}</span></div>
            <div class="body">
              <div class="cat">${esc(catName(category))}</div>
              <div class="name" id="item-${category}">${itemHtml(item)}</div>
              <div class="meta">${esc(colorList(item.colors))} · ${esc(merchantsById[item.merchantId].name)}</div>
              <div class="row">
                ${sizeVerified ? `<span class="badge">${sz}</span>` : `<span class="badge warn">${esc(t('sizeUnverified'))}</span>`}
                <b>${money(item.priceMinor)}</b>
              </div>
              ${sizeVerified && isSuggestedSize(sizeCharts, state.profile, item, size) ? `<small class="from-body">${esc(t('sizeFromBody'))}</small>` : ''}
              ${saving > 0 ? `<small><span class="visually-hidden">${esc(t('originalPrice'))} </span><s>${money(item.originalPriceMinor)}</s> · ${esc(t('saving', { amount: money(saving) }))}</small>` : ''}
              ${item.priceVaries ? `<small>${esc(t('priceVaries'))}</small>` : ''}
              ${href ? `<a class="out" aria-describedby="item-${category}" data-out="${esc(item.id)}" href="${esc(href)}" target="_blank" rel="noopener noreferrer sponsored">${esc(t('viewAt', { store: merchantsById[item.merchantId].name }))}</a>` : ''}
            </div>
          </article>`
  }

  el.innerHTML = `
    <div class="result-head">
      <h2 id="resultTitle" tabindex="-1">${esc(t('resultTitle'))} · ${t.number(o.items.length)} ${esc(t('pieces'))}</h2>
      <span class="price">${money(o.totalMinor)}</span>
    </div>
    <small>${esc(t('left'))}: <b>${money(o.remainingMinor)}</b></small>
    ${o.items.some((x) => x.category === ONE_PIECE) ? `<p class="datanote">${esc(t('onePieceNote', { n: t.number(o.items.length), m: t.number(o.items.length + 1) }))}</p>` : ''}
    ${isFeed ? `<p class="datanote">${esc(dataLine())}${isStale() ? ' ' + esc(t('dataStale', { hours: t.number(48) })) : ''}</p>` : ''}
    ${notice?.type === 'rebuilt' ? `<div class="notice">${esc(t('rebuilt', { category: t(`categoriesOf.${notice.category}`), size: notice.size ?? '' }))}</div>` : ''}
    ${
      o.swaps.length
        ? `<div class="notice"><b>⇄ ${esc(t('swapTitle'))}</b><ul>${o.swaps
            .map(
              (s) =>
                `<li>${esc(catName(s.category))}: ${t('swapLine', { from: itemHtml(s.from), to: itemHtml(s.to), reason: esc(t(`reasons.${s.reason}`, { size: s.size ?? '' })) })}</li>`,
            )
            .join('')}</ul></div>`
        : ''
    }
    <p class="datanote orders" id="ordersNote">${esc(groups.length === 1 ? t('ordersOne') : t('ordersMany', { n: t.number(groups.length) }))}</p>
    ${groups.map(renderGroup).join('')}
    <div class="summary" role="group" aria-label="${esc(t('total'))}">
      <span>${esc(t('itemsTotal'))}</span><span>${money(o.itemsMinor)}</span>
      ${storeLines}
      <span class="tot">${esc(t('total'))}</span><span class="tot">${money(o.totalMinor)}</span>
      <span class="tot muted" style="font-size:15px;font-weight:400">${esc(t('left'))}</span><span class="tot" style="font-size:15px">${money(o.remainingMinor)}</span>
    </div>
    ${isFeed ? `<p class="datanote">${esc(t('commission'))}</p>` : ''}
    <div class="why"><b>${esc(t('why'))}</b><ul>${why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>
    <div class="actions-row">
      <button type="button" class="lime" data-act="like">♡ ${esc(t('like'))}</button>
      <button type="button" class="primary" data-act="another">↻ ${esc(t('another'))}</button>
      <button type="button" data-act="dislike">${esc(t('dislike'))}</button>
    </div>
    <div class="actions-row">
      <button type="button" class="sim ghost" data-act="simulate">${esc(t('simulate'))} ${esc(shoe?.size ?? '')} ${isFeed ? esc(t('simDemo')) : ''}</button>
      <button type="button" class="sim ghost" data-act="reset" ${Object.keys(stockOverride).length ? '' : 'disabled'}>${esc(t('resetStock'))}</button>
    </div>
  `
  sticky.innerHTML = `<div class="t">${money(o.totalMinor)}<small>${esc(t('left'))} ${money(o.remainingMinor)}</small></div>
    <div style="display:flex;gap:6px"><button type="button" class="lime" data-act="like" aria-label="${esc(t('like'))}">♡</button><button type="button" class="primary" data-act="another">↻ ${esc(t('another'))}</button></div>`
  sticky.classList.add('on')
  sticky.removeAttribute('aria-hidden')
  for (const b of document.querySelectorAll('[data-act]')) b.onclick = () => act(b.dataset.act)
  // A fresh click id for every exit to a store (spec: money path).
  for (const a of el.querySelectorAll('a.out'))
    a.onclick = () => {
      const item = o.items.find((x) => x.item.id === a.dataset.out)?.item
      const href = item && trackedLink(item, clickId(o.key))
      if (href) a.href = href
    }
  // One action per store: every tab gets its own click id and opens inside this click, so the
  // browser treats it as user-initiated. It may still block the later tabs (hint shown; item links stay).
  for (const b of el.querySelectorAll('[data-open-all]'))
    b.onclick = () => {
      const g = groupByStore(o, merchantsById, { isFeed }).find((x) => x.merchantId === b.dataset.openAll)
      for (const l of g?.links || []) window.open(l.href, '_blank', 'noopener,noreferrer')
    }
}

function renderError(el) {
  const e = error
  const vars = {
    category: t(`categoriesOf.${e.category}`),
    colors: colorList(e.colors || []),
    size: e.size ?? '',
    inColors: e.availableInOtherColors ? t('err.SIZE_UNAVAILABLE_COLORS') : '',
    cheapest: e.cheapestMinor != null ? money(e.cheapestMinor) : '',
    gap: e.gapMinor != null ? money(e.gapMinor) : '',
  }
  const fixes = []
  if (state.prefs.saleOnly) fixes.push(`<button type="button" data-fix="allPrices">${esc(t('fixSale'))}</button>`)
  if (e.code === 'COLOR_NO_MATCH' || (e.code === 'SIZE_UNAVAILABLE' && e.availableInOtherColors)) fixes.push(`<button type="button" data-fix="prefer">${esc(t('fixPrefer'))}</button>`)
  if (e.code === 'COLOR_AVOIDED') fixes.push(`<button type="button" data-fix="unavoid">${esc(t('fixUnavoid'))}</button>`)
  if (e.code === 'SIZE_UNAVAILABLE') fixes.push(`<button type="button" data-fix="sizes">${esc(t('fixSizes'))}</button>`)
  if (e.code === 'SIZE_UNAVAILABLE' && Object.keys(stockOverride).length) fixes.push(`<button type="button" data-fix="reset">${esc(t('resetStock'))}</button>`)
  let basicNote = ''
  if (e.code === 'BUDGET_TOO_LOW' && e.basicCheapestMinor != null) {
    if (e.basicFits) fixes.push(`<button type="button" class="primary" data-fix="basic">${esc(t('fixBasic', { n: t.number(3), price: money(e.basicCheapestMinor) }))}</button>`)
    else basicNote = `<p style="margin:8px 0 0">${esc(t('fixBasicNo', { price: money(e.basicCheapestMinor) }))}</p>`
  }
  el.innerHTML = `
    <h2 id="resultTitle" tabindex="-1">${esc(t('noOutfit'))}</h2>
    <div class="error-box">
      <b id="errorReason">${esc(t(`err.${e.code}`, vars))}</b>
      ${basicNote}
      <p style="margin:8px 0 0"><small>${esc(t('noAutoChange'))} · ${esc(e.code)}</small></p>
      ${fixes.length ? `<div class="actions">${fixes.join('')}</div>` : ''}
    </div>`
  for (const b of el.querySelectorAll('[data-fix]'))
    b.onclick = () => {
      const f = b.dataset.fix
      if (f === 'allPrices') state.prefs.saleOnly = false
      if (f === 'prefer') state.prefs.colorMode = 'prefer'
      if (f === 'basic') state.prefs.mode = 'basic'
      if (f === 'unavoid') state.prefs.avoidColors = []
      if (f === 'reset') stockOverride = {}
      if (f === 'sizes') return openProfile()
      save(state)
      syncPrefs()
      compute()
    }
}

function act(a) {
  $('.toast')?.remove() // Keep the previous save confirmation clear of the next focused action.
  if (!current) return
  const ids = current.items.map((x) => x.item.id)
  if (a === 'another') {
    const n = nextLook(ranked, current, shownKeys)
    if (n) {
      current = n
      shownKeys.add(n.key)
      notice = null
      renderResult()
    }
  } else if (a === 'like') {
    for (const id of ids) state.taste[id] = Math.min(8, (state.taste[id] || 0) + 2)
    state.saved.unshift({
      savedAt: new Date().toISOString(),
      itemIds: ids,
      sizes: state.profile?.department === 'kids' ? [] : current.items.map((x) => x.size),
      totalMinor: current.totalMinor,
      budgetMinor: engineInput().prefs.budgetMinor,
    })
    state.saved = state.saved.slice(0, 30)
    save(state)
    syncPrefs()
    toast(`♡ ${t('saved')}`)
  } else if (a === 'dislike') {
    for (const id of ids) state.taste[id] = Math.max(-8, (state.taste[id] || 0) - 2)
    save(state)
    const r = buildOutfit(engineInput())
    if (r.ok) {
      ranked = r.ranked
      current = nextLook(ranked, current, shownKeys) || r.outfit
      shownKeys.add(current.key)
      notice = null
      renderResult()
    } else compute()
  } else if (a === 'simulate') {
    const shoe = current.items.find((x) => x.category === 'shoes')
    const sizes = shoe.size ? [shoe.size] : Object.keys(shoe.item.sizes)
    stockOverride = { ...stockOverride, [shoe.item.id]: { ...stockOverride[shoe.item.id], ...Object.fromEntries(sizes.map((s) => [s, 0])) } }
    const r = revalidateOutfit(engineInput(), current)
    if (!r.ok) {
      current = null
      error = r.error
      return renderResult()
    }
    current = r.outfit
    notice = r.rebuilt ? { type: 'rebuilt', category: r.failedCategory || 'shoes', size: shoe.size } : null
    const fresh = buildOutfit(engineInput())
    ranked = fresh.ok ? fresh.ranked : [current]
    shownKeys.add(current.key)
    renderResult()
  } else if (a === 'reset') {
    stockOverride = {}
    compute()
  }
}

function toast(msg) {
  const el = document.createElement('div')
  el.className = 'toast'
  $('#status').textContent = msg
  el.setAttribute('aria-hidden', 'true')
  el.textContent = msg
  document.body.append(el)
  setTimeout(() => el.remove(), 1800)
}

// ───────────────────────── dialogs ─────────────────────────

const dlg = $('#dlg')
// showModal makes the background inert. Cycle at the boundaries too, so
// Tab cannot leave for browser chrome, even with only the close button.
dlg.onkeydown = (e) => {
  if (e.key !== 'Tab') return
  const controls = dlg.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href]')
  const first = controls[0]
  const last = controls[controls.length - 1]
  if (e.target === (e.shiftKey ? first : last)) {
    e.preventDefault()
    const target = e.shiftKey ? last : first
    target.focus()
  }
}
dlg.onclose = () => {
  // The initial profile dialog has no opener for the browser to restore.
  if (!dlg.open && (dlg.contains(document.activeElement) || document.activeElement === document.body)) $('#btnSizes').focus()
}

function openDialog(html, onReady) {
  $('#dlg-body').innerHTML = html
  if (!dlg.open) dlg.showModal()
  for (const b of dlg.querySelectorAll('[data-close]')) b.onclick = () => dlg.close()
  onReady?.()
}

function sizesFor(dept, category) {
  const set = new Set()
  for (const i of catalog.items) if (i.department === dept && i.category === category) Object.keys(i.sizes).forEach((s) => set.add(s))
  return [...set].sort(compareSizes)
}

function openProfile() {
  const p = state.profile || { department: catalog.departments[0], sizes: {}, fit: '', body: {} }
  const sizesBlock = (dept, sizes) => SIZED_CATEGORIES.flatMap((c) => {
    const selected = savedLabels(sizes?.[c])
    const labels = [...new Set([...sizesFor(dept, c), ...selected])]
    const systems = [...new Set(labels.map(sizeSystem))]
    return systems.map((system) =>
      `<label>${esc(catName(c))} · ${esc(t(`sizeSystems.${system}`))}<select name="size_${c}" data-system="${system}"><option value="">${esc(t('notSet'))}</option>${labels.filter((s) => sizeSystem(s) === system)
        .map((s) => `<option value="${esc(s)}" ${selected.includes(s) ? 'selected' : ''}>${esc(s)}</option>`)
        .join('')}</select></label>`)
  }).join('')
  openDialog(
    `<form class="dlg" id="profileForm" method="dialog">
      <div class="dlg-head"><h2 id="dlg-title">${esc(t('profileTitle'))}</h2><button type="button" data-close aria-label="${esc(t('close'))}">✕</button></div>
      <p class="muted" style="margin:0">${esc(t('profileIntro'))}</p>
      <fieldset><legend>${esc(t('dept'))}</legend><div class="radio-row">
        ${DEPARTMENTS.map((d) => `<label title="${deptOk(d) ? '' : esc(t('deptUnavailable'))}"><input type="radio" name="department" value="${d}" ${p.department === d && deptOk(d) ? 'checked' : ''} ${deptOk(d) ? '' : 'disabled'}> ${esc(t(d))}${deptOk(d) ? '' : ` <small>· ${esc(t('deptUnavailable'))}</small>`}</label>`).join('')}
      </div>
      <p class="muted" id="kidsNote" style="margin:8px 0 0" ${p.department === 'kids' ? '' : 'hidden'}>${esc(t('kidsNote', { min: t.number(2), max: t.number(14) }))}</p></fieldset>
      <fieldset><legend>${esc(t('sizesTitle'))}</legend>
        <div class="grid2" id="sizeGrid">${sizesBlock(p.department, p.sizes)}</div>
        <div id="sizeSuggest" class="suggest" aria-live="polite"></div>
        <div class="grid2" style="margin-top:10px" data-adult ${p.department === 'kids' ? 'hidden' : ''}><label>${esc(t('fit'))}<select name="fit"><option value="">${esc(t('fitAny'))}</option>${FITS.map(
          (f) => `<option value="${f}" ${p.fit === f ? 'selected' : ''}>${esc(t(`fits.${f}`))}</option>`,
        ).join('')}</select></label></div>
        <button type="button" class="ghost" id="btnExample" style="margin-top:10px">${esc(t('example'))}</button>
        <small id="exampleNote" role="status"></small>
      </fieldset>
      <fieldset data-adult ${p.department === 'kids' ? 'hidden' : ''}><legend>${esc(t('bodyTitle'))}</legend><div class="grid2">
        ${BODY_FIELDS.map((f) => `<label>${esc(t(`body.${f}`))}<input type="number" inputmode="decimal" name="body_${f}" min="1" max="400" step="0.1" value="${esc(p.body?.[f] ?? '')}"></label>`).join('')}
      </div></fieldset>
      <div class="dlg-actions">
        <button type="submit" class="lime" value="save">${esc(t('save'))}</button>
        ${state.profile ? `<button type="button" id="btnClear">${esc(t('clear'))}</button>` : `<button type="button" id="btnSkip">${esc(t('skip'))}</button>`}
      </div>
    </form>`,
    () => {
      const form = $('#profileForm')
      // Kids profiles (D40) hold size labels only: fit and body measurements are not asked for.
      const showDept = (dept) => {
        $('#kidsNote').hidden = dept !== 'kids'
        for (const el of form.querySelectorAll('[data-adult]')) el.hidden = dept === 'kids'
        for (const control of form.querySelectorAll('[data-adult] input, [data-adult] select')) control.disabled = dept === 'kids'
      }
      showDept(p.department)
      // Sizes the user accepted from a suggestion: category → label. Kept only while the select still shows it.
      let fromBody = { ...(p.sizeFrom || {}) }
      const bodyNow = () => Object.fromEntries(BODY_FIELDS.map((f) => [f, form.elements[`body_${f}`].value]))
      const sizeSelect = (category, label) => form.querySelector(`select[name="size_${category}"][data-system="${sizeSystem(label)}"]`)
      const renderSuggestions = () => {
        const dept = form.department.value || catalog.departments[0]
        if (dept === 'kids') {
          $('#sizeSuggest').replaceChildren()
          return
        }
        const found = suggestionsFor(sizeCharts, catalog.merchants.map((m) => m.id), dept, bodyNow())
        const lines = ['top', 'bottom', 'outerwear', 'shoes'].flatMap((c) =>
          (found[c] || []).map(({ label, merchantIds }) => {
            const chosen = sizeSelect(c, label)?.value
            const stores = merchantIds.map((id) => catalogHtml(merchantsById[id].name)).join(state.lang === 'ar' ? '، ' : ', ')
            const canFill = !chosen && sizesFor(dept, c).includes(label)
            const action = canFill
              ? `<button type="button" class="ghost" data-suggest="${c}" data-label="${esc(label)}">${t('suggestUse', { size: catalogHtml(label) })}</button>`
              : chosen === label
                ? `<small>${esc(t('suggestSet'))}</small>`
                : chosen
                  ? `<small>${t('suggestHave', { size: catalogHtml(chosen) })}</small>`
                  : ''
            return `<li><span>${esc(catName(c))}: <b>${catalogHtml(label)}</b> <small>· ${stores}</small></span> ${action}</li>`
          }),
        )
        const html = lines.length ? `<h3>${esc(t('suggestTitle'))}</h3><ul>${lines.join('')}</ul><small>${esc(t('suggestNote'))}</small>` : ''
        // Not replaced when unchanged: a body field's change event (on blur) must not swallow a click on a button.
        if ($('#sizeSuggest').innerHTML !== html) $('#sizeSuggest').innerHTML = html
      }
      $('#sizeSuggest').onclick = (e) => {
        const b = e.target.closest('[data-suggest]')
        const sel = b && sizeSelect(b.dataset.suggest, b.dataset.label)
        if (!sel || sel.value) return // never overwrite a size the user has chosen
        sel.value = b.dataset.label
        fromBody[b.dataset.suggest] = b.dataset.label
        renderSuggestions()
      }
      form.oninput = (e) => {
        if (e.target.name?.startsWith('body_')) renderSuggestions()
      }
      form.onchange = (e) => {
        if (e.target.name === 'department') {
          $('#sizeGrid').innerHTML = sizesBlock(e.target.value, {})
          showDept(e.target.value)
          fromBody = {}
        }
        const m = /^size_(\w+)$/.exec(e.target.name || '')
        if (m && fromBody[m[1]] && sizeSelect(m[1], fromBody[m[1]]) === e.target) delete fromBody[m[1]]
        renderSuggestions()
      }
      renderSuggestions()
      $('#btnExample').onclick = () => {
        form.department.value = 'men'
        $('#sizeGrid').innerHTML = sizesBlock('men', { top: 'XL', bottom: '46', outerwear: 'XXL', shoes: '44' })
        showDept('men')
        $('#exampleNote').textContent = t('exampleNote')
        fromBody = {}
        renderSuggestions()
      }
      form.onsubmit = (e) => {
        e.preventDefault()
        const d = new FormData(form)
        state.profile = minimiseProfile({
          department: d.get('department') || catalog.departments[0],
          sizes: Object.fromEntries(SIZED_CATEGORIES.map((c) => [c, Object.fromEntries(
            d.getAll(`size_${c}`).filter(Boolean).map((label) => [sizeSystem(label), label]),
          )])),
          fit: d.get('fit') || '',
          sizeFrom: Object.fromEntries(Object.entries(fromBody).filter(([c, label]) => d.getAll(`size_${c}`).includes(label))),
          body: Object.fromEntries(BODY_FIELDS.map((f) => [f, d.get(`body_${f}`) || ''])),
          savedAt: new Date().toISOString(),
        })
        afterProfile()
      }
      const skip = $('#btnSkip')
      if (skip)
        skip.onclick = () => {
          state.profile = minimiseProfile({ department: new FormData(form).get('department') || catalog.departments[0], sizes: {}, fit: '', body: {}, skipped: true })
          afterProfile()
        }
      const clr = $('#btnClear')
      if (clr)
        clr.onclick = () => {
          clearProfile(state, catalog.items)
          dlg.close()
          renderProfileChip()
          started = false
          clearTimeout(debounce)
          $('#status').textContent = ''
          renderResult()
          openProfile()
        }
    },
  )
}

function afterProfile() {
  save(state)
  dlg.close()
  renderProfileChip()
  if (started) compute()
}

function openSaved() {
  const byId = new Map(catalog.items.map((i) => [i.id, i]))
  const looks = state.saved
    .map((s, idx) => {
      const items = s.itemIds.map((id) => byId.get(id)).filter(Boolean)
      const now = items.length === s.itemIds.length ? costOf(items, merchantsById).totalMinor : null
      return `<div class="saved-look">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span>${esc(t('savedThen'))}: <b>${money(s.totalMinor)}</b> · ${esc(t('savedNow'))}: <b>${now == null ? '—' : money(now)}</b></span>
          <small>${esc(new Date(s.savedAt).toLocaleDateString(LANGS[state.lang].locale))}</small>
        </div>
        <div class="mini">${items.map((i, k) => `<span>${itemHtml(i)}${s.sizes[k] && s.sizes[k] !== 'ONE' ? ` · ${esc(s.sizes[k])}` : ''}</span>`).join('')}</div>
        <button type="button" data-remove="${idx}" aria-label="${esc(t('removeLook', { n: t.number(idx + 1) }))}">${esc(t('remove'))}</button>
      </div>`
    })
    .join('')
  openDialog(
    `<div class="dlg"><div class="dlg-head"><h2 id="dlg-title">${esc(t('savedTitle'))}</h2><button type="button" data-close aria-label="${esc(t('close'))}">✕</button></div>
      ${looks || `<p class="muted">${esc(t('savedEmpty'))}</p>`}</div>`,
    () => {
      for (const b of dlg.querySelectorAll('[data-remove]'))
        b.onclick = () => {
          const index = Number(b.dataset.remove)
          state.saved.splice(index, 1)
          save(state)
          syncPrefs()
          openSaved()
          const remaining = dlg.querySelectorAll('[data-remove]')
          const target = remaining[index] || remaining[remaining.length - 1] || $('[data-close]', dlg)
          target.focus()
        }
    },
  )
}

// ───────────────────────── start ─────────────────────────

renderShell()
window.addEventListener('offline', () => ((offline = true), renderPwaStatus()))
window.addEventListener('online', () => ((offline = false), renderPwaStatus()))
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerWorker({ onUpdate: (apply) => ((applyUpdate = apply), renderPwaStatus()) })?.catch(() => {})
}
// Broken real image → tinted placeholder silhouette.
document.addEventListener(
  'error',
  (e) => {
    const img = e.target
    if (img.tagName !== 'IMG' || !img.dataset.ph) return
    const span = document.createElement('span')
    span.className = 'ph-wrap'
    span.innerHTML = `<span class="ph" aria-hidden="true" style="background:${img.dataset.ink};-webkit-mask-image:url('${img.dataset.ph}');mask-image:url('${img.dataset.ph}')"></span>`
    img.replaceWith(span)
  },
  true,
)

if (!state.profile || !deptOk(state.profile.department)) openProfile()
