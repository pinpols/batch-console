// 用途：验证前端 PR Gate 与 Full CI Gate 覆盖差异矩阵守卫的正反例。
// 用法：node --test scripts/tests/ci-gate-parity.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { validateParity } from '../check-ci-gate-parity.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

test('current repository coverage matrix matches workflows and required checks', () => {
  assert.deepEqual(validateParity(repoRoot), [])
})

test('detects unregistered full-ci job and missing required check name', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fe-ci-parity-'))
  try {
    mkdirSync(join(tmp, '.github/workflows'), { recursive: true })
    mkdirSync(join(tmp, 'docs/governance'), { recursive: true })
    writeFileSync(
      join(tmp, '.github/workflows/full-ci-gate.yml'),
      'jobs:\n  full-static:\n    name: Full / 01 Static\n  unregistered-job:\n    name: New Job\n',
      'utf8',
    )
    writeFileSync(
      join(tmp, '.github/workflows/pr-gate.yml'),
      'jobs:\n  pr-checks:\n    name: Gate / PR Lint & Build\n',
      'utf8',
    )
    writeFileSync(
      join(tmp, 'docs/governance/ci-gate-coverage-matrix.json'),
      JSON.stringify({
        required_checks: ['Gate / PR Lint & Build', 'Gate / Missing Check'],
        full_gate_jobs: {
          'full-static': {
            pr_coverage: 'required',
            pr_jobs: ['pr-checks'],
            rationale: 'PR 与 Full 同口径静态校验。',
          },
        },
      }),
      'utf8',
    )
    const errors = validateParity(tmp)
    assert.ok(errors.some((e) => e.includes('unregistered-job')))
    assert.ok(errors.some((e) => e.includes('Gate / Missing Check')))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('detects missing or unrouted critical_business_journeys paths', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fe-ci-parity-journeys-'))
  try {
    mkdirSync(join(tmp, '.github/workflows'), { recursive: true })
    mkdirSync(join(tmp, 'docs/governance'), { recursive: true })
    mkdirSync(join(tmp, 'src/views/system'), { recursive: true })
    writeFileSync(join(tmp, 'src/views/system/MePage.vue'), '<template></template>\n', 'utf8')
    writeFileSync(
      join(tmp, '.github/workflows/full-ci-gate.yml'),
      'jobs:\n  full-static:\n    name: Full / 01 Static\n',
      'utf8',
    )
    writeFileSync(
      join(tmp, '.github/workflows/pr-gate.yml'),
      'jobs:\n  pr-checks:\n    name: Gate / PR Lint & Build\n',
      'utf8',
    )
    writeFileSync(
      join(tmp, 'docs/governance/ci-gate-coverage-matrix.json'),
      JSON.stringify({
        required_checks: ['Gate / PR Lint & Build'],
        full_gate_jobs: {
          'full-static': {
            pr_coverage: 'required',
            pr_jobs: ['pr-checks'],
            rationale: 'PR 与 Full 同口径静态校验。',
          },
        },
        critical_business_journeys: [
          {
            id: 'broken-journey',
            name: '失效与未路由路径',
            paths: ['src/views/nonexistent/', 'src/views/system/'],
          },
        ],
      }),
      'utf8',
    )
    const errors = validateParity(tmp)
    assert.ok(errors.some((e) => e.includes('src/views/nonexistent/') && e.includes('不存在')))
    assert.ok(
      errors.some((e) => e.includes('src/views/system/') && e.includes('run-critical-e2e')),
    )
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
