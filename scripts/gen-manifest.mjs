#!/usr/bin/env node
/**
 * 版本清单生成器 —— 遍历一个版本目录，输出 MANIFEST.json（逐文件 sha256）
 *
 * 用法：node scripts/gen-manifest.mjs <版本目录> <版本号>
 * 由 scripts/new-version.sh 自动调用；也可随时手动刷新某版本的自检清单：
 *   node scripts/gen-manifest.mjs versions/v1.2 v1.2
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, relative } from 'node:path'

const [, , dirArg, version] = process.argv
if (!dirArg || !version) {
  console.error('用法: node scripts/gen-manifest.mjs <版本目录> <版本号>')
  process.exit(1)
}

/** 不进入清单的条目：可再生物、工具缓存、清单自身 */
const SKIP_DIRS = new Set(['node_modules', 'dist', '.vite', '.pnpm-store', '.git'])
const SKIP_FILES = new Set(['MANIFEST.json', '.DS_Store', 'tsconfig.tsbuildinfo'])

/** 递归收集文件 */
function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (SKIP_DIRS.has(name)) continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) walk(abs, out)
    else if (st.isFile() && !SKIP_FILES.has(name)) out.push(abs)
  }
  return out
}

const files = walk(dirArg).map((abs) => {
  const buf = readFileSync(abs)
  return {
    path: relative(dirArg, abs),
    bytes: buf.length,
    sha256: createHash('sha256').update(buf).digest('hex'),
  }
})

const byExt = {}
for (const f of files) {
  const ext = extname(f.path).toLowerCase() || '(无扩展名)'
  byExt[ext] = byExt[ext] ?? { files: 0, bytes: 0 }
  byExt[ext].files += 1
  byExt[ext].bytes += f.bytes
}

const pkgPath = join(dirArg, 'package.json')
const pkg = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, 'utf8')) : {}

const manifest = {
  version,
  dir: basename(dirArg),
  snapshotAt: new Date().toISOString(),
  project: pkg.name ?? null,
  packageVersion: pkg.version ?? null,
  toolchain: { node: process.version, packageManager: 'pnpm' },
  excludes: [...SKIP_DIRS, ...SKIP_FILES],
  stats: {
    files: files.length,
    bytes: files.reduce((n, f) => n + f.bytes, 0),
    byExt,
  },
  files,
}

writeFileSync(join(dirArg, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')
console.log(
  `✓ ${version}/MANIFEST.json：${files.length} 个文件，${(manifest.stats.bytes / 1048576).toFixed(1)} MB`,
)
