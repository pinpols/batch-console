#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const assetDir = fileURLToPath(
  new URL('../tools/docs-bridge/frontend/.vitepress/dist/assets/', import.meta.url),
)
const maxRawBytes = 850_000
const maxGzipBytes = 220_000
const gateCode = 'DOCS_BUNDLE_SIZE'
const gateName = '统一文档站体积预算'

function pass(extra = '') {
  console.log(`✅ 通过 | code=${gateCode} | gate=${gateName}${extra}`)
}

function fail(message) {
  console.error(`❌ 不通过 | code=${gateCode} | gate=${gateName} | exit_code=1`)
  console.error(message)
  process.exit(1)
}

let files
try {
  files = await collectJavaScript(assetDir)
} catch {
  fail('未找到统一文档站产物，请先执行 npm run docs:build')
}

const violations = []
for (const name of files) {
  const content = await readFile(name)
  const gzipBytes = gzipSync(content).byteLength
  const isSearchIndex = name.includes('@localSearchIndex')
  // 单站索引覆盖两仓：产品指南保留全文，工程文档仅保留标题层级。
  // 2026-12-12 新增 AI 前后端设计审查与基线文档把索引 raw 推到约 4.50MB（gzip 约 1.24MB），预算放宽到 raw 4.8MB / gzip 1.35MB。
  const rawBudget = isSearchIndex ? 4_800_000 : maxRawBytes
  // VitePress 并发构建本地索引会改变记录顺序；相同 raw 大小的 gzip 结果实测可波动约 9 KB。
  const gzipBudget = isSearchIndex ? 1_350_000 : maxGzipBytes
  if (content.byteLength > rawBudget || gzipBytes > gzipBudget) {
    violations.push(`${name.slice(assetDir.length)}: raw=${content.byteLength}, gzip=${gzipBytes}`)
  }
}

if (violations.length) {
  console.error(`❌ 不通过 | code=${gateCode} | gate=${gateName} | exit_code=1`)
  console.error(
    '文档 JS chunk 超过通用预算(raw 850KB/gzip 220KB)或搜索索引预算(raw 4.8MB/gzip 1.35MB)',
  )
  violations.forEach((item) => console.error(`  - ${item}`))
  process.exit(1)
}

pass(' | reason=统一文档站 JS chunk 通过通用预算，搜索索引通过独立预算')

async function collectJavaScript(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return collectJavaScript(path)
      return entry.isFile() && entry.name.endsWith('.js') ? [path] : []
    }),
  )
  return nested.flat()
}
