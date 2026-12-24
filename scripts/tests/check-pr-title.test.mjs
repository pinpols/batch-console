import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { validatePrTitle } from '../ci/check-pr-title.mjs'

describe('check-pr-title', () => {
  it('accepts valid Conventional Commit and GitHub Revert PR titles', () => {
    for (const title of [
      'feat(ui): 支持报表导出上限提示',
      'fix: 修复日期区间控件换行',
      'perf(ci): 并行拆分前端 CI 长尾',
      'chore(deps)!: 升级 vite 至 8.x',
      'Revert "feat(ui): 支持报表导出上限提示"',
    ]) {
      assert.equal(validatePrTitle(title).valid, true, `expected valid: ${title}`)
    }
  })

  it('rejects empty or non-conventional PR titles', () => {
    for (const title of ['', '   ', 'update readme', 'feat:no-space', 'unknown(ci): bad type']) {
      assert.equal(validatePrTitle(title).valid, false, `expected invalid: ${title}`)
    }
  })
})
