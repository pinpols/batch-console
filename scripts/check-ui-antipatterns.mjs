#!/usr/bin/env node
/**
 * 校验桌面与移动端 Vue 模板及交互反模式，防止已修复的 UI 缺陷与异味回流。
 *
 * 用法：
 *   node scripts/check-ui-antipatterns.mjs
 *   node scripts/check-ui-antipatterns.mjs --base=origin/main
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAddedLineRanges } from './lib/readability-callsite.mjs'
import { inspectUiAntipatternsInFile } from './lib/ui-antipatterns-guard.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function walkSourceFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      walkSourceFiles(abs, out)
    } else if (
      extname(abs) === '.vue' ||
      extname(abs) === '.css' ||
      ((extname(abs) === '.ts' || extname(abs) === '.tsx') &&
        !/\.(?:test|spec)\.(?:ts|tsx)$/.test(abs) &&
        !abs.endsWith('.d.ts'))
    ) {
      out.push(abs)
    }
  }
  return out
}

function resolveExplicitBase() {
  return process.argv.find((arg) => arg.startsWith('--base='))?.slice(7) ?? null
}

function collectChangedLineRanges(base) {
  const diff = git('diff', '--unified=0', '--no-color', base, '--', 'src')
  const map = parseAddedLineRanges(diff)
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', 'src')
    .split('\n')
    .filter(Boolean)
  for (const file of untracked) {
    if (!map.has(file)) {
      const abs = join(root, file)
      if (!existsSync(abs)) continue
      const lines = readFileSync(abs, 'utf8').split('\n').length
      map.set(file, [[1, lines]])
    }
  }
  return map
}

function main() {
  // 默认全仓零存量强校验；显式传 --base=<ref> 时仅按变更行过滤部分规则
  const explicitBase = resolveExplicitBase()
  const changedRanges = explicitBase ? collectChangedLineRanges(explicitBase) : null
  const sourceFiles = walkSourceFiles(join(root, 'src'))
  const findings = []

  for (const abs of sourceFiles) {
    const rel = relative(root, abs).replaceAll('\\', '/')
    const text = readFileSync(abs, 'utf8')
    findings.push(
      ...inspectUiAntipatternsInFile({
        file: rel,
        text,
        changedLineRanges: changedRanges ? (changedRanges.get(rel) ?? []) : null,
      }),
    )
  }

  if (findings.length > 0) {
    console.error(`[ui-antipatterns] 检查失败，发现 ${findings.length} 处 UI/交互反模式：`)
    for (const item of findings) {
      console.error(`  - ${item.file}:${item.line} [${item.rule}] ${item.detail}`)
    }
    process.exitCode = 1
    return
  }

  const scopeLabel = explicitBase ? `增量基线 ${explicitBase.slice(0, 12)}` : '全仓零存量模式'
  console.log(`[ui-antipatterns] 通过：共扫描 ${sourceFiles.length} 个源文件（${scopeLabel}）`)
}

main()
