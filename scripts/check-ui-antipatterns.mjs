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

function walkVueFiles(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      walkVueFiles(abs, out)
    } else if (extname(abs) === '.vue') {
      out.push(abs)
    }
  }
  return out
}

function resolveBase() {
  const explicit = process.argv.find((arg) => arg.startsWith('--base='))?.slice(7)
  if (explicit) return explicit
  const branch = process.env.GITHUB_BASE_REF
  const ref = branch ? `origin/${branch}` : 'origin/main'
  try {
    return git('merge-base', ref, 'HEAD').trim()
  } catch {
    return 'HEAD'
  }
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
  const base = resolveBase()
  const changedRanges = collectChangedLineRanges(base)
  const vueFiles = walkVueFiles(join(root, 'src'))
  const findings = []

  for (const abs of vueFiles) {
    const rel = relative(root, abs).replaceAll('\\', '/')
    const text = readFileSync(abs, 'utf8')
    findings.push(
      ...inspectUiAntipatternsInFile({
        file: rel,
        text,
        changedLineRanges: changedRanges.get(rel) ?? null,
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

  console.log(
    `[ui-antipatterns] 通过：共扫描 ${vueFiles.length} 个 Vue 文件（增量基线 ${base.slice(0, 12)}）`,
  )
}

main()
