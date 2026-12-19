import { describe, expect, it } from 'vitest'
import { buildAlert, cleanWarnings, findAlertIssue, sendAlert, MARKER, LABEL } from '../scripts/feed-alert.mjs'

const base = { runUrl: 'https://github.com/elitiq-com/onme/actions/runs/42', date: '2026-12-18' }
const stale = { store: 'asos-il', kind: 'stale', ageHours: 60, limitHours: 48 }

describe('buildAlert', () => {
  it('alerts when build or deploy failed, with run link, date and results', () => {
    const a = buildAlert({ ...base, build: 'failure', deploy: 'skipped' })
    expect(a.failed).toBe(true)
    expect(a.text).toContain(base.runUrl)
    expect(a.text).toContain('2026-12-18')
    expect(a.text).toContain('build failure, deploy skipped')
    expect(buildAlert({ ...base, build: 'success', deploy: 'failure' }).failed).toBe(true)
  })
  it('does not alert on success, cancelled or skipped runs', () => {
    expect(buildAlert({ ...base, build: 'success', deploy: 'success' })).toBeNull()
    expect(buildAlert({ ...base, build: 'cancelled', deploy: 'skipped' })).toBeNull()
    expect(buildAlert({ ...base, build: 'success', deploy: 'cancelled', warnings: '[]' })).toBeNull()
  })
  it.each([
    ['cancelled', 'skipped'],
    ['success', 'cancelled'],
    ['failure', 'cancelled'],
  ])('suppresses store warnings on cancellation (build %s, deploy %s)', (build, deploy) => {
    expect(buildAlert({ ...base, build, deploy, warnings: JSON.stringify([stale]) })).toBeNull()
  })
  it('reports store warnings even when the run succeeded', () => {
    const a = buildAlert({ ...base, build: 'success', deploy: 'success', warnings: JSON.stringify([stale]) })
    expect(a.failed).toBe(false)
    expect(a.text).toContain('asos-il: newest data is 60 h old (limit 48 h)')
  })
  it('marks a manual test run', () => {
    expect(buildAlert({ ...base, build: 'failure', deploy: 'skipped', test: true }).text).toContain('manual test run')
  })
  it('writes nothing but validated parts: no free text from the environment', () => {
    const a = buildAlert({
      ...base,
      build: 'failure; https://feeds.example/?key=SECRET',
      deploy: 'failure',
      warnings: JSON.stringify([{ ...stale, store: 'asos https://feeds.example/?key=SECRET' }, { ...stale, kind: 'leak', note: 'SECRET' }, { ...stale, ageHours: 'SECRET' }]),
    })
    expect(a.text).not.toContain('SECRET')
    expect(a.text).toContain('build unknown, deploy failure')
  })
})

describe('cleanWarnings', () => {
  it('tolerates empty, broken or non-array input', () => {
    expect(cleanWarnings('')).toEqual([])
    expect(cleanWarnings(undefined)).toEqual([])
    expect(cleanWarnings('{oops')).toEqual([])
    expect(cleanWarnings('{"a":1}')).toEqual([])
  })
})

describe('findAlertIssue', () => {
  const bot = { login: 'github-actions[bot]' }
  it('matches only open bot issues with the marker', () => {
    const issues = [
      { number: 1, user: { login: 'someone' }, body: `${MARKER} copied by a person` },
      { number: 2, user: bot, body: 'no marker' },
      { number: 3, user: bot, body: `${MARKER} x`, pull_request: {} },
      { number: 4, user: bot, body: `${MARKER} x` },
    ]
    expect(findAlertIssue(issues).number).toBe(4)
    expect(findAlertIssue(issues.slice(0, 3))).toBeNull()
  })
})

describe('sendAlert', () => {
  const alert = buildAlert({ ...base, build: 'failure', deploy: 'skipped' })
  const fake = (issues) => {
    const calls = []
    const request = async (method, path, body) => {
      calls.push({ method, path, body })
      if (method === 'GET') {
        const page = Number(new URL(path, 'https://api.github.com').searchParams.get('page'))
        return issues.slice((page - 1) * 100, page * 100)
      }
      return { number: 77 }
    }
    return { calls, io: { repo: 'elitiq-com/onme', request } }
  }
  it('creates a labelled issue with the marker when none is open', async () => {
    const { calls, io } = fake([])
    expect(await sendAlert(alert, io)).toEqual({ action: 'created', number: 77 })
    const post = calls.find((c) => c.method === 'POST')
    expect(post.path).toBe('/repos/elitiq-com/onme/issues')
    expect(post.body.labels).toEqual([LABEL])
    expect(post.body.body.startsWith(MARKER)).toBe(true)
    expect(post.body.body).toContain(base.runUrl)
  })
  it('comments on the open alert issue instead of opening another', async () => {
    const { calls, io } = fake([{ number: 5, user: { login: 'github-actions[bot]' }, body: `${MARKER}\nold` }])
    expect(await sendAlert(alert, io)).toEqual({ action: 'commented', number: 5 })
    expect(calls.filter((c) => c.method === 'POST')).toEqual([
      { method: 'POST', path: '/repos/elitiq-com/onme/issues/5/comments', body: { body: alert.text } },
    ])
  })
  it('finds an open alert beyond the first 500 issues and pull requests', async () => {
    const existing = { number: 5, user: { login: 'github-actions[bot]' }, body: MARKER }
    const { calls, io } = fake([...Array(500).fill({ pull_request: {} }), existing])
    expect(await sendAlert(alert, io)).toEqual({ action: 'commented', number: 5 })
    expect(calls.at(-1).path).toBe('/repos/elitiq-com/onme/issues/5/comments')
  })
  it('never closes or edits an issue', async () => {
    const { calls, io } = fake([{ number: 5, user: { login: 'github-actions[bot]' }, body: MARKER }])
    await sendAlert(alert, io)
    expect(calls.map((c) => c.method).every((m) => m === 'GET' || m === 'POST')).toBe(true)
  })
})
