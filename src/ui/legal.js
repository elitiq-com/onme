// Terms of use, privacy notice and commission disclosure (issue #16).
// The wording lives in i18n.js under `legal`. Each page has its own address (#terms, #privacy,
// #commission) so an affiliate network or a store can be given a link to it.
export const LEGAL_PAGES = ['terms', 'privacy', 'commission']

/** '#terms' or '#/terms' → 'terms'. Anything else (including no hash) → null. */
export function legalPageFromHash(hash) {
  const id = String(hash ?? '').replace(/^#\/?/, '')
  return LEGAL_PAGES.includes(id) ? id : null
}

/** The page's heading and sections as HTML. `esc` escapes text for HTML. */
export function legalPageHtml(t, page, esc) {
  const { title, sections } = t.d.legal.pages[page]
  return `<h1 id="legalTitle" tabindex="-1">${esc(title)}</h1>${sections
    .map((s) => `<section><h2>${esc(s.h)}</h2>${s.p.map((p) => `<p>${esc(p)}</p>`).join('')}</section>`)
    .join('')}`
}

/** Footer links to the three pages. */
export function legalLinksHtml(t, esc) {
  return `<nav aria-label="${esc(t('legal.nav'))}" class="legal-links">${LEGAL_PAGES.map((p) => `<a href="#${p}" data-legal="${p}">${esc(t(`legal.${p}`))}</a>`).join('')}</nav>`
}
