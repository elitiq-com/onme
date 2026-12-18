import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it('reports a severe count drop on failed coverage and keeps the last successful counts', () => {
  // Run the real CLI against a local fixture, isolated from the working catalog and Actions files.
  const dir = mkdtempSync(join(tmpdir(), 'onme-feeds-'))
  try {
    for (const path of ['package.json', 'scripts/import-feeds.mjs', 'src/feed-import', 'src/outfit-engine']) {
      cpSync(new URL(`../${path}`, import.meta.url), join(dir, path), { recursive: true })
    }
    mkdirSync(join(dir, 'src/data'))
    mkdirSync(join(dir, 'feeds'))
    const { samples } = JSON.parse(readFileSync(new URL('../feeds/sources.json', import.meta.url), 'utf8'))
    const source = { ...samples[0], enabled: true, urlEnv: 'TEST_FEED', file: 'feed.csv' }
    writeFileSync(join(dir, 'feeds/sources.json'), JSON.stringify({ sources: [source] }))
    const csv = readFileSync(new URL('./fixtures/feeds/awin-sample.csv', import.meta.url), 'utf8')
    const state = join(dir, 'counts.json')
    const output = join(dir, 'output')
    const run = (feed) => {
      writeFileSync(join(dir, source.file), feed)
      writeFileSync(output, '')
      return spawnSync(process.execPath, ['scripts/import-feeds.mjs'], {
        cwd: dir, encoding: 'utf8', timeout: 3000,
        env: { TEST_FEED: 'local', FEED_HEALTH_STATE: state, GITHUB_OUTPUT: output },
      })
    }

    const first = run(csv)
    expect(first.status, first.stderr).toBe(0)
    const baseline = readFileSync(state, 'utf8')
    expect(JSON.parse(baseline).counts[source.id]).toBe(35)

    const failed = run(csv.split('\n').slice(0, 2).join('\n'))
    expect(failed.status).toBe(1)
    expect(failed.stderr).toContain('No department has enough items')
    expect(readFileSync(state, 'utf8')).toBe(baseline)
    const warnings = readFileSync(output, 'utf8').trim()
    expect(warnings).toMatch(/^health_warnings=/)
    expect(JSON.parse(warnings.slice('health_warnings='.length))).toContainEqual({
      store: source.id, kind: 'count-drop', before: 35, count: 1, dropPercent: 97, limitPercent: 30,
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
