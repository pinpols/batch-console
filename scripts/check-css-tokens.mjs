#!/usr/bin/env node
/**
 * 校验全仓 CSS 设计 Token 存在性、深色嵌套页签作用域，以及变更行的新增裸色/去焦点环异味。
 *
 * 用法：
 *   node scripts/check-css-tokens.mjs
 *   node scripts/check-css-tokens.mjs --base=origin/main
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectDeclaredCssVars, inspectCssTokensInFile } from './lib/css-tokens-guard.mjs'
import { parseAddedLineRanges } from './lib/readability-callsite.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function walkFiles(dir, exts, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      walkFiles(abs, exts, out)
    } else if (exts.includes(extname(abs))) {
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
  // 聚合全局样式表与壳层布局中声明的 CSS 变量作为权威集合
  const globalSources = [
    ...walkFiles(join(root, 'src/styles'), ['.css']),
    ...walkFiles(join(root, 'src/layout-mobile/styles'), ['.css']),
    ...walkFiles(join(root, 'src/layout'), ['.css', '.vue']),
  ]
  const globalDeclaredVars = new Set()
  for (const abs of globalSources) {
    for (const name of collectDeclaredCssVars(readFileSync(abs, 'utf8'))) {
      globalDeclaredVars.add(name)
    }
  }

  const base = resolveBase()
  const changedRanges = collectChangedLineRanges(base)
  const targetFiles = walkFiles(join(root, 'src'), ['.css', '.vue'])
  const findings = []

  for (const abs of targetFiles) {
    const rel = relative(root, abs).replaceAll('\\', '/')
    const text = readFileSync(abs, 'utf8')
    findings.push(
      ...inspectCssTokensInFile({
        file: rel,
        text,
        globalDeclaredVars,
        changedLineRanges: changedRanges.get(rel) ?? null,
      }),
    )
  }

  if (findings.length > 0) {
    console.error(`[css-tokens] 检查失败，发现 ${findings.length} 处问题：`)
    for (const item of findings) {
      console.error(`  - ${item.file}:${item.line} [${item.rule}] ${item.detail}`)
    }
    process.exitCode = 1
    return
  }

  console.log(
    `[css-tokens] 通过：共扫描 ${targetFiles.length} 个样式/组件文件（全局已注册 ${globalDeclaredVars.size} 个 CSS 变量，增量基线 ${base.slice(0, 12)}）`,
  )
}

main()
