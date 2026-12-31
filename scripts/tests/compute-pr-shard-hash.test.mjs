// 用途：验证 PR 分片缓存指纹覆盖构建/可靠性/单测真实输入，且缺失路径 fail-closed 报错。
// 用法：node --test scripts/tests/compute-pr-shard-hash.test.mjs

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  SHARD_DEFINITIONS,
  computeShardFingerprint,
  listTreeEntries,
} from '../ci/compute-pr-shard-hash.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

function git(cwd, args) {
  const env = { ...process.env }
  // 在 pre-commit / worktree 钩子环境下剥离外层 GIT_* 变量，避免污染临时测试仓库
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
    'GIT_COMMON_DIR',
  ]) {
    delete env[key]
  }
  return execFileSync('git', args, { cwd, env, encoding: 'utf8' })
}

function writeAndCommit(repoDir, relPath, content, message) {
  const abs = path.join(repoDir, relPath)
  mkdirSync(path.dirname(abs), { recursive: true })
  writeFileSync(abs, content, 'utf8')
  git(repoDir, ['add', relPath])
  git(repoDir, ['commit', '-m', message])
}

function createFixtureRepo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pr-shard-hash-'))
  git(dir, ['init', '-b', 'main'])
  git(dir, ['config', 'user.email', 'ci-test@example.com'])
  git(dir, ['config', 'user.name', 'CI Test'])

  const requiredFiles = [
    'package.json',
    'package-lock.json',
    '.node-version',
    'tsconfig.json',
    'tsconfig.app.json',
    'tsconfig.node.json',
    'tsconfig.e2e.json',
    'vite.config.ts',
    'index.html',
    'public/app-bootstrap.js',
    '.github/workflows/pr-gate.yml',
    'scripts/ci/compute-pr-shard-hash.mjs',
    'scripts/ci/run-gate.sh',
    'scripts/lib/gate-result.sh',
    'scripts/ci/merge-vitest-shards.mjs',
    'scripts/check-diff-coverage.mjs',
    'scripts/test-unit.sh',
    'scripts/check-release-compatibility.mjs',
    'scripts/check-bundle-size.mjs',
    'scripts/run-playwright.mjs',
    'scripts/report-task-performance.mjs',
    'nginx/default.conf.template',
    'playwright.config.cjs',
    'playwright.reliability.config.cjs',
    'playwright.critical-mock.config.cjs',
    'playwright.ui-harness.config.cjs',
    'scripts/ci/classify-pr-scope.mjs',
    'src/App.vue',
    'src/App.test.ts',
    'e2e/performance-tasks.spec.ts',
    'e2e/fixtures/runtime-progress/throttledObjectProxy.mjs',
    'e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts',
    'docs/reports/2026-12-26-code-engineering-review.md',
  ]
  for (const rel of requiredFiles) {
    const abs = path.join(dir, rel)
    mkdirSync(path.dirname(abs), { recursive: true })
    writeFileSync(abs, `initial:${rel}\n`, 'utf8')
  }
  git(dir, ['add', '.'])
  git(dir, ['commit', '-m', 'init'])
  return dir
}

test('仓库中全部已声明分片输入路径均真实存在，不发生静默遗漏', () => {
  for (const shard of Object.keys(SHARD_DEFINITIONS)) {
    const res = computeShardFingerprint({
      repoRoot: REPO_ROOT,
      shard,
      eventName: 'pull_request',
      prNumber: '575',
      baseSha: 'a6256c5be0000000000000000000000000000000',
    })
    assert.equal(res.eligible, true)
    assert.ok(res.key.includes(`-${shard}-`), `${shard} key should include shard name`)
  }
})

test('listTreeEntries 遇到不存在的声明路径时 fail-closed 抛出错误', () => {
  assert.throws(
    () => listTreeEntries(REPO_ROOT, ['package.json', 'scripts/does-not-exist-compat.mjs']),
    /缺失路径/,
  )
})

test('非 PR 事件 fail-closed 禁用分片缓存复用', () => {
  const repoDir = createFixtureRepo()
  try {
    for (const eventName of ['push', 'merge_group', 'workflow_dispatch']) {
      const res = computeShardFingerprint({
        repoRoot: repoDir,
        shard: 'unit-s1',
        eventName,
        prNumber: '12',
        baseSha: 'abcdef123456',
      })
      assert.equal(res.eligible, false)
      assert.equal(res.key, '')
    }
  } finally {
    rmSync(repoDir, { recursive: true, force: true })
  }
})

test('原隔离语义：单测文件不影响 reliability，e2e spec 不影响 unit/build，base_sha 变化使全部分片失效', () => {
  const repoDir = createFixtureRepo()
  try {
    const opts = {
      repoRoot: repoDir,
      eventName: 'pull_request',
      prNumber: '12',
      baseSha: '11111111aaaa',
    }
    const relBeforeUnit = computeShardFingerprint({ ...opts, shard: 'reliability-s1' }).key
    const unitBeforeUnit = computeShardFingerprint({ ...opts, shard: 'unit-s1' }).key
    writeAndCommit(repoDir, 'src/App.test.ts', 'export const t = 2\n', 'edit unit test')
    assert.equal(computeShardFingerprint({ ...opts, shard: 'reliability-s1' }).key, relBeforeUnit)
    assert.notEqual(computeShardFingerprint({ ...opts, shard: 'unit-s1' }).key, unitBeforeUnit)

    const unitBeforeE2e = computeShardFingerprint({ ...opts, shard: 'unit-s1' }).key
    const buildBeforeE2e = computeShardFingerprint({ ...opts, shard: 'build' }).key
    const relBeforeE2e = computeShardFingerprint({ ...opts, shard: 'reliability-s1' }).key
    writeAndCommit(repoDir, 'e2e/performance-tasks.spec.ts', 'export const p = 2\n', 'edit e2e')
    assert.equal(computeShardFingerprint({ ...opts, shard: 'unit-s1' }).key, unitBeforeE2e)
    assert.equal(computeShardFingerprint({ ...opts, shard: 'build' }).key, buildBeforeE2e)
    assert.notEqual(computeShardFingerprint({ ...opts, shard: 'reliability-s1' }).key, relBeforeE2e)

    const unitNewBase = computeShardFingerprint({
      ...opts,
      baseSha: '22222222bbbb',
      shard: 'unit-s1',
    }).key
    assert.notEqual(unitBeforeE2e, unitNewBase)
  } finally {
    rmSync(repoDir, { recursive: true, force: true })
  }
})

test('修改构建、可靠性、gate-result.sh 与运行进度夹具真实输入时对应分片缓存键失效，纯报告修改保持不变', () => {
  const repoDir = createFixtureRepo()
  try {
    const baseOpts = {
      repoRoot: repoDir,
      eventName: 'pull_request',
      prNumber: '575',
      baseSha: '1111111122222222333333334444444455555555',
    }
    const keyOf = (shard) => computeShardFingerprint({ ...baseOpts, shard }).key

    // 0. 修改 scripts/lib/gate-result.sh → 所有 7 个分片缓存键均必须失效
    const beforeGateLib = Object.fromEntries(
      Object.keys(SHARD_DEFINITIONS).map((s) => [s, keyOf(s)]),
    )
    writeAndCommit(repoDir, 'scripts/lib/gate-result.sh', '# gate lib v2\n', 'gate lib')
    for (const shard of Object.keys(SHARD_DEFINITIONS)) {
      assert.notEqual(
        keyOf(shard),
        beforeGateLib[shard],
        `${shard} should invalidate on gate-result.sh`,
      )
    }

    // 1. 修改 scripts/check-release-compatibility.mjs → build 键必须变化
    const buildBefore = keyOf('build')
    writeAndCommit(repoDir, 'scripts/check-release-compatibility.mjs', 'updated-1\n', 'compat')
    assert.notEqual(keyOf('build'), buildBefore)

    // 2. 修改 nginx/default.conf.template → build 键必须变化
    const buildBeforeNginx = keyOf('build')
    writeAndCommit(repoDir, 'nginx/default.conf.template', 'server {}\n', 'nginx')
    assert.notEqual(keyOf('build'), buildBeforeNginx)

    // 3. 修改 playwright.reliability.config.cjs 与 scripts/run-playwright.mjs → reliability-s1/s2 键变化
    const rel1Before = keyOf('reliability-s1')
    const rel2Before = keyOf('reliability-s2')
    writeAndCommit(
      repoDir,
      'playwright.reliability.config.cjs',
      'module.exports = { a: 1 }\n',
      'pw',
    )
    assert.notEqual(keyOf('reliability-s1'), rel1Before)
    assert.notEqual(keyOf('reliability-s2'), rel2Before)

    const rel1BeforeRunner = keyOf('reliability-s1')
    writeAndCommit(repoDir, 'scripts/run-playwright.mjs', 'export const v = 2\n', 'runner')
    assert.notEqual(keyOf('reliability-s1'), rel1BeforeRunner)

    // 3b. 修改 playwright.critical-mock.config.cjs 与 playwright.ui-harness.config.cjs → reliability-s1/s2 变化，unit-s1/build 不变
    const rel1BeforeCritical = keyOf('reliability-s1')
    const rel2BeforeCritical = keyOf('reliability-s2')
    const unitBeforeCritical = keyOf('unit-s1')
    const buildBeforeCritical = keyOf('build')
    writeAndCommit(
      repoDir,
      'playwright.critical-mock.config.cjs',
      'module.exports = { workers: 1 }\n',
      'critical mock config',
    )
    assert.notEqual(keyOf('reliability-s1'), rel1BeforeCritical)
    assert.notEqual(keyOf('reliability-s2'), rel2BeforeCritical)
    assert.equal(keyOf('unit-s1'), unitBeforeCritical)
    assert.equal(keyOf('build'), buildBeforeCritical)

    const rel2BeforeHarness = keyOf('reliability-s2')
    const unitBeforeHarness = keyOf('unit-s1')
    writeAndCommit(
      repoDir,
      'playwright.ui-harness.config.cjs',
      'module.exports = { workers: 1 }\n',
      'ui harness config',
    )
    assert.notEqual(keyOf('reliability-s2'), rel2BeforeHarness)
    assert.equal(keyOf('unit-s1'), unitBeforeHarness)

    // 4. 修改运行进度单测文件 → unit-s1 变化，reliability-s1 不变
    const unitBeforeTest = keyOf('unit-s1')
    const relBeforeTest = keyOf('reliability-s1')
    writeAndCommit(
      repoDir,
      'e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts',
      'test("v2", () => {})\n',
      'unit test',
    )
    assert.notEqual(keyOf('unit-s1'), unitBeforeTest)
    assert.equal(keyOf('reliability-s1'), relBeforeTest)

    // 5. 修改运行进度夹具实现 → unit-s1 与 reliability-s1 均变化
    const unitBeforeFixture = keyOf('unit-s1')
    const relBeforeFixture = keyOf('reliability-s1')
    writeAndCommit(
      repoDir,
      'e2e/fixtures/runtime-progress/throttledObjectProxy.mjs',
      'export const throttle = 2\n',
      'fixture',
    )
    assert.notEqual(keyOf('unit-s1'), unitBeforeFixture)
    assert.notEqual(keyOf('reliability-s1'), relBeforeFixture)

    // 6. 纯报告文档变更 → 所有分片缓存键均保持不变
    const snapshotBeforeDoc = {
      unit: keyOf('unit-s1'),
      build: keyOf('build'),
      rel1: keyOf('reliability-s1'),
      rel2: keyOf('reliability-s2'),
    }
    writeAndCommit(
      repoDir,
      'docs/reports/2026-12-26-code-engineering-review.md',
      'report updated\n',
      'docs report',
    )
    assert.equal(keyOf('unit-s1'), snapshotBeforeDoc.unit)
    assert.equal(keyOf('build'), snapshotBeforeDoc.build)
    assert.equal(keyOf('reliability-s1'), snapshotBeforeDoc.rel1)
    assert.equal(keyOf('reliability-s2'), snapshotBeforeDoc.rel2)
    // 7. reliability 分片的 run-reliability / run-critical-e2e 执行开关变化必须使缓存键失效，防止跳过关键 E2E
    const relOffKey = computeShardFingerprint({
      ...baseOpts,
      shard: 'reliability-s1',
      runReliability: true,
      runCriticalE2e: false,
    }).key
    const relOnKey = computeShardFingerprint({
      ...baseOpts,
      shard: 'reliability-s1',
      runReliability: true,
      runCriticalE2e: true,
    }).key
    const relOnlyCriticalKey = computeShardFingerprint({
      ...baseOpts,
      shard: 'reliability-s1',
      runReliability: false,
      runCriticalE2e: true,
    }).key
    assert.notEqual(relOffKey, relOnKey)
    assert.notEqual(relOnKey, relOnlyCriticalKey)
  } finally {
    rmSync(repoDir, { recursive: true, force: true })
  }
})
