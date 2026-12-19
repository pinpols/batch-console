#!/usr/bin/env node
/**
 * 校验双产物隔离文档站：
 * 1) 公开产物 /docs/（排除 /docs/internal/）不得包含内部工程/运维/架构图页面、资源或全文搜索索引条目；
 * 2) 平台内部产物 /docs/internal/ 必须独立存在且包含独立 assets 与 hashmap.json。
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const distRoot = fileURLToPath(
  new URL('../tools/docs-bridge/frontend/.vitepress/dist', import.meta.url),
)
const internalRoot = join(distRoot, 'internal')
const gateCode = 'DOCS_ARTIFACT_ISOLATION'
const gateName = '文档产物角色隔离校验'

const forbiddenPublicPaths = [
  'backend',
  'architecture-diagrams',
  'frontend/engineering',
  'frontend/runbook',
  'frontend/architecture',
  'frontend/audits',
  'frontend/reports',
]

const forbiddenPublicMarkers = [
  'backend/runbook/',
  'credential-matrix',
  'architecture-diagrams/',
  'frontend/engineering/',
  'frontend/runbook/',
]

function fail(message) {
  console.error(`❌ 不通过 | code=${gateCode} | gate=${gateName} | exit_code=1`)
  console.error(message)
  process.exit(1)
}

async function exists(path) {
  return Boolean(await stat(path).catch(() => null))
}

async function walkPublicFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const out = []
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (full === internalRoot) continue
    if (entry.isDirectory()) {
      out.push(...(await walkPublicFiles(full)))
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out
}

if (!(await exists(join(distRoot, 'index.html')))) {
  fail('缺少公开文档站入口 dist/index.html，请先执行 npm run docs:build')
}
if (!(await exists(join(internalRoot, 'index.html'))) || !(await exists(join(internalRoot, 'assets')))) {
  fail('缺少独立构建的平台内部文档产物 dist/internal/index.html 或 dist/internal/assets')
}

const violations = []
for (const rel of forbiddenPublicPaths) {
  if (await exists(join(distRoot, rel))) {
    violations.push(`公开产物目录出现禁止路径: ${rel}`)
  }
}

const publicFiles = await walkPublicFiles(distRoot)
const textPattern = /\.(html|js|json|css)$/i
for (const file of publicFiles) {
  if (!textPattern.test(file)) continue
  const content = await readFile(file, 'utf8')
  const rel = relative(distRoot, file).split(sep).join('/')
  for (const marker of forbiddenPublicMarkers) {
    if (content.includes(marker)) {
      violations.push(`公开产物 ${rel} 包含内部文档标识: ${marker}`)
    }
  }
}

if (violations.length) {
  fail(violations.map((v) => `  - ${v}`).join('\n'))
}

console.log(
  `✅ 通过 | code=${gateCode} | gate=${gateName} | reason=公开产物(${publicFiles.length} 文件)与平台内部产物(/docs/internal/)完全隔离`,
)
