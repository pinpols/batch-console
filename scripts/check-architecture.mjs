#!/usr/bin/env node
// 用途：校验前端分层依赖边界（含相对路径解析与动态 import）及静态循环依赖。
// 用法：在仓库根目录执行 node scripts/check-architecture.mjs。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.vue'])
const STATIC_FROM_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]+?\s+from\s+)['"]([^'"]+)['"]/g
const STATIC_SIDE_EFFECT_RE = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1')
}

function collectSourceFiles(srcRoot) {
  const files = []
  if (!existsSync(srcRoot)) return files
  function walk(dir) {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const stat = statSync(full)
      if (stat.isDirectory()) walk(full)
      else if (
        SOURCE_EXTENSIONS.has(extname(full)) &&
        !full.endsWith('.test.ts') &&
        !full.endsWith('.spec.ts')
      ) {
        files.push(full)
      }
    }
  }
  walk(srcRoot)
  return files
}

function resolveSource(srcRoot, from, specifier) {
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) return null
  const base = specifier.startsWith('@/')
    ? join(srcRoot, specifier.slice(2))
    : resolve(dirname(from), specifier)
  for (const candidate of [base, ...[...SOURCE_EXTENSIONS].map((ext) => `${base}${ext}`)]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  for (const ext of SOURCE_EXTENSIONS) {
    const candidate = join(base, `index${ext}`)
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return null
}

/**
 * 分别提取静态 import/export 与动态 import() 说明符：
 * - 分层边界同时约束静态与动态导入，防止通过相对路径或 `import()` 绕过；
 * - 循环依赖图仅包含静态导入边（动态 `import()` 用于路由懒加载与合法运行时解耦）。
 */
function extractSpecifiers(text) {
  const cleaned = stripComments(text)
  const staticSet = new Set()
  const dynamicSet = new Set()

  for (const pattern of [STATIC_FROM_RE, STATIC_SIDE_EFFECT_RE]) {
    pattern.lastIndex = 0
    for (const match of cleaned.matchAll(pattern)) {
      staticSet.add(match[1])
    }
  }
  DYNAMIC_IMPORT_RE.lastIndex = 0
  for (const match of cleaned.matchAll(DYNAMIC_IMPORT_RE)) {
    if (!staticSet.has(match[1])) dynamicSet.add(match[1])
  }
  return {
    staticSpecifiers: [...staticSet],
    allSpecifiers: [...staticSet, ...dynamicSet],
  }
}

function isApiClientTarget(specifier, tgtRel) {
  return (
    specifier === '@/api/client' ||
    specifier === '@/api/client.ts' ||
    tgtRel === 'src/api/client.ts' ||
    tgtRel === 'src/api/client/index.ts'
  )
}

function isStoreTarget(specifier, tgtRel) {
  return specifier.startsWith('@/stores/') || (tgtRel !== null && tgtRel.startsWith('src/stores/'))
}

function isViewTarget(specifier, tgtRel) {
  return (
    specifier.startsWith('@/views/') ||
    specifier.startsWith('@/views-mobile/') ||
    (tgtRel !== null && (tgtRel.startsWith('src/views/') || tgtRel.startsWith('src/views-mobile/')))
  )
}

export function checkArchitecture(repoRoot = defaultRoot) {
  const srcRoot = join(repoRoot, 'src')
  const files = collectSourceFiles(srcRoot)
  const errors = []
  const graph = new Map()

  for (const file of files) {
    const rel = relative(repoRoot, file).replaceAll('\\', '/')
    if (/^src\/components\/common\/Ai[^/]+$/.test(rel)) {
      errors.push(`${rel}: AI 业务组件禁止放入 src/components/common/，请归入 src/components/ai/`)
    }
    const text = readFileSync(file, 'utf8')
    const { staticSpecifiers, allSpecifiers } = extractSpecifiers(text)
    const staticImports = []

    for (const specifier of allSpecifiers) {
      const target = resolveSource(srcRoot, file, specifier)
      const tgtRel = target ? relative(repoRoot, target).replaceAll('\\', '/') : null
      const displayTarget = tgtRel ?? specifier

      if (isApiClientTarget(specifier, tgtRel) && !rel.startsWith('src/api/')) {
        errors.push(`${rel}: 禁止绕过领域 API 直接导入 ${displayTarget}`)
      }
      if (
        (rel.startsWith('src/utils/') || rel.startsWith('src/api/')) &&
        isStoreTarget(specifier, tgtRel)
      ) {
        errors.push(
          `${rel}: 基础层禁止反向依赖 Store ${displayTarget}，请通过类型下沉或桥接回调解耦`,
        )
      }
      if (
        (rel.startsWith('src/api/') ||
          rel.startsWith('src/components/') ||
          rel.startsWith('src/composables/') ||
          rel.startsWith('src/stores/') ||
          rel.startsWith('src/utils/')) &&
        isViewTarget(specifier, tgtRel)
      ) {
        errors.push(`${rel}: 基础层禁止反向依赖页面层 ${displayTarget}`)
      }
    }

    for (const specifier of staticSpecifiers) {
      const target = resolveSource(srcRoot, file, specifier)
      if (target) staticImports.push(target)
    }
    graph.set(file, staticImports)
  }

  const state = new Map()
  const stack = []
  const cycles = new Set()
  function visit(file) {
    if (state.get(file) === 2) return
    if (state.get(file) === 1) {
      const start = stack.indexOf(file)
      const cycle = [...stack.slice(start), file]
        .map((item) => relative(srcRoot, item).replaceAll('\\', '/'))
        .join(' -> ')
      cycles.add(cycle)
      return
    }
    state.set(file, 1)
    stack.push(file)
    for (const target of graph.get(file) ?? []) visit(target)
    stack.pop()
    state.set(file, 2)
  }
  for (const file of files) visit(file)
  for (const cycle of cycles) errors.push(`循环依赖: ${cycle}`)

  return { filesCount: files.length, errors }
}

export function main() {
  const { filesCount, errors } = checkArchitecture(defaultRoot)
  if (errors.length) {
    console.error('[architecture] 检查失败:')
    for (const error of errors) console.error(`- ${error}`)
    return 1
  }
  console.log(`[architecture] 通过，共检查 ${filesCount} 个源文件`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
