#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const srcRoot = join(root, 'src')
const sourceExtensions = new Set(['.ts', '.tsx', '.vue'])
const files = []

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path)
    else if (sourceExtensions.has(extname(path)) && !path.endsWith('.test.ts')) files.push(path)
  }
}

walk(srcRoot)

const errors = []
const graph = new Map()
const viewFeatureGraph = new Map()
const importPattern =
  /^\s*(?:import|export)\s+(?:type\s+)?(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/gm

function resolveSource(from, specifier) {
  if (!specifier.startsWith('.') && !specifier.startsWith('@/')) return null
  const base = specifier.startsWith('@/')
    ? join(srcRoot, specifier.slice(2))
    : resolve(dirname(from), specifier)
  for (const candidate of [base, ...[...sourceExtensions].map((ext) => `${base}${ext}`)]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  for (const ext of sourceExtensions) {
    const candidate = join(base, `index${ext}`)
    if (existsSync(candidate)) return candidate
  }
  return null
}

for (const file of files) {
  const rel = relative(root, file).replaceAll('\\', '/')
  if (/^src\/components\/common\/Ai[^/]+$/.test(rel)) {
    errors.push(`${rel}: AI 业务组件禁止放入 src/components/common/，请归入 src/components/ai/`)
  }
  const text = readFileSync(file, 'utf8')
  const imports = []
  const srcViewMatch = rel.match(/^src\/views\/([^/]+)\//)
  for (const match of text.matchAll(importPattern)) {
    const specifier = match[1]
    if (specifier === '@/api/client' && !rel.startsWith('src/api/')) {
      errors.push(`${rel}: 禁止绕过领域 API 直接导入 @/api/client`)
    }
    if ((rel.startsWith('src/utils/') || rel.startsWith('src/api/')) && specifier.startsWith('@/stores/')) {
      errors.push(`${rel}: 基础层禁止反向依赖 Store ${specifier}，请通过类型下沉或桥接回调解耦`)
    }
    if (
      (rel.startsWith('src/api/') ||
        rel.startsWith('src/components/') ||
        rel.startsWith('src/composables/') ||
        rel.startsWith('src/stores/') ||
        rel.startsWith('src/utils/')) &&
      (specifier.startsWith('@/views/') || specifier.startsWith('@/views-mobile/'))
    ) {
      errors.push(`${rel}: 基础层禁止反向依赖页面层 ${specifier}`)
    }
    const target = resolveSource(file, specifier)
    if (target) {
      imports.push(target)
      if (srcViewMatch) {
        const tgtRel = relative(root, target).replaceAll('\\', '/')
        const tgtViewMatch = tgtRel.match(/^src\/views\/([^/]+)\//)
        if (tgtViewMatch && tgtViewMatch[1] !== srcViewMatch[1]) {
          errors.push(
            `${rel}: 禁止跨视图目录直接依赖 ${tgtRel}，请将共享组件/工具提升至 src/components/、src/composables/ 或 src/utils/`,
          )
        }
      }
    }
  }
  graph.set(file, imports)
}
const seenViewPairs = new Set()
for (const [srcFeature, targets] of viewFeatureGraph.entries()) {
  for (const tgtFeature of targets) {
    const pairKey = [srcFeature, tgtFeature].sort().join('<->')
    if (viewFeatureGraph.get(tgtFeature)?.has(srcFeature) && !seenViewPairs.has(pairKey)) {
      seenViewPairs.add(pairKey)
      errors.push(
        `跨视图双向耦合: src/views/${srcFeature} <-> src/views/${tgtFeature}，请将共享组件/工具提升至 src/components/ 或 src/utils/`,
      )
    }
  }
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

if (errors.length) {
  console.error('[architecture] 检查失败:')
  for (const error of errors) console.error(`- ${error}`)
  process.exit(1)
}
console.log(`[architecture] 通过，共检查 ${files.length} 个源文件`)
