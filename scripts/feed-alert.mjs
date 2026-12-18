// Tells people when the nightly feed import failed or a store looks unhealthy.
// Run by the `alert` job in .github/workflows/deploy.yml with the built-in GITHUB_TOKEN
// (issues: write). No dependency, no extra secret.
//
// It looks for ONE open alert issue created by github-actions[bot] that carries a fixed hidden
// marker. If there is one it adds a comment, otherwise it opens an issue labelled `feeds`.
// It never closes the issue: a person does that.
//
// The repository is public, so only these may be written: run link, date, job results, store ids,
// item counts and ages. Never logs, feed URLs or credentials. Everything read from the environment
// is validated again here and the text is rebuilt from the validated parts.
import { pathToFileURL } from 'node:url'
import { describeWarning } from '../src/feed-import/health.js'

export const MARKER = '<!-- onme-feed-alert -->'
export const LABEL = 'feeds'
export const TITLE = 'Feed import alert'
const BOT = 'github-actions[bot]'
const RESULTS = ['success', 'failure', 'cancelled', 'skipped']
const KINDS = ['stale', 'no-timestamp', 'count-drop']
const STORE_ID = /^[A-Za-z0-9_-]{1,40}$/

const result = (v) => (RESULTS.includes(v) ? v : 'unknown')
const int = (v) => (Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null)

/** Keeps only warnings of a known shape; anything else is dropped. */
export function cleanWarnings(raw) {
  let list
  try {
    list = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  const out = []
  for (const w of list) {
    if (!w || !STORE_ID.test(w.store) || !KINDS.includes(w.kind)) continue
    if (w.kind === 'stale' && int(w.ageHours) !== null && int(w.limitHours) !== null) {
      out.push({ store: w.store, kind: w.kind, ageHours: w.ageHours, limitHours: w.limitHours })
    } else if (w.kind === 'no-timestamp' && int(w.count) !== null) {
      out.push({ store: w.store, kind: w.kind, count: w.count })
    } else if (
      w.kind === 'count-drop' &&
      ['before', 'count', 'dropPercent', 'limitPercent'].every((k) => int(w[k]) !== null)
    ) {
      out.push({ store: w.store, kind: w.kind, before: w.before, count: w.count, dropPercent: w.dropPercent, limitPercent: w.limitPercent })
    }
  }
  return out
}

/**
 * Decides whether to alert and what to write. Pure.
 * @param {{ build?: string, deploy?: string, warnings?: any, runUrl: string, date: string, test?: boolean }} a
 * @returns {null | { failed: boolean, text: string }} null = nothing to report
 */
export function buildAlert({ build, deploy, warnings, runUrl, date, test = false }) {
  const results = { build: result(build), deploy: result(deploy) }
  if (results.build === 'cancelled' || results.deploy === 'cancelled') return null
  const failed = results.build === 'failure' || results.deploy === 'failure'
  const warns = cleanWarnings(warnings)
  if (!failed && !warns.length) return null
  const lines = [
    failed
      ? 'The scheduled feed import or deploy **failed**. The previous site stays live (decision D26), so visitors still see the last good data.'
      : 'The scheduled feed import finished, but a store looks unhealthy.',
    '',
    `- Run: ${runUrl}`,
    `- Date: ${date}`,
    `- Job results: build ${results.build}, deploy ${results.deploy}`,
  ]
  if (test) lines.push('- This was a manual test run (`test_alert`), not a real failure.')
  if (warns.length) lines.push('', 'Store warnings:', ...warns.map((w) => `- ${describeWarning(w)}`))
  return { failed, text: lines.join('\n') }
}

/** Looks only at issues from the bot that carry the marker; a person's issue is never touched. */
export function findAlertIssue(issues) {
  return issues.find((i) => !i.pull_request && i.user?.login === BOT && typeof i.body === 'string' && i.body.includes(MARKER)) || null
}

/**
 * @param {{ repo: string, request: (method: string, path: string, body?: object) => Promise<any> }} io
 */
export async function sendAlert(alert, { repo, request }) {
  let existing = null
  for (let page = 1; page <= 5 && !existing; page++) {
    const issues = await request('GET', `/repos/${repo}/issues?state=open&per_page=100&page=${page}`)
    existing = findAlertIssue(issues)
    if (issues.length < 100) break
  }
  if (existing) {
    await request('POST', `/repos/${repo}/issues/${existing.number}/comments`, { body: alert.text })
    return { action: 'commented', number: existing.number }
  }
  const body = `${MARKER}\n${alert.text}\n\nLater failures are added here as comments. Close this issue once the feed is healthy again; it is never closed automatically.`
  const created = await request('POST', `/repos/${repo}/issues`, { title: TITLE, body, labels: [LABEL] })
  return { action: 'created', number: created.number }
}

async function main(env) {
  const need = ['GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'GITHUB_RUN_ID']
  const missing = need.filter((k) => !env[k])
  if (missing.length) throw new Error(`missing environment: ${missing.join(', ')}`)
  const repo = env.GITHUB_REPOSITORY
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d+$/.test(env.GITHUB_RUN_ID)) throw new Error('unexpected repository or run id')
  const server = env.GITHUB_SERVER_URL || 'https://github.com'
  const api = env.GITHUB_API_URL || 'https://api.github.com'
  const alert = buildAlert({
    build: env.BUILD_RESULT,
    deploy: env.DEPLOY_RESULT,
    warnings: env.HEALTH_WARNINGS,
    runUrl: `${server}/${repo}/actions/runs/${env.GITHUB_RUN_ID}`,
    date: new Date().toISOString().slice(0, 10),
    test: env.TEST_ALERT === 'true',
  })
  if (!alert) {
    console.log('Nothing to report.')
    return
  }
  const request = async (method, path, body) => {
    const res = await fetch(api + path, {
      method,
      headers: {
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) throw new Error(`GitHub API ${method} ${path.split('?')[0]} answered ${res.status}`)
    return res.json()
  }
  const done = await sendAlert(alert, { repo, request })
  console.log(`Alert ${done.action}: issue #${done.number}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env).catch((e) => {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  })
}
