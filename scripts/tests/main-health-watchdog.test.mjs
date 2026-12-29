// 用途：验证前端主干 Full CI 漏触发守护、四态健康 fail-closed 与红灯撤销已登记自动合并逻辑。
// 用法：node --test scripts/tests/main-health-watchdog.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  classifyMainHealth,
  evaluateAutomerge,
  evaluateWatchdog,
  selectPrsToRevokeAutomerge,
} from '../ci/check-main-full-gate-health.mjs'

test('dispatches missing full-ci-gate when non-docs HEAD has 0 runs past grace', () => {
  const res = evaluateWatchdog({
    headSha: 'f4343238'.padEnd(40, '0'),
    headCommittedAt: '2026-12-29T11:45:00Z',
    changedFiles: ['src/views/system/MePage.vue'],
    runs: [],
    now: new Date('2026-12-29T12:00:00Z'),
  })
  assert.equal(res.needs_dispatch, true)
  assert.equal(res.requires_full, true)
})

test('skips dispatch for docs-only HEAD or active in-progress run', () => {
  const docs = evaluateWatchdog({
    headSha: 'a'.repeat(40),
    headCommittedAt: '2026-12-29T11:40:00Z',
    changedFiles: ['docs/runbook/ci.md'],
    runs: [],
    now: new Date('2026-12-29T12:00:00Z'),
  })
  assert.equal(docs.needs_dispatch, false)
  assert.equal(docs.requires_full, false)

  const active = evaluateWatchdog({
    headSha: 'a'.repeat(40),
    headCommittedAt: '2026-12-29T11:40:00Z',
    changedFiles: ['src/App.vue'],
    runs: [{ id: 1, head_sha: 'b'.repeat(40), status: 'in_progress', conclusion: null }],
    now: new Date('2026-12-29T12:00:00Z'),
  })
  assert.equal(active.needs_dispatch, false)
  assert.equal(active.main_health, 'pending')
})

test('automerge enforces four states and fails closed on API error, empty, or pending main run', () => {
  assert.equal(evaluateAutomerge({ apiStatus: 'error', prLabels: [] }).allow_automerge, false)
  assert.equal(evaluateAutomerge({ latestConclusion: '', prLabels: [] }).allow_automerge, false)
  assert.equal(evaluateAutomerge({ mainHealth: 'pending', prLabels: [] }).allow_automerge, false)
  assert.equal(evaluateAutomerge({ mainHealth: 'healthy', prLabels: [] }).allow_automerge, true)

  const activeAfterSuccess = classifyMainHealth(
    [
      { id: 2, status: 'in_progress', conclusion: null },
      { id: 1, status: 'completed', conclusion: 'success' },
    ],
    { apiOk: true },
  )
  assert.equal(activeAfterSuccess.mainHealth, 'pending')
  assert.equal(
    evaluateAutomerge({ mainHealth: activeAfterSuccess.mainHealth, prLabels: [] }).allow_automerge,
    false,
  )

  const redNormal = evaluateAutomerge({ mainHealth: 'red', prLabels: ['area/ui'] })
  assert.equal(redNormal.allow_automerge, false)

  const redRecovery = evaluateAutomerge({ mainHealth: 'red', prLabels: ['fix-main'] })
  assert.equal(redRecovery.allow_automerge, true)
  assert.equal(redRecovery.is_recovery, true)
})

test('selects only non-recovery auto-merge PRs targeting main to revoke on red main', () => {
  const numbers = selectPrsToRevokeAutomerge([
    { number: 601, base: { ref: 'main' }, auto_merge: { merge_method: 'squash' }, labels: [{ name: 'area/ci' }] },
    { number: 602, base: { ref: 'main' }, auto_merge: { merge_method: 'squash' }, labels: [{ name: 'hotfix' }] },
    { number: 603, base: { ref: 'main' }, auto_merge: null, labels: [] },
  ])
  assert.deepEqual(numbers, [601])
})
