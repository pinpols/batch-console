import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { executeCleanup, formatBytes, planCleanup } from '../local/clean-local-artifacts.mjs'

describe('clean-local-artifacts', () => {
  it('plans only existing untracked paths and refuses to delete Git-tracked paths', () => {
    const dir = mkdtempSync(join(tmpdir(), 'clean-local-'))
    try {
      mkdirSync(join(dir, 'test-results'), { recursive: true })
      writeFileSync(join(dir, 'test-results', 'a.txt'), 'hello world')
      mkdirSync(join(dir, 'tracked-dir'), { recursive: true })
      writeFileSync(join(dir, 'tracked-dir', 'keep.txt'), 'important')

      const items = planCleanup(
        dir,
        ['test-results', 'tracked-dir', 'missing-dir'],
        (_repo, rel) => rel === 'tracked-dir',
      )
      assert.equal(items.length, 2)
      assert.equal(items[0].relPath, 'test-results')
      assert.equal(items[0].skippedTracked, false)
      assert.ok(items[0].sizeBytes > 0)
      assert.equal(items[1].relPath, 'tracked-dir')
      assert.equal(items[1].skippedTracked, true)

      const dry = executeCleanup(items, false)
      assert.equal(dry.deletedCount, 0)
      assert.equal(existsSync(join(dir, 'test-results')), true)

      const applied = executeCleanup(items, true)
      assert.equal(applied.deletedCount, 1)
      assert.equal(applied.skippedCount, 1)
      assert.equal(existsSync(join(dir, 'test-results')), false)
      assert.equal(existsSync(join(dir, 'tracked-dir', 'keep.txt')), true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('formats byte sizes cleanly', () => {
    assert.equal(formatBytes(512), '512 B')
    assert.equal(formatBytes(2048), '2.0 KB')
    assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB')
  })
})
