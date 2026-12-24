#!/usr/bin/env node
// 用途：按 PR 变更文件与有效改动行数计算 size/* 与 area/* 标签（排除锁文件与生成类型噪音）。
// 用法：node scripts/ci/classify-pr-labels.mjs --files-json <gh-files.json>（输出 JSON 到 stdout）。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const IGNORED_SIZE_FILES = new Set(['package-lock.json', 'src/types/api.generated.ts'])

const AREA_RULES = [
  { label: 'area/desktop', pattern: /^(src\/views\/|src\/layout\/|src\/components\/)/ },
  { label: 'area/mobile', pattern: /^(src\/views-mobile\/|src\/layout-mobile\/)/ },
  { label: 'area/api', pattern: /^(src\/api\/|src\/types\/)/ },
  { label: 'area/e2e', pattern: /^(e2e\/|playwright.*\.cjs$)/ },
  { label: 'area/ci', pattern: /^(\.github\/|scripts\/)/ },
  { label: 'area/docs', pattern: /^(docs\/|changelog\.d\/|[^/]+\.md$)/ },
]

export const ALL_SIZE_LABELS = ['size/XS', 'size/S', 'size/M', 'size/L', 'size/XL']

export function computeSizeLabel(changedLines) {
  if (changedLines < 50) return 'size/XS'
  if (changedLines < 200) return 'size/S'
  if (changedLines < 500) return 'size/M'
  if (changedLines < 1000) return 'size/L'
  return 'size/XL'
}

export function classifyPrFiles(files) {
  let effectiveLines = 0
  const areas = new Set()
  for (const file of files || []) {
    const filename = file.filename || ''
    if (!IGNORED_SIZE_FILES.has(filename)) {
      effectiveLines += (Number(file.additions) || 0) + (Number(file.deletions) || 0)
    }
    for (const rule of AREA_RULES) {
      if (rule.pattern.test(filename)) areas.add(rule.label)
    }
  }
  const sizeLabel = computeSizeLabel(effectiveLines)
  return {
    effectiveLines,
    sizeLabel,
    areaLabels: [...areas].sort(),
    oversized: sizeLabel === 'size/XL',
  }
}

export function main(argv = process.argv.slice(2)) {
  const idx = argv.indexOf('--files-json')
  if (idx === -1 || !argv[idx + 1]) {
    console.error('[classify-pr-labels] 缺少 --files-json 参数')
    return 2
  }
  const files = JSON.parse(readFileSync(resolve(argv[idx + 1]), 'utf8'))
  const result = classifyPrFiles(files)
  process.stdout.write(`${JSON.stringify(result)}\n`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
