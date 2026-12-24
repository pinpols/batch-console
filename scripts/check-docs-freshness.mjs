#!/usr/bin/env node
// 用途：检查文档索引覆盖与索引状态描述是否过时，避免过时/孤立文档残留。
// 用法：在仓库根目录执行 npm run check:docs-freshness（测试使用 npm run test:docs-freshness）。
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkDocsFreshness } from './lib/docs-freshness.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export function collectTrackedDocs(cwd = root) {
  const output = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'docs'],
    {
      cwd,
      encoding: 'utf8',
    },
  )
  return output.split('\0').filter(Boolean)
}

export function main() {
  const trackedFiles = collectTrackedDocs()
  const { errors, indexedDocs, checkedIndexes } = checkDocsFreshness({
    trackedFiles,
    readFile: (path) => {
      try {
        return readFileSync(join(root, path), 'utf8')
      } catch {
        return null
      }
    },
  })
  if (errors.length > 0) {
    console.error(`[docs-freshness] 检查失败: ${errors.length} 项`)
    for (const error of errors) console.error(`- ${error}`)
    return 1
  }
  console.log(
    `[docs-freshness] 通过：检查 ${checkedIndexes} 个索引文件（${indexedDocs} 条文档链接）及工程/报告/审计索引覆盖`,
  )
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main())
}
