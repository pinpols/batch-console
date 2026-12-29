#!/usr/bin/env node
// 用途：分析 Vitest 分片耗时分布与 P95 预算，并基于 LPT 算法生成均衡分片重分配建议。
// 用法：node scripts/ci/balance-vitest-shards.mjs --shards-dir <目录> [--shards 4] [--budget-profile pr-normal|pr-high|full]。
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const P95_BUDGETS_SECONDS = {
  'pr-normal': 300,
  'pr-high': 480,
  full: 720,
}

/**
 * 从 Vitest JSON 报告提取测试文件耗时清单。
 * @param {object} report
 */
export function extractFileTimings(report) {
  const results = Array.isArray(report?.testResults) ? report.testResults : []
  return results.map((entry) => {
    const start = Number(entry.startTime ?? 0)
    const end = Number(entry.endTime ?? 0)
    const ms = end >= start && start > 0 ? end - start : Number(entry.duration ?? 0)
    return {
      name: String(entry.name || 'unknown'),
      seconds: Number((Math.max(0, ms) / 1000).toFixed(3)),
      tests: Array.isArray(entry.assertionResults) ? entry.assertionResults.length : 0,
    }
  })
}

/**
 * 收集分片目录下的 vitest.json 测试文件耗时。
 * @param {string} shardsDir
 */
export function collectShardTimings(shardsDir) {
  if (!existsSync(shardsDir)) return { timings: [], observedShards: [] }
  const timings = []
  const observedShards = []

  const directVitest = join(shardsDir, 'vitest.json')
  if (existsSync(directVitest)) {
    const report = JSON.parse(readFileSync(directVitest, 'utf8'))
    const files = extractFileTimings(report)
    timings.push(...files)
    observedShards.push({
      shard: 'merged',
      seconds: Number(files.reduce((acc, f) => acc + f.seconds, 0).toFixed(3)),
      files: files.length,
    })
    return { timings, observedShards }
  }

  for (const entry of readdirSync(shardsDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (!entry.isDirectory()) continue
    const file = join(shardsDir, entry.name, 'vitest.json')
    if (!existsSync(file)) continue
    const report = JSON.parse(readFileSync(file, 'utf8'))
    const files = extractFileTimings(report)
    timings.push(...files)
    observedShards.push({
      shard: entry.name,
      seconds: Number(files.reduce((acc, f) => acc + f.seconds, 0).toFixed(3)),
      files: files.length,
    })
  }
  return { timings, observedShards }
}

/**
 * 使用最长处理时间优先（LPT）贪心算法重新规划均衡分片。
 */
export function computeLptShards(timings, shardCount = 4) {
  const count = Math.max(1, shardCount)
  const buckets = Array.from({ length: count }, (_, idx) => ({
    shard: idx + 1,
    total_seconds: 0,
    files: [],
  }))
  const sorted = [...timings].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name))
  for (const item of sorted) {
    let lightest = buckets[0]
    for (const bucket of buckets) {
      if (bucket.total_seconds < lightest.total_seconds) lightest = bucket
    }
    lightest.total_seconds = Number((lightest.total_seconds + item.seconds).toFixed(3))
    lightest.files.push(item.name)
  }
  return buckets
}

/**
 * 评估分片均衡度与 P95 预算达标情况。
 */
export function evaluateBalance(timings, { shardCount = 4, budgetProfile = 'full', observedShards = [] } = {}) {
  const buckets = computeLptShards(timings, shardCount)
  const totals = buckets.map((b) => b.total_seconds)
  const totalSeconds = Number(totals.reduce((a, b) => a + b, 0).toFixed(3))
  const maxShard = totals.length ? Math.max(...totals) : 0
  const avgShard = totals.length ? totalSeconds / totals.length : 0
  const imbalanceRatio = avgShard > 0 ? Number((maxShard / avgShard).toFixed(3)) : 1
  const budgetSeconds = P95_BUDGETS_SECONDS[budgetProfile] ?? P95_BUDGETS_SECONDS.full
  const topSlowest = [...timings].sort((a, b) => b.seconds - a.seconds).slice(0, 10)

  return {
    budget_profile: budgetProfile,
    budget_seconds: budgetSeconds,
    within_budget: maxShard <= budgetSeconds,
    total_files: timings.length,
    total_seconds: totalSeconds,
    max_shard_seconds: Number(maxShard.toFixed(3)),
    avg_shard_seconds: Number(avgShard.toFixed(3)),
    imbalance_ratio: imbalanceRatio,
    observed_shards: observedShards,
    recommended_shards: buckets,
    top_slowest: topSlowest,
  }
}

export function renderMarkdown(report) {
  const badge = report.within_budget ? '✅ 达标' : '⚠️ 超出预算'
  const lines = [
    `### 前端 Vitest 分片耗时均衡评估（${report.budget_profile}）`,
    `- 预算状态：${badge}（推荐最长分片 \`${report.max_shard_seconds}s\` / P95 目标 \`<= ${report.budget_seconds}s\`）`,
    `- 测试文件总数：\`${report.total_files}\`，累计耗时：\`${report.total_seconds}s\`，LPT 均衡比：\`${report.imbalance_ratio}\``,
    '',
    '| 推荐分片 | 文件数 | 预计耗时(s) |',
    '|---|---:|---:|',
  ]
  for (const s of report.recommended_shards) {
    lines.push(`| shard-${s.shard} | ${s.files.length} | ${s.total_seconds} |`)
  }
  return `${lines.join('\n')}\n`
}

function parseArg(args, flag, fallback = '') {
  const idx = args.indexOf(flag)
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback
}

function main() {
  const args = process.argv.slice(2)
  const shardsDir = resolve(parseArg(args, '--shards-dir', 'build/ci-test-reports/shards'))
  const shardCount = Number(parseArg(args, '--shards', '4'))
  const budgetProfile = parseArg(args, '--budget-profile', 'full')
  const outJson = parseArg(args, '--out-json')
  const summary = parseArg(args, '--summary')
  const failOnBudget = args.includes('--fail-on-budget')

  const { timings, observedShards } = collectShardTimings(shardsDir)
  const report = evaluateBalance(timings, { shardCount, budgetProfile, observedShards })

  if (outJson) {
    mkdirSync(dirname(resolve(outJson)), { recursive: true })
    writeFileSync(resolve(outJson), JSON.stringify(report, null, 2), 'utf8')
  }
  if (summary) {
    appendFileSync(summary, renderMarkdown(report), 'utf8')
  }
  console.log(JSON.stringify(report))
  if (failOnBudget && !report.within_budget) {
    process.exit(1)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main()
}
