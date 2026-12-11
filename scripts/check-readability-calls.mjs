#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { findChangedCallsiteCandidates, parseAddedLineRanges } from './lib/readability-callsite.mjs'

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function resolveExplicitBase() {
  return process.argv.find((argument) => argument.startsWith('--base='))?.slice(7) ?? null
}

function isProductionSource(file) {
  if (!file.startsWith('src/')) return false
  if (!/\.(?:ts|tsx|vue)$/.test(file)) return false
  if (/\.(?:test|spec)\.(?:ts|tsx)$/.test(file)) return false
  if (file.endsWith('.d.ts') || file.endsWith('/api.generated.ts')) return false
  return true
}

function walkProductionFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      walkProductionFiles(abs, out)
    } else {
      const rel = relative(process.cwd(), abs).replaceAll('\\', '/')
      if (isProductionSource(rel)) out.push(rel)
    }
  }
  return out
}

const explicitBase = resolveExplicitBase()
const findings = []

if (explicitBase) {
  const diff = git('diff', '--unified=0', '--no-color', explicitBase, '--', 'src')
  const changedFiles = parseAddedLineRanges(diff)
  const untrackedFiles = git('ls-files', '--others', '--exclude-standard', '--', 'src')
    .split('\n')
    .filter(Boolean)
  for (const file of untrackedFiles) {
    if (!changedFiles.has(file)) {
      const lineCount = readFileSync(file, 'utf8').split('\n').length
      changedFiles.set(file, [[1, lineCount]])
    }
  }
  for (const [file, changedLines] of changedFiles) {
    if (!isProductionSource(file) || changedLines.length === 0) continue
    findings.push(...findChangedCallsiteCandidates(readFileSync(file, 'utf8'), file, changedLines))
  }
} else {
  // 默认全仓零存量校验：防止深层嵌套调用在任何生产文件中回流
  for (const file of walkProductionFiles('src')) {
    const text = readFileSync(file, 'utf8')
    const lineCount = text.split('\n').length
    findings.push(...findChangedCallsiteCandidates(text, file, [[1, lineCount]]))
  }
}

if (findings.length > 0) {
  console.error('生产表达式包含至少 3 层嵌套调用；请提取有业务含义的局部变量：')
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line} ${finding.kind}（嵌套深度 ${finding.depth}）`)
  }
  process.exitCode = 1
} else {
  const scopeLabel = explicitBase ? `增量基线 ${explicitBase.slice(0, 12)}` : '全仓零存量模式'
  console.log(`✅ 调用现场可读性门禁通过：${scopeLabel}，未发现深层嵌套调用`)
}
