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
  for (const unitTestFile of [
    'src/composables/useFestivalAtmosphere.test.ts',
    'src/views/job/JobDetailPage.test.ts',
    'src/stores/tenant.test.ts',
    'src/components/PageHeader.test.ts',
  ]) {
    const res = classifyPaths([unitTestFile])
    assert.equal(res['run-fast-lint'], true, unitTestFile)
    assert.equal(res['run-unit'], true, unitTestFile)
    assert.equal(res['run-build'], true, unitTestFile)
    assert.equal(res['run-reliability'], false, unitTestFile)
    assert.equal(res['run-critical-e2e'], false, unitTestFile)
    assert.equal(res['run-openapi-drift'], false, unitTestFile)
    assert.equal(res['run-npm-audit'], false, unitTestFile)
  }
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
    assert.equal(res['risk-tier'], 'L3')
    assert.equal(res['run-fast-lint'], true)
    assert.equal(res['run-unit'], true)
    assert.equal(res['run-build'], true)
    assert.equal(res['run-reliability'], true)
    assert.equal(res['run-critical-e2e'], true)
    assert.equal(res['run-openapi-drift'], true)
    assert.equal(res['run-npm-audit'], true)
  }
})

test('classifies frontend L0/L1/L2/L3 risk tiers and critical business regression trigger', () => {
  assert.equal(classifyPaths(['docs/runbook/ci.md'])['risk-tier'], 'L0')
  assert.equal(classifyPaths(['src/views/system/MePage.vue'])['risk-tier'], 'L1')
  assert.equal(classifyPaths(['src/components/PageHeader.vue'])['risk-tier'], 'L2')
  assert.equal(classifyPaths(['src/api/job.ts'])['risk-tier'], 'L2')
  assert.equal(classifyPaths(['src/api/job.ts'])['run-critical-e2e'], true)

  for (const highRisk of [
    'src/router/index.ts',
    'src/stores/tenant.ts',
    'src/views/login/Login.vue',
    'src/views/job/JobDetailPage.vue',
    'src/views/workflow/WorkflowDesignerPage.vue',
    'src/views/approvals/ApprovalList.vue',
    'src/views/monitor/JobInstanceList.vue',
    'src/views/observability/AuditCenter.vue',
    'vite.config.ts',
  ]) {
    const res = classifyPaths([highRisk])
    assert.equal(res['risk-tier'], 'L3', `${highRisk} should be L3`)
    assert.equal(res['run-critical-e2e'], true, `${highRisk} should trigger critical E2E`)
  }

  for (const selfCritical of [
    'e2e/critical-business-mock.spec.ts',
    'playwright.critical-mock.config.cjs',
  ]) {
    const res = classifyPaths([selfCritical])
    assert.equal(res['run-critical-e2e'], true, `${selfCritical} should trigger critical E2E`)
    assert.equal(res['run-reliability'], true, `${selfCritical} should trigger reliability job`)
  }
})

test('container/Docker verification scripts and compose files set docker-relevant=true', () => {
  for (const dockerScript of [
    'scripts/ci/smoke-docker-image.sh',
    'scripts/check-security-headers.mjs',
    'scripts/check-container-governance.mjs',
    'scripts/tests/nginx-routing.test.mjs',
    'scripts/tests/dockerfile-healthcheck.test.mjs',
    'docker-compose.deploy.yml',
    '.github/workflows/build-image.yml',
  ]) {
    const res = classifyPaths([dockerScript])
    assert.equal(res['docker-relevant'], true, `${dockerScript} must set docker-relevant=true`)
  }
})

test('unrelated governance scripts and regular UI views keep docker-relevant=false', () => {
  for (const nonDockerPath of [
    'scripts/check-docs.mjs',
    'scripts/check-changelog-sync.mjs',
    'src/views/system/MePage.vue',
    'docs/runbook/ci.md',
  ]) {
    const res = classifyPaths([nonDockerPath])
    assert.equal(res['docker-relevant'], false, `${nonDockerPath} should keep docker-relevant=false`)
  }
})
