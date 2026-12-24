import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  checkThresholds,
  main,
  mergeCoverageMaps,
  mergeVitestReports,
  summarizeCoverage,
} from '../ci/merge-vitest-shards.mjs'

describe('merge-vitest-shards', () => {
  it('merges vitest reports across shards and propagates failure', () => {
    const ok = mergeVitestReports([
      {
        numTotalTestSuites: 2,
        numPassedTestSuites: 2,
        numFailedTestSuites: 0,
        numPendingTestSuites: 0,
        numTotalTests: 10,
        numPassedTests: 10,
        numFailedTests: 0,
        numPendingTests: 0,
        startTime: 200,
        success: true,
        testResults: [{ name: 'a.test.ts' }],
      },
      {
        numTotalTestSuites: 3,
        numPassedTestSuites: 3,
        numFailedTestSuites: 0,
        numPendingTestSuites: 0,
        numTotalTests: 15,
        numPassedTests: 14,
        numFailedTests: 0,
        numPendingTests: 1,
        startTime: 100,
        success: true,
        testResults: [{ name: 'b.test.ts' }],
      },
    ])
    assert.equal(ok.success, true)
    assert.equal(ok.numTotalTests, 25)
    assert.equal(ok.numPassedTests, 24)
    assert.equal(ok.numPendingTests, 1)
    assert.equal(ok.startTime, 100)
    assert.equal(ok.testResults.length, 2)

    const failed = mergeVitestReports([
      { numTotalTests: 5, numPassedTests: 5, numFailedTests: 0, numPendingTests: 0, success: true },
      {
        numTotalTests: 5,
        numPassedTests: 4,
        numFailedTests: 1,
        numPendingTests: 0,
        success: false,
      },
    ])
    assert.equal(failed.success, false)
    assert.equal(failed.numFailedTests, 1)
  })

  it('merges overlapping file coverage counts and computes Istanbul percentages', () => {
    const fileEntryA = {
      path: '/repo/src/utils/a.ts',
      statementMap: {
        0: { start: { line: 1, column: 0 }, end: { line: 1, column: 10 } },
        1: { start: { line: 2, column: 0 }, end: { line: 2, column: 10 } },
      },
      fnMap: {
        0: { decl: { start: { line: 1, column: 0 }, end: { line: 1, column: 5 } } },
      },
      branchMap: {
        0: { loc: { start: { line: 2, column: 0 }, end: { line: 2, column: 8 } } },
      },
      s: { 0: 1, 1: 0 },
      f: { 0: 1 },
      b: { 0: [1, 0] },
    }
    const fileEntryB = {
      ...fileEntryA,
      s: { 0: 2, 1: 1 },
      f: { 0: 0 },
      b: { 0: [0, 3] },
    }
    const merged = mergeCoverageMaps([
      { '/repo/src/utils/a.ts': fileEntryA },
      { '/repo/src/utils/a.ts': fileEntryB },
    ])
    assert.deepEqual(merged['/repo/src/utils/a.ts'].s, { 0: 3, 1: 1 })
    assert.deepEqual(merged['/repo/src/utils/a.ts'].f, { 0: 1 })
    assert.deepEqual(merged['/repo/src/utils/a.ts'].b, { 0: [1, 3] })

    const summary = summarizeCoverage(merged)
    assert.equal(summary.statements.pct, 100)
    assert.equal(summary.branches.pct, 100)
    assert.equal(summary.functions.pct, 100)
    assert.equal(summary.lines.pct, 100)
    assert.deepEqual(
      checkThresholds(summary, { statements: 45, branches: 40, functions: 35, lines: 45 }),
      [],
    )
  })

  it('fails CLI with exit code 2 when any expected shard is missing and 1 when below threshold', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vitest-shards-'))
    try {
      const shard1 = join(dir, 'shards', 'shard-1')
      mkdirSync(join(shard1, 'coverage'), { recursive: true })
      writeFileSync(
        join(shard1, 'vitest.json'),
        JSON.stringify({
          numTotalTests: 1,
          numPassedTests: 1,
          numFailedTests: 0,
          numPendingTests: 0,
          success: true,
        }),
      )
      writeFileSync(
        join(shard1, 'coverage', 'coverage-final.json'),
        JSON.stringify({
          '/repo/src/utils/low.ts': {
            path: '/repo/src/utils/low.ts',
            statementMap: {
              0: { start: { line: 1, column: 0 }, end: { line: 1, column: 5 } },
              1: { start: { line: 2, column: 0 }, end: { line: 2, column: 5 } },
              2: { start: { line: 3, column: 0 }, end: { line: 3, column: 5 } },
            },
            fnMap: {},
            branchMap: {},
            s: { 0: 1, 1: 0, 2: 0 },
            f: {},
            b: {},
          },
        }),
      )

      const missingExit = main([
        '--shards-dir',
        join(dir, 'shards'),
        '--expected-shards',
        '2',
        '--out-vitest',
        join(dir, 'out', 'vitest.json'),
        '--out-coverage',
        join(dir, 'out', 'coverage-final.json'),
      ])
      assert.equal(missingExit, 2)

      const lowExit = main([
        '--shards-dir',
        join(dir, 'shards'),
        '--expected-shards',
        '1',
        '--out-vitest',
        join(dir, 'out', 'vitest.json'),
        '--out-coverage',
        join(dir, 'out', 'coverage-final.json'),
        '--statements',
        '45',
        '--lines',
        '45',
      ])
      assert.equal(lowExit, 1)

      const mergedOut = JSON.parse(readFileSync(join(dir, 'out', 'vitest.json'), 'utf8'))
      assert.equal(mergedOut.numPassedTests, 1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
