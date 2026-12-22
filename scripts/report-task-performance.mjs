#!/usr/bin/env node
// 用途：汇总前端任务性能事件，按版本、设备、网络输出耗时分布、失败率与基线对照。
// 用法：node scripts/report-task-performance.mjs --input <file-or-dir> [--baseline <file-or-dir>] [--out <json>] [--markdown <md>]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const ALLOWED_TASKS = new Set(['troubleshoot', 'approval', 'file-arrival'])
export const ALLOWED_PHASES = new Set([
  'first-data',
  'search-result',
  'detail-actionable',
  'disconnect-resync',
])
export const ALLOWED_OUTCOMES = new Set(['success', 'failure'])
export const ALLOWED_DEVICE_CLASSES = new Set(['desktop', 'mobile'])
export const ALLOWED_NETWORK_TYPES = new Set(['slow-2g', '2g', '3g', '4g', 'unknown'])
export const ALLOWED_PROPS = new Set([
  'kind',
  'metricVersion',
  'task',
  'phase',
  'outcome',
  'durationMs',
  'appVersion',
  'appGitSha',
  'deviceClass',
  'networkType',
  'route',
])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textValue(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error(`invalid task performance field ${field}`)
  }
  return value
}

/** 校验单条任务性能事件，拒绝任何固定字段之外的业务上下文或敏感字段。 */
export function validateTaskPerformanceEvent(input, index = 0) {
  const entry = isObject(input) ? input : {}
  const props = isObject(entry.props) ? entry.props : entry
  const keys = Object.keys(props)
  const extraKeys = keys.filter((key) => !ALLOWED_PROPS.has(key))
  if (extraKeys.length > 0) {
    throw new Error(`task performance event ${index} has unexpected fields: ${extraKeys.join(',')}`)
  }
  const name = typeof entry.name === 'string' ? entry.name : ''
  if (name && !name.startsWith('task-perf:')) {
    throw new Error(`task performance event ${index} has invalid name`)
  }
  if (props.kind !== 'task-performance') {
    throw new Error(`task performance event ${index} has invalid kind`)
  }
  if (props.metricVersion !== 1) {
    throw new Error(`task performance event ${index} has invalid metricVersion`)
  }
  if (!ALLOWED_TASKS.has(props.task)) {
    throw new Error(`task performance event ${index} has invalid task`)
  }
  if (!ALLOWED_PHASES.has(props.phase)) {
    throw new Error(`task performance event ${index} has invalid phase`)
  }
  if (!ALLOWED_OUTCOMES.has(props.outcome)) {
    throw new Error(`task performance event ${index} has invalid outcome`)
  }
  if (!ALLOWED_DEVICE_CLASSES.has(props.deviceClass)) {
    throw new Error(`task performance event ${index} has invalid deviceClass`)
  }
  if (!ALLOWED_NETWORK_TYPES.has(props.networkType)) {
    throw new Error(`task performance event ${index} has invalid networkType`)
  }
  if (
    typeof props.durationMs !== 'number' ||
    !Number.isFinite(props.durationMs) ||
    props.durationMs < 0 ||
    props.durationMs > 3_600_000
  ) {
    throw new Error(`task performance event ${index} has invalid durationMs`)
  }
  const appVersion = textValue(props.appVersion, 'appVersion', 40)
  const appGitSha = textValue(props.appGitSha, 'appGitSha', 40)
  const route = textValue(props.route, 'route', 120)
  if (!route.startsWith('/') || /[?#]/.test(route) || /[0-9]/.test(route)) {
    throw new Error(`task performance event ${index} has unsafe route`)
  }
  const expectedName = `task-perf:${props.task}:${props.phase}`
  if (name && name !== expectedName) {
    throw new Error(`task performance event ${index} name does not match task/phase`)
  }
  return {
    name: expectedName,
    props: {
      kind: 'task-performance',
      metricVersion: 1,
      task: props.task,
      phase: props.phase,
      outcome: props.outcome,
      durationMs: props.durationMs,
      appVersion,
      appGitSha,
      deviceClass: props.deviceClass,
      networkType: props.networkType,
      route,
    },
  }
}

function eventCollection(data) {
  if (Array.isArray(data)) return data
  if (!isObject(data)) return []
  if (Array.isArray(data.events)) return data.events
  if (Array.isArray(data.entries)) return data.entries
  return []
}

/** 从日志数组中提取并校验任务性能事件，忽略其他日志类型。 */
export function extractTaskPerformanceEvents(entries) {
  const result = []
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]
    if (!isObject(entry)) continue
    const props = isObject(entry.props) ? entry.props : entry
    const isTaskEvent =
      (typeof entry.name === 'string' && entry.name.startsWith('task-perf:')) ||
      props.kind === 'task-performance'
    if (!isTaskEvent) continue
    result.push(validateTaskPerformanceEvent(entry, index))
  }
  return result
}

export function readTaskPerformanceEvents(path) {
  const absolute = resolve(path)
  if (!existsSync(absolute)) throw new Error(`input not found: ${path}`)
  const stat = statSync(absolute)
  const files = stat.isDirectory()
    ? readdirSync(absolute)
        .filter((name) => extname(name) === '.json')
        .sort()
        .map((name) => join(absolute, name))
    : [absolute]
  const entries = []
  for (const file of files) {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    entries.push(...eventCollection(parsed))
  }
  return extractTaskPerformanceEvents(entries)
}

function percentile(sorted, ratio) {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))
  return sorted[index]
}

function summarizeGroups(events, keyParts) {
  const groups = new Map()
  for (const event of events) {
    const props = event.props
    const key = keyParts(props).join('|')
    let group = groups.get(key)
    if (!group) {
      group = {
        task: props.task,
        phase: props.phase,
        appVersion: props.appVersion,
        appGitSha: props.appGitSha,
        deviceClass: props.deviceClass,
        networkType: props.networkType,
        route: props.route,
        durations: [],
        successes: 0,
        failures: 0,
      }
      groups.set(key, group)
    }
    group.durations.push(props.durationMs)
    if (props.outcome === 'success') group.successes += 1
    else group.failures += 1
  }
  return [...groups.values()]
    .map((group) => {
      const durations = [...group.durations].sort((left, right) => left - right)
      const samples = durations.length
      return {
        task: group.task,
        phase: group.phase,
        appVersion: group.appVersion,
        appGitSha: group.appGitSha,
        deviceClass: group.deviceClass,
        networkType: group.networkType,
        route: group.route,
        samples,
        successes: group.successes,
        failures: group.failures,
        failureRate: Number((group.failures / samples).toFixed(4)),
        minMs: durations[0] ?? 0,
        p50Ms: percentile(durations, 0.5),
        p95Ms: percentile(durations, 0.95),
        maxMs: durations[durations.length - 1] ?? 0,
      }
    })
    .sort((left, right) =>
      [left.task, left.phase, left.appGitSha, left.deviceClass, left.networkType, left.route]
        .join('|')
        .localeCompare(
          [
            right.task,
            right.phase,
            right.appGitSha,
            right.deviceClass,
            right.networkType,
            right.route,
          ].join('|'),
        ),
    )
}

/** 按任务、阶段、版本、设备、网络与路由分组输出样本数、分位耗时和失败率。 */
export function summarizeTaskPerformance(entries) {
  const events = extractTaskPerformanceEvents(entries)
  return {
    totalEvents: events.length,
    groups: summarizeGroups(events, (props) => [
      props.task,
      props.phase,
      props.appVersion,
      props.appGitSha,
      props.deviceClass,
      props.networkType,
      props.route,
    ]),
  }
}

function compareKey(props) {
  return [props.task, props.phase, props.deviceClass, props.networkType, props.route].join('|')
}

function compactSummary(group) {
  return {
    samples: group.samples,
    successes: group.successes,
    failures: group.failures,
    failureRate: group.failureRate,
    p50Ms: group.p50Ms,
    p95Ms: group.p95Ms,
  }
}

/** 基线候选用相同任务与上下文维度对齐，仅输出差值，不在未校准前设置硬阈值。 */
export function compareTaskPerformance(baselineEntries, candidateEntries) {
  const baseline = extractTaskPerformanceEvents(baselineEntries)
  const candidate = extractTaskPerformanceEvents(candidateEntries)
  const baselineGroups = summarizeGroups(baseline, (props) => [
    props.task,
    props.phase,
    props.deviceClass,
    props.networkType,
    props.route,
  ])
  const candidateGroups = summarizeGroups(candidate, (props) => [
    props.task,
    props.phase,
    props.deviceClass,
    props.networkType,
    props.route,
  ])
  const baselineMap = new Map(baselineGroups.map((group) => [compareKey(group), group]))
  const candidateMap = new Map(candidateGroups.map((group) => [compareKey(group), group]))
  const keys = [...new Set([...baselineMap.keys(), ...candidateMap.keys()])].sort()
  return keys.map((key) => {
    const left = baselineMap.get(key)
    const right = candidateMap.get(key)
    const base = left ? compactSummary(left) : null
    const next = right ? compactSummary(right) : null
    return {
      task: left?.task ?? right?.task ?? '',
      phase: left?.phase ?? right?.phase ?? '',
      deviceClass: left?.deviceClass ?? right?.deviceClass ?? '',
      networkType: left?.networkType ?? right?.networkType ?? '',
      route: left?.route ?? right?.route ?? '',
      baseline: base,
      candidate: next,
      delta:
        base && next
          ? {
              samples: next.samples - base.samples,
              p50Ms: next.p50Ms - base.p50Ms,
              p95Ms: next.p95Ms - base.p95Ms,
              failureRate: Number((next.failureRate - base.failureRate).toFixed(4)),
            }
          : null,
    }
  })
}

function formatSummaryMarkdown(summary, comparison) {
  const lines = ['# 任务性能汇总', '', `事件样本数：${summary.totalEvents}`, '']
  lines.push(
    '| 任务 | 阶段 | 版本 | 提交 | 设备 | 网络 | 路由 | 样本 | 失败率 | p50(ms) | p95(ms) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  )
  for (const group of summary.groups) {
    lines.push(
      `| ${group.task} | ${group.phase} | ${group.appVersion} | ${group.appGitSha} | ${group.deviceClass} | ${group.networkType} | ${group.route} | ${group.samples} | ${group.failureRate} | ${group.p50Ms} | ${group.p95Ms} |`,
    )
  }
  if (comparison && comparison.length > 0) {
    lines.push(
      '',
      '## 基线对照',
      '',
      '仅展示同维度差值；耗时的环境波动预算需经重复校准后再收紧，不作为单次硬阈值。',
      '',
      '| 任务 | 阶段 | 设备 | 网络 | 路由 | 基线样本 | 候选样本 | Δp50(ms) | Δp95(ms) | Δ失败率 |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    )
    for (const row of comparison) {
      const base = row.baseline
      const next = row.candidate
      const delta = row.delta
      lines.push(
        `| ${row.task} | ${row.phase} | ${row.deviceClass} | ${row.networkType} | ${row.route} | ${base?.samples ?? '—'} | ${next?.samples ?? '—'} | ${delta?.p50Ms ?? '—'} | ${delta?.p95Ms ?? '—'} | ${delta?.failureRate ?? '—'} |`,
      )
    }
  }
  return `${lines.join('\n')}\n`
}

function parseCli(args) {
  const options = { inputs: [], baselines: [], out: '', markdown: '' }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--input') {
      const value = args[index + 1]
      if (!value) throw new Error('--input requires a path')
      options.inputs.push(value)
      index += 1
    } else if (arg === '--baseline') {
      const value = args[index + 1]
      if (!value) throw new Error('--baseline requires a path')
      options.baselines.push(value)
      index += 1
    } else if (arg === '--out') {
      const value = args[index + 1]
      if (!value) throw new Error('--out requires a path')
      options.out = value
      index += 1
    } else if (arg === '--markdown') {
      const value = args[index + 1]
      if (!value) throw new Error('--markdown requires a path')
      options.markdown = value
      index += 1
    } else if (!arg.startsWith('--')) {
      options.inputs.push(arg)
    } else {
      throw new Error(`unknown option: ${arg}`)
    }
  }
  if (options.inputs.length === 0) throw new Error('at least one --input path is required')
  return options
}

function writeOutput(path, content) {
  mkdirSync(dirname(resolve(path)), { recursive: true })
  writeFileSync(resolve(path), content)
}

export function main(argv = process.argv.slice(2)) {
  let options
  try {
    options = parseCli(argv)
  } catch (error) {
    console.error(`[task-performance] ${error.message}`)
    return 2
  }
  try {
    const candidateEvents = options.inputs.flatMap((path) => readTaskPerformanceEvents(path))
    const summary = summarizeTaskPerformance(candidateEvents)
    const baselineEvents = options.baselines.flatMap((path) => readTaskPerformanceEvents(path))
    const comparison =
      options.baselines.length > 0
        ? compareTaskPerformance(baselineEvents, candidateEvents)
        : null
    const report = {
      totalEvents: summary.totalEvents,
      groups: summary.groups,
      ...(comparison ? { comparison } : {}),
    }
    const markdown = formatSummaryMarkdown(summary, comparison)
    if (options.out) writeOutput(options.out, `${JSON.stringify(report, null, 2)}\n`)
    if (options.markdown) writeOutput(options.markdown, markdown)
    if (!options.out && !options.markdown) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    console.log(
      `[task-performance] events=${summary.totalEvents} groups=${summary.groups.length} baseline=${comparison ? comparison.length : 0}`,
    )
    return 0
  } catch (error) {
    console.error(`[task-performance] ${error.message}`)
    return 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
