// 用途：验证前端 PR 变更范围细粒度分类与按需门禁路由（含 fail-closed 边界）。
// 用法：node --test scripts/tests/classify-pr-scope.test.mjs

import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyPaths, fullFallbackResult } from '../ci/classify-pr-scope.mjs'

test('docs-only PR skips all heavy jobs and fast lint', () => {
  const res = classifyPaths(['docs/runbook/ci.md', 'changelog.d/note.md', '.agents/skills/a/SKILL.md'])
  assert.equal(res['docs-only'], true)
  assert.equal(res['workflow-only'], false)
  assert.equal(res['docker-relevant'], false)
  assert.equal(res['run-fast-lint'], false)
  assert.equal(res['run-unit'], false)
  assert.equal(res['run-build'], false)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('workflow-only PR skips unit, build, reliability, openapi drift, and npm audit', () => {
  const res = classifyPaths(['.github/workflows/pr-gate.yml'])
  assert.equal(res['docs-only'], false)
  assert.equal(res['workflow-only'], true)
  assert.equal(res['run-fast-lint'], false)
  assert.equal(res['run-unit'], false)
  assert.equal(res['run-build'], false)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('static PWA assets + changelog only runs fast-lint and build, skipping unit and reliability', () => {
  const res = classifyPaths(['public/icons/icon-512.png', 'changelog.d/pwa-icons.md'])
  assert.equal(res['docs-only'], false)
  assert.equal(res['workflow-only'], false)
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-unit'], false)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('public runtime JS (app-bootstrap.js) is treated as app-code, not static asset', () => {
  const res = classifyPaths(['public/app-bootstrap.js'])
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
})

test('unit-test-only PR skips reliability, openapi drift, and npm audit while keeping typecheck/build and unit', () => {
  const res = classifyPaths(['src/composables/useFestivalAtmosphere.test.ts'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('i18n-only PR runs fast-lint, unit, and build but skips reliability, openapi drift, and npm audit', () => {
  const res = classifyPaths(['src/locales/zh-CN.ts', 'src/locales/en-US.ts'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('e2e-only PR runs fast-lint and reliability, skipping unit and build', () => {
  const res = classifyPaths(['e2e/reliability-performance.spec.ts'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-reliability'], true)
  assert.equal(res['run-unit'], false)
  assert.equal(res['run-build'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('runtime-progress Vitest test triggers unit and build without misrouting to reliability', () => {
  const res = classifyPaths(['e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], false)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('runtime-progress fixture implementation triggers both unit and reliability', () => {
  const res = classifyPaths(['e2e/fixtures/runtime-progress/throttledObjectProxy.mjs'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
})

test('regular UI component change runs unit, build, reliability but skips openapi drift and npm audit', () => {
  const res = classifyPaths(['src/views/system/MePage.vue'])
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
  assert.equal(res['run-openapi-drift'], false)
  assert.equal(res['run-npm-audit'], false)
})

test('API/type change triggers openapi drift in addition to unit, build, and reliability', () => {
  const res = classifyPaths(['src/api/clusterDiagnostic.ts'])
  assert.equal(res['run-openapi-drift'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
  assert.equal(res['run-npm-audit'], false)
})

test('dependency change triggers all gates including npm audit, openapi drift, and docker-relevant', () => {
  const res = classifyPaths(['package-lock.json'])
  assert.equal(res['docker-relevant'], true)
  assert.equal(res['run-npm-audit'], true)
  assert.equal(res['run-openapi-drift'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
})

test('editing scope classifier itself fails closed to full gates', () => {
  const res = classifyPaths(['scripts/ci/classify-pr-scope.mjs'])
  assert.equal(res['docker-relevant'], true)
  assert.equal(res['run-fast-lint'], true)
  assert.equal(res['run-unit'], true)
  assert.equal(res['run-build'], true)
  assert.equal(res['run-reliability'], true)
  assert.equal(res['run-openapi-drift'], true)
})

test('editing scripts/lib/gate-result.sh triggers unit, build, and reliability (alone and combined)', () => {
  for (const files of [
    ['scripts/lib/gate-result.sh'],
    ['scripts/lib/gate-result.sh', 'docs/reports/2026-12-26-code-engineering-review.md'],
  ]) {
    const res = classifyPaths(files)
    assert.equal(res['docs-only'], false)
    assert.equal(res['run-fast-lint'], true)
    assert.equal(res['run-unit'], true)
    assert.equal(res['run-build'], true)
    assert.equal(res['run-reliability'], true)
  }
})

test('unknown path or empty list fails closed to all gates', () => {
  for (const res of [classifyPaths(['mystery-root-file.xyz']), classifyPaths([]), fullFallbackResult()]) {
    assert.equal(res['docs-only'], false)
    assert.equal(res['workflow-only'], false)
    assert.equal(res['docker-relevant'], true)
    assert.equal(res['run-fast-lint'], true)
    assert.equal(res['run-unit'], true)
    assert.equal(res['run-build'], true)
    assert.equal(res['run-reliability'], true)
    assert.equal(res['run-openapi-drift'], true)
    assert.equal(res['run-npm-audit'], true)
  }
})
