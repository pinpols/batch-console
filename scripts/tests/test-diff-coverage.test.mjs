// 用途：验证增量覆盖率对 diff 行号和 statementMap 的解析。
// 用法：在仓库根目录执行 node --test scripts/tests/test-diff-coverage.test.mjs。
import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

import { computeDiffCoverage, parseDiff } from '../check-diff-coverage.mjs'

const diff = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -0,0 +1,2 @@',
  '+export const a = 1',
  '+export const b = 2',
  '@@ -10,0 +13,1 @@',
  '+export const c = 3',
].join('\n')

const coverage = {
  [resolve('src/a.ts')]: {
    statementMap: {
      0: { start: { line: 1 }, end: { line: 1 } },
      1: { start: { line: 2 }, end: { line: 2 } },
      2: { start: { line: 13 }, end: { line: 13 } },
      3: { start: { line: 99 }, end: { line: 99 } },
    },
    s: { 0: 1, 1: 0, 2: 1, 3: 0 },
  },
}

test('解析新增行号', () => {
  const changes = parseDiff(diff)
  assert.deepEqual(
    [...changes.get('src/a.ts')].sort((a, b) => a - b),
    [1, 2, 13],
  )
})

test('只统计变更行的语句覆盖率', () => {
  const result = computeDiffCoverage(diff, coverage, 70)
  assert.equal(result.covered, 2)
  assert.equal(result.total, 3)
  assert.equal(result.passed, false)
})

test('没有可执行变更时视为通过', () => {
  const empty = computeDiffCoverage('', coverage, 70)
  assert.equal(empty.total, 0)
  assert.equal(empty.passed, true)
})

test('核心目录新增未测试文件必须计为 0% 覆盖并阻断（防止 0/0 假绿）', () => {
  const newUntestedFileDiff = [
    'diff --git a/src/utils/newFeature.ts b/src/utils/newFeature.ts',
    '--- /dev/null',
    '+++ b/src/utils/newFeature.ts',
    '@@ -0,0 +1,5 @@',
    '+// 注释行不计入可执行语句',
    '+export interface NewFeatureConfig { name: string }',
    '+export function runFeature(x: number) {',
    '+  return x + 1',
    '+}',
  ].join('\n')
  const res = computeDiffCoverage(newUntestedFileDiff, coverage, 70)
  assert.equal(res.covered, 0)
  assert.equal(res.total, 2)
  assert.equal(res.files['src/utils/newFeature.ts']?.uncoveredFile, true)
  assert.equal(res.passed, false)
})

test('核心目录仅含注释或纯类型的新增文件不误报', () => {
  const typesOnlyDiff = [
    'diff --git a/src/utils/typesOnly.ts b/src/utils/typesOnly.ts',
    '--- /dev/null',
    '+++ b/src/utils/typesOnly.ts',
    '@@ -0,0 +1,4 @@',
    '+// 仅类型声明',
    '+export type Foo = string',
    '+export interface Bar {',
    '+}',
  ].join('\n')
  const res = computeDiffCoverage(typesOnlyDiff, coverage, 70)
  assert.equal(res.total, 0)
  assert.equal(res.passed, true)
})

test('多行 interface / type alias / declare / 纯类型 import/export 不误判为未覆盖可执行行', () => {
  const multiLineTypesDiff = [
    'diff --git a/src/api/pureTypesContract.ts b/src/api/pureTypesContract.ts',
    '--- /dev/null',
    '+++ b/src/api/pureTypesContract.ts',
    '@@ -0,0 +1,16 @@',
    "+import type { Ref } from 'vue'",
    "+import { type ComputedRef } from 'vue'",
    '+export interface A {',
    '+  jobId: string',
    '+  meta?: {',
    '+    tenantId: number',
    '+  }',
    '+}',
    '+export type JobStatus =',
    "+  | 'PENDING'",
    "+  | 'RUNNING'",
    "+  | 'SUCCEEDED'",
    '+declare const __BUILD_META__: string',
    '+declare function legacyHook(id: string): void',
    '+export type { Ref, ComputedRef }',
    '+export { type A as JobIdentity }',
  ].join('\n')
  const res = computeDiffCoverage(multiLineTypesDiff, coverage, 70)
  assert.equal(res.total, 0)
  assert.equal(res.passed, true)
})

test('类型声明与真实可执行函数混排且无单测时，仅对可执行函数按 0% 阻断', () => {
  const mixedDiff = [
    'diff --git a/src/utils/mixedUntested.ts b/src/utils/mixedUntested.ts',
    '--- /dev/null',
    '+++ b/src/utils/mixedUntested.ts',
    '@@ -0,0 +1,8 @@',
    '+export interface A {',
    '+  jobId: string',
    '+}',
    '+export function formatJobId(input: A): string {',
    '+  const trimmed = input.jobId.trim()',
    '+  return trimmed.toUpperCase()',
    '+}',
  ].join('\n')
  const res = computeDiffCoverage(mixedDiff, coverage, 70)
  assert.equal(res.covered, 0)
  assert.equal(res.total, 3)
  assert.equal(res.files['src/utils/mixedUntested.ts']?.uncoveredFile, true)
  assert.equal(res.passed, false)
})

test('TypeScript enum 走统一 AST 解析计入可执行行（不依赖 Node strip-only 模式）', () => {
  const enumDiff = [
    'diff --git a/src/utils/jobEnum.ts b/src/utils/jobEnum.ts',
    '--- /dev/null',
    '+++ b/src/utils/jobEnum.ts',
    '@@ -0,0 +1,5 @@',
    '+export enum JobPhase {',
    "+  Ready = 'READY',",
    "+  Done = 'DONE',",
    '+}',
    '+export interface PhaseInfo { phase: JobPhase }',
  ].join('\n')
  const res = computeDiffCoverage(enumDiff, coverage, 70)
  assert.equal(res.covered, 0)
  assert.equal(res.total, 1)
  assert.equal(res.passed, false)
})
