#!/usr/bin/env node
// 用途：合并多片 Vitest JSON 报告与 Istanbul 覆盖率文件，并统一校验全局覆盖率阈值。
// 用法：在仓库根目录执行 node scripts/ci/merge-vitest-shards.mjs --shards-dir <目录> --expected-shards 3 --out-vitest <路径> --out-coverage <路径>。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const GATE_CODE = 'FE_UNIT_MERGE'
const GATE_NAME = 'Vitest 分片汇总与覆盖率阈值'

function parseArgs(argv) {
  const options = {
    shardsDir: 'build/ci-test-reports/shards',
    expectedShards: 3,
    outVitest: 'build/ci-test-reports/vitest.json',
    outCoverage: 'build/ci-test-reports/coverage/coverage-final.json',
    thresholds: {
      statements: 45,
      branches: 40,
      functions: 35,
      lines: 45,
    },
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--shards-dir') options.shardsDir = argv[++index]
    else if (arg === '--expected-shards') options.expectedShards = Number(argv[++index])
    else if (arg === '--out-vitest') options.outVitest = argv[++index]
    else if (arg === '--out-coverage') options.outCoverage = argv[++index]
    else if (arg === '--statements') options.thresholds.statements = Number(argv[++index])
    else if (arg === '--branches') options.thresholds.branches = Number(argv[++index])
    else if (arg === '--functions') options.thresholds.functions = Number(argv[++index])
    else if (arg === '--lines') options.thresholds.lines = Number(argv[++index])
  }
  return options
}

function locSignature(loc) {
  if (!loc?.start || !loc?.end) return ''
  return `${loc.start.line}:${loc.start.column}-${loc.end.line}:${loc.end.column}`
}

function cloneFileCoverage(entry) {
  return {
    ...entry,
    statementMap: { ...(entry.statementMap || {}) },
    fnMap: { ...(entry.fnMap || {}) },
    branchMap: { ...(entry.branchMap || {}) },
    s: { ...(entry.s || {}) },
    f: { ...(entry.f || {}) },
    b: Object.fromEntries(
      Object.entries(entry.b || {}).map(([id, counts]) => [
        id,
        Array.isArray(counts) ? [...counts] : [],
      ]),
    ),
  }
}

function mergeScalarSection(targetMap, targetCounts, sourceMap, sourceCounts, getLoc) {
  const sigToId = new Map()
  for (const [id, meta] of Object.entries(targetMap)) {
    const sig = locSignature(getLoc(meta))
    if (sig) sigToId.set(sig, id)
  }
  let nextId = Object.keys(targetMap).length
  for (const [id, count] of Object.entries(sourceCounts || {})) {
    const srcMeta = sourceMap?.[id]
    const targetMeta = targetMap[id]
    if (targetMeta && locSignature(getLoc(targetMeta)) === locSignature(getLoc(srcMeta))) {
      targetCounts[id] = (targetCounts[id] || 0) + (Number(count) || 0)
      continue
    }
    const sig = locSignature(getLoc(srcMeta))
    const matchedId = sig ? sigToId.get(sig) : undefined
    if (matchedId !== undefined) {
      targetCounts[matchedId] = (targetCounts[matchedId] || 0) + (Number(count) || 0)
      continue
    }
    while (Object.prototype.hasOwnProperty.call(targetMap, String(nextId))) nextId += 1
    const assignedId = String(nextId)
    nextId += 1
    if (srcMeta) targetMap[assignedId] = srcMeta
    targetCounts[assignedId] = Number(count) || 0
    if (sig) sigToId.set(sig, assignedId)
  }
}

function mergeBranchSection(targetMap, targetCounts, sourceMap, sourceCounts) {
  const sigToId = new Map()
  for (const [id, meta] of Object.entries(targetMap)) {
    const sig = locSignature(meta?.loc)
    if (sig) sigToId.set(sig, id)
  }
  let nextId = Object.keys(targetMap).length
  for (const [id, counts] of Object.entries(sourceCounts || {})) {
    const arr = Array.isArray(counts) ? counts : []
    const srcMeta = sourceMap?.[id]
    const targetMeta = targetMap[id]
    if (
      targetMeta &&
      locSignature(targetMeta.loc) === locSignature(srcMeta?.loc) &&
      Array.isArray(targetCounts[id]) &&
      targetCounts[id].length === arr.length
    ) {
      for (let i = 0; i < arr.length; i += 1) {
        targetCounts[id][i] = (targetCounts[id][i] || 0) + (Number(arr[i]) || 0)
      }
      continue
    }
    const sig = locSignature(srcMeta?.loc)
    const matchedId = sig ? sigToId.get(sig) : undefined
    if (matchedId !== undefined && targetCounts[matchedId]?.length === arr.length) {
      for (let i = 0; i < arr.length; i += 1) {
        targetCounts[matchedId][i] = (targetCounts[matchedId][i] || 0) + (Number(arr[i]) || 0)
      }
      continue
    }
    while (Object.prototype.hasOwnProperty.call(targetMap, String(nextId))) nextId += 1
    const assignedId = String(nextId)
    nextId += 1
    if (srcMeta) targetMap[assignedId] = srcMeta
    targetCounts[assignedId] = arr.map((v) => Number(v) || 0)
    if (sig) sigToId.set(sig, assignedId)
  }
}

export function mergeCoverageMaps(maps) {
  const merged = {}
  for (const map of maps) {
    for (const [filePath, entry] of Object.entries(map || {})) {
      if (!merged[filePath]) {
        merged[filePath] = cloneFileCoverage(entry)
        continue
      }
      const target = merged[filePath]
      mergeScalarSection(target.statementMap, target.s, entry.statementMap, entry.s, (m) => m)
      mergeScalarSection(target.fnMap, target.f, entry.fnMap, entry.f, (m) => m?.decl || m?.loc)
      mergeBranchSection(target.branchMap, target.b, entry.branchMap, entry.b)
    }
  }
  return merged
}

export function summarizeCoverage(coverageMap) {
  const totals = {
    statements: { covered: 0, total: 0 },
    branches: { covered: 0, total: 0 },
    functions: { covered: 0, total: 0 },
    lines: { covered: 0, total: 0 },
  }
  for (const entry of Object.values(coverageMap || {})) {
    const lineHits = new Map()
    for (const [id, count] of Object.entries(entry.s || {})) {
      const hits = Number(count) || 0
      totals.statements.total += 1
      if (hits > 0) totals.statements.covered += 1
      const line = entry.statementMap?.[id]?.start?.line
      if (Number.isFinite(line)) {
        lineHits.set(line, Math.max(lineHits.get(line) || 0, hits))
      }
    }
    for (const hits of lineHits.values()) {
      totals.lines.total += 1
      if (hits > 0) totals.lines.covered += 1
    }
    for (const count of Object.values(entry.f || {})) {
      totals.functions.total += 1
      if ((Number(count) || 0) > 0) totals.functions.covered += 1
    }
    for (const counts of Object.values(entry.b || {})) {
      if (!Array.isArray(counts)) continue
      for (const count of counts) {
        totals.branches.total += 1
        if ((Number(count) || 0) > 0) totals.branches.covered += 1
      }
    }
  }
  const pct = ({ covered, total }) => (total === 0 ? 100 : (covered / total) * 100)
  return {
    statements: { ...totals.statements, pct: pct(totals.statements) },
    branches: { ...totals.branches, pct: pct(totals.branches) },
    functions: { ...totals.functions, pct: pct(totals.functions) },
    lines: { ...totals.lines, pct: pct(totals.lines) },
  }
}

export function mergeVitestReports(reports) {
  const merged = {
    numTotalTestSuites: 0,
    numPassedTestSuites: 0,
    numFailedTestSuites: 0,
    numPendingTestSuites: 0,
    numTotalTests: 0,
    numPassedTests: 0,
    numFailedTests: 0,
    numPendingTests: 0,
    numTodoTests: 0,
    startTime: Infinity,
    success: true,
    testResults: [],
    errors: [],
  }
  for (const report of reports) {
    merged.numTotalTestSuites += Number(report.numTotalTestSuites) || 0
    merged.numPassedTestSuites += Number(report.numPassedTestSuites) || 0
    merged.numFailedTestSuites += Number(report.numFailedTestSuites) || 0
    merged.numPendingTestSuites += Number(report.numPendingTestSuites) || 0
    merged.numTotalTests += Number(report.numTotalTests) || 0
    merged.numPassedTests += Number(report.numPassedTests) || 0
    merged.numFailedTests += Number(report.numFailedTests) || 0
    merged.numPendingTests += Number(report.numPendingTests) || 0
    merged.numTodoTests += Number(report.numTodoTests) || 0
    if (Number.isFinite(report.startTime)) {
      merged.startTime = Math.min(merged.startTime, report.startTime)
    }
    if (report.success === false) merged.success = false
    if (Array.isArray(report.testResults)) merged.testResults.push(...report.testResults)
    if (Array.isArray(report.errors)) merged.errors.push(...report.errors)
  }
  if (!Number.isFinite(merged.startTime)) merged.startTime = Date.now()
  if (merged.numFailedTests > 0 || merged.numFailedTestSuites > 0 || merged.errors.length > 0) {
    merged.success = false
  }
  return merged
}

export function checkThresholds(summary, thresholds) {
  const failures = []
  for (const metric of ['statements', 'branches', 'functions', 'lines']) {
    const threshold = thresholds[metric]
    const actual = summary[metric].pct
    if (actual < threshold) {
      failures.push(
        `${metric}: ${actual.toFixed(2)}% < ${threshold}% (${summary[metric].covered}/${summary[metric].total})`,
      )
    }
  }
  return failures
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv)
  if (!Number.isInteger(options.expectedShards) || options.expectedShards < 1) {
    console.error(`[merge-vitest-shards] 无效的 --expected-shards: ${options.expectedShards}`)
    return 2
  }
  const shardsBase = resolve(root, options.shardsDir)
  const vitestReports = []
  const coverageMaps = []
  for (let shard = 1; shard <= options.expectedShards; shard += 1) {
    const vitestPath = join(shardsBase, `shard-${shard}`, 'vitest.json')
    const coveragePath = join(shardsBase, `shard-${shard}`, 'coverage', 'coverage-final.json')
    if (!existsSync(vitestPath)) {
      console.error(`[merge-vitest-shards] 缺少分片测试报告: ${vitestPath}`)
      return 2
    }
    if (!existsSync(coveragePath)) {
      console.error(`[merge-vitest-shards] 缺少分片覆盖率报告: ${coveragePath}`)
      return 2
    }
    vitestReports.push(JSON.parse(readFileSync(vitestPath, 'utf8')))
    coverageMaps.push(JSON.parse(readFileSync(coveragePath, 'utf8')))
  }

  const mergedVitest = mergeVitestReports(vitestReports)
  const mergedCoverage = mergeCoverageMaps(coverageMaps)
  const summary = summarizeCoverage(mergedCoverage)

  const outVitestPath = resolve(root, options.outVitest)
  const outCoveragePath = resolve(root, options.outCoverage)
  mkdirSync(dirname(outVitestPath), { recursive: true })
  mkdirSync(dirname(outCoveragePath), { recursive: true })
  writeFileSync(outVitestPath, `${JSON.stringify(mergedVitest, null, 2)}\n`)
  writeFileSync(outCoveragePath, `${JSON.stringify(mergedCoverage)}\n`)

  const summaryLine =
    `shards=${options.expectedShards} tests=${mergedVitest.numPassedTests}/${mergedVitest.numTotalTests} ` +
    `statements=${summary.statements.pct.toFixed(2)}% branches=${summary.branches.pct.toFixed(2)}% ` +
    `functions=${summary.functions.pct.toFixed(2)}% lines=${summary.lines.pct.toFixed(2)}%`

  const failures = checkThresholds(summary, options.thresholds)
  if (failures.length > 0) {
    console.error(`❌ 不通过 | code=${GATE_CODE} | gate=${GATE_NAME} | exit_code=1`)
    for (const failure of failures) console.error(`  - 覆盖率未达标: ${failure}`)
    console.error(`  - 汇总: ${summaryLine}`)
    return 1
  }
  console.log(`✅ 通过 | code=${GATE_CODE} | gate=${GATE_NAME} | ${summaryLine}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
