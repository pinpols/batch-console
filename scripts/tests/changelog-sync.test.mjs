import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { hasChangelogCoverage, isReleaseImpactFile } from '../check-changelog-sync.mjs'
import {
  collectFragments,
  insertIntoChangelog,
  main as assembleMain,
} from '../changelog-assemble.mjs'

describe('changelog fragment governance', () => {
  it('accepts either CHANGELOG.md or changelog.d/*.md fragment (excluding README.md)', () => {
    assert.equal(isReleaseImpactFile('src/App.vue'), true)
    assert.equal(isReleaseImpactFile('docs/runbook/ci.md'), false)

    assert.equal(hasChangelogCoverage(['src/App.vue']), false)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'changelog.d/README.md']), false)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'CHANGELOG.md']), true)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'changelog.d/559-export-tip.md']), true)
  })

  it('assembles fragments into CHANGELOG.md and removes consumed files on --apply', () => {
    const dir = mkdtempSync(join(tmpdir(), 'changelog-assemble-'))
    try {
      const fragDir = join(dir, 'changelog.d')
      const changelogPath = join(dir, 'CHANGELOG.md')
      mkdirSync(fragDir, { recursive: true })
      writeFileSync(join(fragDir, 'README.md'), '# ignore me\n')
      writeFileSync(join(fragDir, '01-a.md'), '- 优化报表导出上限提示\n')
      writeFileSync(join(fragDir, '02-b.md'), '修复日期区间控件换行\n')
      writeFileSync(changelogPath, '# Changelog\n\n## 2026-12-20\n\n- 旧记录\n')

      const collected = collectFragments(fragDir)
      assert.equal(collected.length, 2)
      assert.deepEqual(collected[1].lines, ['- 修复日期区间控件换行'])

      const preview = insertIntoChangelog(readFileSync(changelogPath, 'utf8'), '2026-12-24', [
        '- 优化报表导出上限提示',
      ])
      assert.ok(preview.indexOf('## 2026-12-24') < preview.indexOf('## 2026-12-20'))

      const unreleasedPreview = insertIntoChangelog(
        '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-12-01\n\n- 初始版本\n',
        '2026-12-24',
        ['- 优化报表导出上限提示'],
      )
      assert.ok(
        unreleasedPreview.indexOf('## [Unreleased]') < unreleasedPreview.indexOf('## 2026-12-24'),
      )
      assert.ok(
        unreleasedPreview.indexOf('## 2026-12-24') <
          unreleasedPreview.indexOf('## [1.0.0] - 2026-12-01'),
      )

      assert.equal(
        assembleMain([
          '--date',
          '2026-12-24',
          '--fragments-dir',
          fragDir,
          '--changelog',
          changelogPath,
          '--apply',
        ]),
        0,
      )
      const finalText = readFileSync(changelogPath, 'utf8')
      assert.ok(finalText.includes('## 2026-12-24'))
      assert.ok(finalText.includes('- 优化报表导出上限提示'))
      assert.ok(finalText.includes('- 修复日期区间控件换行'))
      assert.equal(existsSync(join(fragDir, '01-a.md')), false)
      assert.equal(existsSync(join(fragDir, '02-b.md')), false)
      assert.equal(existsSync(join(fragDir, 'README.md')), true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
