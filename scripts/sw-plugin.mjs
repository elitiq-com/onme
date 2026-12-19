// Vite plugin: after the build, fills public/sw.js (copied to dist/) with the precache list
// and a cache version. Pure helpers are exported for tests.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export const SW_FILE = 'sw.js'

// All files under dir as posix paths relative to dir, sorted, without the worker itself.
export function listFiles(dir) {
  const out = []
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out.push(relative(dir, p).split(sep).join('/'))
    }
  }
  walk(dir)
  return out.filter((f) => f !== SW_FILE && !f.endsWith('.map')).sort()
}

// Precache entries are relative to the worker scope: the page itself is 'index.html'.
export function versionOf(dir, files) {
  const h = createHash('sha256')
  for (const f of files) h.update(f).update('\0').update(readFileSync(join(dir, f))).update('\0')
  return h.digest('hex').slice(0, 12)
}

export function fillWorker(source, files, version) {
  if (!source.includes('__SW_VERSION__') || !source.includes('__SW_PRECACHE__')) throw new Error('sw.js placeholders missing')
  return source.replace('__SW_VERSION__', version).replace("'__SW_PRECACHE__'", JSON.stringify(files))
}

export function swPlugin() {
  let outDir
  return {
    name: 'onme-service-worker',
    apply: 'build',
    configResolved(c) {
      outDir = join(c.root, c.build.outDir)
    },
    writeBundle() {
      const file = join(outDir, SW_FILE)
      if (!existsSync(file)) return
      const files = listFiles(outDir)
      writeFileSync(file, fillWorker(readFileSync(file, 'utf8'), files, versionOf(outDir, files)))
    },
  }
}
