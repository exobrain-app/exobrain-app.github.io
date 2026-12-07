#!/usr/bin/env node
/**
 * 容器级启动器 —— 让 `pnpm dev` 在容器根也能直接用
 *
 * 背景：项目改成版本目录制后，package.json 在 versions/vX.Y/ 里，
 * 直接在容器根跑 `pnpm dev` 会报 ERR_PNPM_NO_PKG_MANIFEST。
 * 本脚本负责挑一个版本目录，用该目录里的 vite / tsc 执行。
 *
 * 用法（在容器根）：
 *   pnpm dev                     # 启动最新版本
 *   pnpm dev -- --version v1.2   # 指定版本
 *   VERSION=v1.2 pnpm dev        # 同上（环境变量）
 *   pnpm build / pnpm preview
 *   pnpm versions                # 列出所有版本
 *
 * 直接调用也行：node scripts/run.mjs dev --version v1.2
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const VERSION_RE = /^v\d+\.\d+$/

const args = process.argv.slice(2)
const cmd = args.find((a) => !a.startsWith('-')) ?? 'help'

/** --version v1.1 / --version=v1.1 / 环境变量 VERSION */
let version = process.env.VERSION ?? ''
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--version') version = args[i + 1] ?? version
  else if (args[i].startsWith('--version=')) version = args[i].split('=')[1]
}

/** 收集版本目录：容器根（历史布局）与 versions/ 下的 vX.Y */
function listVersions() {
  const out = []
  const scan = (dir) => {
    if (!existsSync(dir)) return
    for (const name of readdirSync(dir)) {
      if (!VERSION_RE.test(name)) continue
      const p = join(dir, name)
      if (statSync(p).isDirectory()) out.push({ name, path: p })
    }
  }
  scan(ROOT)
  scan(join(ROOT, 'versions'))
  return out.sort((a, b) => cmpVersion(b.name, a.name))
}

function cmpVersion(a, b) {
  const pa = a.slice(1).split('.').map(Number)
  const pb = b.slice(1).split('.').map(Number)
  return pa[0] - pb[0] || pa[1] - pb[1]
}

const all = listVersions()

if (cmd === 'versions' || cmd === 'ls') {
  if (!all.length) {
    console.log('没有找到任何版本目录（应为 versions/vX.Y）')
    process.exit(0)
  }
  console.log('可用版本（新 → 旧）：')
  for (const v of all) {
    const rel = v.path.slice(ROOT.length + 1)
    const ready = existsSync(join(v.path, 'node_modules', '.bin', 'vite')) ? '依赖就绪' : '需 pnpm install'
    console.log(`  ${v.name.padEnd(8)} ${rel.padEnd(26)} ${ready}`)
  }
  process.exit(0)
}

if (!['dev', 'build', 'preview'].includes(cmd)) {
  console.log(`容器级启动器：在版本目录里执行 vite / tsc

  pnpm dev                     启动最新版本（默认 :5180）
  pnpm dev -- --version v1.2   指定版本
  pnpm build                   构建最新版本
  pnpm preview                 预览最新版本的 dist
  pnpm versions                列出全部版本
`)
  process.exit(cmd === 'help' ? 0 : 1)
}

// ---------- 选版本 ----------
let target
if (version) {
  target = all.find((v) => v.name === version)
  if (!target) {
    console.error(`✗ 找不到版本 ${version}`)
    console.error('  可用：' + (all.map((v) => v.name).join(' / ') || '（无）'))
    process.exit(1)
  }
} else {
  target = all[0]
  if (!target) {
    console.error('✗ 没有任何版本目录可启动')
    process.exit(1)
  }
}

const rel = target.path.slice(ROOT.length + 1)
const bin = (name) => join(target.path, 'node_modules', '.bin', name)

for (const need of cmd === 'build' ? ['tsc', 'vite'] : ['vite']) {
  if (!existsSync(bin(need))) {
    console.error(`✗ ${rel} 缺少依赖（找不到 node_modules/.bin/${need}）`)
    console.error(`  请先执行：cd ${rel} && pnpm install`)
    process.exit(1)
  }
}

console.log(`▸ ${cmd} → ${rel}${version ? '' : '（最新版本，可用 --version 指定）'}`)

/** 透传用户参数（去掉 --version 及其值） */
const passthrough = []
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--version') { i += 1; continue }
  if (args[i].startsWith('--version=')) continue
  if (args[i] === cmd) continue
  passthrough.push(args[i])
}

function run(binPath, argv) {
  const r = spawnSync(binPath, argv, { cwd: target.path, stdio: 'inherit' })
  return r.status ?? 1
}

if (cmd === 'build') {
  const tc = run(bin('tsc'), ['-b'])
  if (tc !== 0) process.exit(tc)
  process.exit(run(bin('vite'), ['build', ...passthrough]))
}

if (cmd === 'preview') {
  process.exit(run(bin('vite'), ['preview', ...passthrough]))
}

// dev：默认端口 5180（与 vite.config.ts 一致），允许透传覆盖
process.exit(run(bin('vite'), ['--port', '5180', ...passthrough]))
