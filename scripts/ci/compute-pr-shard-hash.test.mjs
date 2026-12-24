// 用途：验证前端 PR 分片输入指纹计算的确定性、隔离性与 fail-closed 行为。
// 用法：node --test scripts/ci/compute-pr-shard-hash.test.mjs

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { computeShardFingerprint } from './compute-pr-shard-hash.mjs'

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

function initRepo() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fe-pr-hash-'))
  git(root, 'init', '-q')
  writeFileSync(path.join(root, 'package.json'), '{"name":"demo"}\n')
  mkdirSync(path.join(root, 'src'), { recursive: true })
  mkdirSync(path.join(root, 'e2e'), { recursive: true })
  writeFileSync(path.join(root, 'src/App.vue'), '<template>hi</template>\n')
  writeFileSync(path.join(root, 'src/App.test.ts'), 'export const t = 1\n')
  writeFileSync(path.join(root, 'e2e/perf.spec.ts'), 'export const p = 1\n')
  git(root, 'add', '.')
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'init')
  return root
}

test('non-PR events fail closed', () => {
  const root = initRepo()
  try {
    for (const eventName of ['push', 'merge_group', 'workflow_dispatch']) {
      const res = computeShardFingerprint({
        repoRoot: root,
        shard: 'unit-s1',
        eventName,
        prNumber: '12',
        baseSha: 'abcdef123456',
      })
      assert.equal(res.eligible, false)
      assert.equal(res.key, '')
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('editing unit test does not invalidate Playwright reliability hash', () => {
  const root = initRepo()
  try {
    const relBefore = computeShardFingerprint({
      repoRoot: root,
      shard: 'reliability-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })
    const unitBefore = computeShardFingerprint({
      repoRoot: root,
      shard: 'unit-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })

    writeFileSync(path.join(root, 'src/App.test.ts'), 'export const t = 2\n')
    git(root, 'add', '.')
    git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'edit unit test')

    const relAfter = computeShardFingerprint({
      repoRoot: root,
      shard: 'reliability-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })
    const unitAfter = computeShardFingerprint({
      repoRoot: root,
      shard: 'unit-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })

    assert.equal(relBefore.key, relAfter.key)
    assert.notEqual(unitBefore.key, unitAfter.key)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('editing e2e spec does not invalidate unit or build hash, but base_sha change invalidates all', () => {
  const root = initRepo()
  try {
    const unitBefore = computeShardFingerprint({
      repoRoot: root,
      shard: 'unit-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })
    const relBefore = computeShardFingerprint({
      repoRoot: root,
      shard: 'reliability-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })

    writeFileSync(path.join(root, 'e2e/perf.spec.ts'), 'export const p = 2\n')
    git(root, 'add', '.')
    git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'edit e2e')

    const unitAfter = computeShardFingerprint({
      repoRoot: root,
      shard: 'unit-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })
    const relAfter = computeShardFingerprint({
      repoRoot: root,
      shard: 'reliability-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    })
    const unitNewBase = computeShardFingerprint({
      repoRoot: root,
      shard: 'unit-s1',
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '22222222bbbb',
    })

    assert.equal(unitBefore.key, unitAfter.key)
    assert.notEqual(relBefore.key, relAfter.key)
    assert.notEqual(unitBefore.key, unitNewBase.key)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
