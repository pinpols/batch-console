import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import {
  compareTaskPerformance,
  extractTaskPerformanceEvents,
  summarizeTaskPerformance,
  validateTaskPerformanceEvent,
} from '../report-task-performance.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const reportScript = join(root, 'scripts/report-task-performance.mjs')

function event(overrides = {}) {
  const props = {
    kind: 'task-performance',
    metricVersion: 1,
    task: 'approval',
    phase: 'first-data',
    outcome: 'success',
    durationMs: 100,
    appVersion: '1.0.0',
    appGitSha: 'abc123',
    deviceClass: 'desktop',
    networkType: '4g',
    route: '/approvals',
    ...overrides,
  }
  return {
    type: 'route',
    name: `task-perf:${props.task}:${props.phase}`,
    props,
  }
}

test('校验允许固定字段并拒绝搜索词、租户或认证信息字段', () => {
  assert.equal(validateTaskPerformanceEvent(event()).props.task, 'approval')
  assert.throws(
    () => validateTaskPerformanceEvent(event({ keyword: 'private-search' })),
    /unexpected fields: keyword/,
  )
  assert.throws(
    () => validateTaskPerformanceEvent(event({ tenantId: 'tenant-a' })),
    /unexpected fields: tenantId/,
  )
  assert.throws(
    () => validateTaskPerformanceEvent(event({ authorization: 'Bearer secret' })),
    /unexpected fields: authorization/,
  )
  assert.throws(
    () => validateTaskPerformanceEvent(event({ route: '/approvals?keyword=secret' })),
    /unsafe route/,
  )
  assert.throws(
    () => validateTaskPerformanceEvent(event({ route: '/monitor/job-instances/1001' })),
    /unsafe route/,
  )
})

test('按版本、设备与网络分组计算样本、分位耗时和失败率', () => {
  const events = [
    event({ durationMs: 100 }),
    event({ durationMs: 300 }),
    event({ durationMs: 500, outcome: 'failure' }),
    event({ durationMs: 80, deviceClass: 'mobile', networkType: '3g', route: '/m/approvals' }),
    event({ durationMs: 260, appGitSha: 'def456' }),
  ]
  const summary = summarizeTaskPerformance([...events, { type: 'api', name: 'GET /api' }])
  assert.equal(summary.totalEvents, 5)
  const desktop = summary.groups.find((group) => group.appGitSha === 'abc123')
  assert.equal(desktop.samples, 3)
  assert.equal(desktop.failures, 1)
  assert.equal(desktop.failureRate, 0.3333)
  assert.equal(desktop.p50Ms, 300)
  assert.equal(desktop.p95Ms, 500)
  assert.ok(summary.groups.some((group) => group.deviceClass === 'mobile'))
})

test('基线对照按任务上下文对齐并输出差值，不做单次硬阈值判定', () => {
  const baseline = [event({ durationMs: 100 }), event({ durationMs: 200 })]
  const candidate = [
    event({ durationMs: 150, appGitSha: 'next', outcome: 'success' }),
    event({ durationMs: 350, appGitSha: 'next', outcome: 'failure' }),
  ]
  const rows = compareTaskPerformance(baseline, candidate)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].baseline.p50Ms, 100)
  assert.equal(rows[0].candidate.p50Ms, 150)
  assert.equal(rows[0].delta.p50Ms, 50)
  assert.equal(rows[0].delta.failureRate, 0.5)
})

test('提取输入时跳过非任务事件，遇到带敏感字段的任务事件直接报错', () => {
  const events = extractTaskPerformanceEvents([
    { type: 'route', name: '页面切换:审批中心', props: { from: '/ops/summary' } },
    event(),
  ])
  assert.equal(events.length, 1)
  assert.throws(
    () => extractTaskPerformanceEvents([event({ payloadJson: '{"secret":true}' })]),
    /unexpected fields: payloadJson/,
  )
})

test('CLI 写出 JSON 与 Markdown，并能读取基线目录', () => {
  const directory = mkdtempSync(join(tmpdir(), 'task-perf-report-'))
  try {
    const baselineDir = join(directory, 'baseline')
    const candidateDir = join(directory, 'candidate')
    const out = join(directory, 'summary.json')
    const markdown = join(directory, 'summary.md')
    mkdirSync(baselineDir, { recursive: true })
    mkdirSync(candidateDir, { recursive: true })
    writeFileSync(join(baselineDir, 'desktop.json'), JSON.stringify([event({ durationMs: 120 })]))
    writeFileSync(
      join(candidateDir, 'desktop.json'),
      JSON.stringify([event({ durationMs: 80, appGitSha: 'next' })]),
    )
    execFileSync(
      process.execPath,
      [
        reportScript,
        '--input',
        candidateDir,
        '--baseline',
        baselineDir,
        '--out',
        out,
        '--markdown',
        markdown,
      ],
      { encoding: 'utf8' },
    )
    const report = JSON.parse(readFileSync(out, 'utf8'))
    assert.equal(report.totalEvents, 1)
    assert.equal(report.comparison[0].delta.p50Ms, -40)
    const md = readFileSync(markdown, 'utf8')
    assert.match(md, /任务性能汇总/)
    assert.match(md, /基线对照/)
    assert.match(md, /approval/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
