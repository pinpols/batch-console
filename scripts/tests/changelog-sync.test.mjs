import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  hasChangelogCoverage,
  isReleaseImpactFile,
  resolveChangedFiles,
} from '../check-changelog-sync.mjs'
import {
  collectFragments,
  insertIntoChangelog,
  main as assembleMain,
} from '../changelog-assemble.mjs'

describe('changelog fragment governance', () => {
  it('accepts either CHANGELOG.md or changelog.d/*.md fragment (excluding README.md)', () => {
    assert.equal(isReleaseImpactFile('src/App.vue'), true)
    assert.equal(isReleaseImpactFile('index.html'), true)
    assert.equal(isReleaseImpactFile('vite.config.ts'), true)
    assert.equal(isReleaseImpactFile('docs/runbook/ci.md'), false)

    assert.equal(hasChangelogCoverage(['src/App.vue']), false)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'changelog.d/README.md']), false)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'CHANGELOG.md']), true)
    assert.equal(hasChangelogCoverage(['src/App.vue', 'changelog.d/559-export-tip.md']), true)
  })

  it('isolates local uncommitted changes and supports CHANGELOG_BASE_REF in merge_group', () => {
    // 本地存在未提交改动时，仅检查当前未提交文件，避免上一提交的 CHANGELOG.md 掩盖本次遗漏
    const localRes = resolveChangedFiles({
      env: {},
      gitFn: (args) => {
        if (args[0] === 'diff' && args[1] === '--name-only' && args.length === 2) {
          return 'src/App.vue\n'
        }
        if (args.includes('HEAD^...HEAD')) return 'CHANGELOG.md\n'
        return ''
      },
    })
    assert.equal(localRes.range, 'working-tree')
    assert.deepEqual(localRes.files, ['src/App.vue'])
    assert.equal(hasChangelogCoverage(localRes.files), false)

    // merge_group 或显式基线通过 CHANGELOG_BASE_REF 指定
    const mergeGroupRes = resolveChangedFiles({
      env: { CI: 'true', CHANGELOG_BASE_REF: 'abc1234' },
      gitFn: (args) => {
        assert.deepEqual(args, ['diff', '--name-only', 'abc1234...HEAD'])
        return 'vite.config.ts\nchangelog.d/fix.md\n'
      },
    })
    assert.equal(mergeGroupRes.range, 'abc1234...HEAD')
    assert.equal(hasChangelogCoverage(mergeGroupRes.files), true)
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
