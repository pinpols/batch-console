// 用途：验证前端 Vitest 耗时分片均衡与 P95 预算判定。
// 用法：node --test scripts/tests/balance-vitest-shards.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { collectShardTimings, evaluateBalance } from '../ci/balance-vitest-shards.mjs'

test('balances uneven Vitest shards using LPT within pr-normal budget', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fe-vitest-balance-'))
  try {
    mkdirSync(join(dir, 'shard-1'), { recursive: true })
    mkdirSync(join(dir, 'shard-2'), { recursive: true })
    writeFileSync(
      join(dir, 'shard-1/vitest.json'),
      JSON.stringify({
        testResults: [
          { name: 'src/a.test.ts', startTime: 1000, endTime: 41000, assertionResults: [{}] },
          { name: 'src/b.test.ts', startTime: 1000, endTime: 36000, assertionResults: [{}] },
        ],
      }),
      'utf8',
    )
    writeFileSync(
      join(dir, 'shard-2/vitest.json'),
      JSON.stringify({
        testResults: [
          { name: 'src/c.test.ts', startTime: 1000, endTime: 16000, assertionResults: [{}] },
          { name: 'src/d.test.ts', startTime: 1000, endTime: 11000, assertionResults: [{}] },
        ],
      }),
      'utf8',
    )
    const { timings, observedShards } = collectShardTimings(dir)
    const report = evaluateBalance(timings, {
      shardCount: 2,
      budgetProfile: 'pr-normal',
      observedShards,
    })
    assert.equal(report.total_files, 4)
    assert.equal(report.within_budget, true)
    assert.ok(report.imbalance_ratio <= 1.15)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('detects budget overrun when single test file exceeds P95 target', () => {
  const report = evaluateBalance([{ name: 'src/huge.test.ts', seconds: 350, tests: 10 }], {
    shardCount: 2,
    budgetProfile: 'pr-normal',
  })
  assert.equal(report.within_budget, false)
})
