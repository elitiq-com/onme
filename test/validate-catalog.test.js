import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it('reports missing catalog arrays before checking chart merchants', () => {
  const dir = mkdtempSync(join(tmpdir(), 'onme-catalog-'))
  try {
    const file = join(dir, 'catalog.json')
    writeFileSync(file, '{}')
    const result = spawnSync(process.execPath, ['scripts/validate-catalog.mjs', file], { encoding: 'utf8', timeout: 5000 })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('catalog must have "items" and "merchants" arrays')
    expect(result.stderr).not.toContain('TypeError')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
