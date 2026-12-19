// Offline support helpers (D43). No DOM except in registerWorker, which only runs in production.

// The time the shown prices are from: the feed's oldest check (the safe bound), else the build date.
export function pricesAsOf(catalog) {
  return catalog.oldestCheckedAt || catalog.version || null
}

export function formatAsOf(value, locale) {
  const d = new Date(value)
  if (!value || Number.isNaN(d.getTime())) return String(value ?? '')
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  return d.toLocaleString(locale, dateOnly ? { dateStyle: 'medium', timeZone: 'UTC' } : { dateStyle: 'medium', timeStyle: 'short' })
}

// Registers ./sw.js and reports a waiting worker (a new deploy) through onUpdate(apply).
// apply() activates the waiting worker; the page reloads once it has taken over.
export function registerWorker({ onUpdate, nav = navigator, reload = () => location.reload() } = {}) {
  if (!('serviceWorker' in nav)) return null
  let hadController = !!nav.serviceWorker.controller
  let reloading = false
  nav.serviceWorker.addEventListener('controllerchange', () => {
    if (!nav.serviceWorker.controller || reloading) return
    if (!hadController) {
      hadController = true
      return // first install: nothing to refresh
    }
    reloading = true
    reload()
  })
  return nav.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (worker) => {
      if (worker && nav.serviceWorker.controller) onUpdate(() => worker.postMessage({ type: 'SKIP_WAITING' }))
    }
    offer(reg.waiting)
    const onStateChange = ({ target }) => {
      if (target.state === 'installed') offer(target)
    }
    const watchInstalling = () => reg.installing?.addEventListener('statechange', onStateChange)
    watchInstalling()
    reg.addEventListener('updatefound', watchInstalling)
    return reg
  })
}
