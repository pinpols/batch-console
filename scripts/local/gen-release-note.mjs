#!/usr/bin/env node
/**
 * 从 Git 常规提交（feat / perf / fix）生成可控的 Markdown 更新日志草稿：
 * - 仅写入本地 `src/releases/v<version>.md`，不自动提交或发布；
 * - 默认写入 `draft: true`（构建时跳过），人工审阅删改并去掉 `draft: true` 后生效。
 *
 * 用法：
 *   npm run release:note
 *   npm run release:note -- --version=1.1.0 --since=2026-12-01
 *   npm run release:note -- --version=1.1.0 --force
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const releasesDir = join(root, 'src/releases')

function readArg(name) {
  const prefix = `--${name}=`
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? null
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`)
}

function readPackageVersion() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  return String(pkg.version || '1.0.0')
}

function latestReleaseDate() {
  if (!existsSync(releasesDir)) return null
  let latest = ''
  for (const name of readdirSync(releasesDir)) {
    if (!name.endsWith('.md')) continue
    const text = readFileSync(join(releasesDir, name), 'utf8')
    const match = text.match(/^date:\s*(\d{4}-\d{2}-\d{2})/m)
    if (match && match[1] > latest) latest = match[1]
  }
  return latest || null
}

function collectUserFacingCommits(since) {
  const args = ['log', '--no-merges', '--pretty=format:%s']
  if (since) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(since)) args.push(`--since=${since}`)
    else args.push(`${since}..HEAD`)
  } else {
    args.push('-n', '40')
  }

  let output = ''
  try {
    output = execFileSync('git', args, { cwd: root, encoding: 'utf8' })
  } catch {
    return []
  }

  const buckets = { feature: [], improvement: [], fix: [] }
  const seen = new Set()
  for (const rawLine of output.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const m = line.match(/^(feat|fix|perf)(?:\([^)]*\))?!?:\s*(.+)$/i)
    if (!m) continue
    const type = m[1].toLowerCase()
    const subject = m[2].replace(/\s*\(#\d+\)\s*$/, '').trim()
    if (!subject || seen.has(subject)) continue
    seen.add(subject)
    if (type === 'feat') buckets.feature.push(subject)
    else if (type === 'perf') buckets.improvement.push(subject)
    else buckets.fix.push(subject)
  }

  return [
    ...buckets.feature.map((text) => `- [新增] ${text}`),
    ...buckets.improvement.map((text) => `- [优化] ${text}`),
    ...buckets.fix.map((text) => `- [修复] ${text}`),
  ]
}

function main() {
  const version = (readArg('version') || readPackageVersion()).replace(/^v/i, '')
  const since = readArg('since') || latestReleaseDate()
  const force = hasFlag('force')
  const today = new Date().toISOString().slice(0, 10)
  const targetPath = join(releasesDir, `v${version}.md`)

  if (existsSync(targetPath) && !force) {
    console.error(`[release:note] 文件已存在：src/releases/v${version}.md（如需覆盖请追加 --force）`)
    process.exitCode = 1
    return
  }

  mkdirSync(releasesDir, { recursive: true })
  const bullets = collectUserFacingCommits(since)
  const body =
    bullets.length > 0
      ? bullets.join('\n')
      : '- [优化] 在此填写面向用户的本次核心变更（支持 [新增] / [优化] / [修复]）'

  const content = [
    '---',
    `version: ${version}`,
    `date: ${today}`,
    'draft: true',
    `title: v${version} 版本更新`,
    'summary: 简述本版本核心变化（审阅完成后删除 draft: true 即可正式展示）。',
    '---',
    '',
    body,
    '',
  ].join('\n')

  writeFileSync(targetPath, content, 'utf8')
  console.log(`[release:note] 已生成草稿：src/releases/v${version}.md（采集条目 ${bullets.length} 条）`)
  console.log('[release:note] 下一步：审阅并润色文案，删除 `draft: true` 后提交即可在控制台生效。')
}

main()
