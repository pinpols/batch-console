#!/usr/bin/env node
// 用途：校验 PR 标题符合 Conventional Commits 规范，保证 Squash 合入主干后的提交历史可机读。
// 用法：PR_TITLE="feat(ui): ..." node scripts/ci/check-pr-title.mjs（也可作为第一个命令行参数传入）。
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const CONVENTIONAL_TITLE_PATTERN =
  /^(feat|fix|perf|refactor|docs|test|chore|ci|build|style|revert)(\([a-z0-9._/-]+\))?!?: \S.+/
const REVERT_TITLE_PATTERN = /^Revert ".*"$/

export function validatePrTitle(title) {
  const normalized = typeof title === 'string' ? title.trim() : ''
  if (!normalized) {
    return { valid: false, reason: 'PR 标题为空' }
  }
  if (CONVENTIONAL_TITLE_PATTERN.test(normalized) || REVERT_TITLE_PATTERN.test(normalized)) {
    return { valid: true, reason: '' }
  }
  return {
    valid: false,
    reason:
      'PR 标题须符合 Conventional Commits，例如 "feat(scope): 简述"、"fix: 简述" 或 "chore(ci): 简述"',
  }
}

export function main(argv = process.argv.slice(2)) {
  const title = argv[0] ?? process.env.PR_TITLE ?? ''
  const result = validatePrTitle(title)
  if (!result.valid) {
    console.error(`[pr-title] 不通过：${result.reason}（当前标题: ${JSON.stringify(title)}）`)
    return 1
  }
  console.log(`[pr-title] 通过：${title.trim()}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
