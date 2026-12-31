#!/usr/bin/env node
// 用途：计算前端 PR Gate 各分片（unit / build / reliability）的完整输入闭包 SHA-256 指纹，
//      支持同 PR 跨 commit 安全复用已通过分片（fail-closed，仅限 pull_request 事件）。
// 用法：node scripts/ci/compute-pr-shard-hash.mjs --shard <unit-s1..4|build|reliability-s1..2> --event-name <事件> --pr-number <PR号> --base-sha <基线SHA> [--github-output <路径>]

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const CACHE_SCHEMA_VERSION = 'v3'

const SHARED_CONFIG_PATHS = [
  'package.json',
  'package-lock.json',
  '.node-version',
  'tsconfig.json',
  'tsconfig.app.json',
  'tsconfig.node.json',
  'tsconfig.e2e.json',
  'vite.config.ts',
  'index.html',
  'public',
  '.github/workflows/pr-gate.yml',
  'scripts/ci/compute-pr-shard-hash.mjs',
  'scripts/ci/run-gate.sh',
  'scripts/lib/gate-result.sh',
]

const UNIT_EXTRA_PATHS = [
  'src',
  'e2e/fixtures/runtime-progress',
  'scripts/ci/merge-vitest-shards.mjs',
  'scripts/check-diff-coverage.mjs',
  'scripts/test-unit.sh',
]

const RELIABILITY_EXTRA_PATHS = [
  'src',
  'e2e',
  'playwright.config.cjs',
  'playwright.reliability.config.cjs',
  'playwright.critical-mock.config.cjs',
  'playwright.ui-harness.config.cjs',
  'scripts/run-playwright.mjs',
  'scripts/report-task-performance.mjs',
  'scripts/ci/classify-pr-scope.mjs',
]

// 单测文件不参与 Playwright 可靠性回归，修改 *.test.ts 不必重跑 Chromium 性能/故障分片。
const RELIABILITY_EXCLUDE_REGEX =
  /^(src\/.*\.(test|spec)\.(ts|tsx|js|jsx|mjs)|e2e\/fixtures\/runtime-progress\/.*\.test\.ts)$/

export const SHARD_DEFINITIONS = {
  'unit-s1': { paths: [...SHARED_CONFIG_PATHS, ...UNIT_EXTRA_PATHS], excludeRegex: null },
  'unit-s2': { paths: [...SHARED_CONFIG_PATHS, ...UNIT_EXTRA_PATHS], excludeRegex: null },
  'unit-s3': { paths: [...SHARED_CONFIG_PATHS, ...UNIT_EXTRA_PATHS], excludeRegex: null },
  'unit-s4': { paths: [...SHARED_CONFIG_PATHS, ...UNIT_EXTRA_PATHS], excludeRegex: null },
  build: {
    paths: [
      ...SHARED_CONFIG_PATHS,
      'src',
      'scripts/check-release-compatibility.mjs',
      'scripts/check-bundle-size.mjs',
      'nginx/default.conf.template',
    ],
    excludeRegex: null,
  },
  'reliability-s1': {
    paths: [...SHARED_CONFIG_PATHS, ...RELIABILITY_EXTRA_PATHS],
    excludeRegex: RELIABILITY_EXCLUDE_REGEX,
  },
  'reliability-s2': {
    paths: [...SHARED_CONFIG_PATHS, ...RELIABILITY_EXTRA_PATHS],
    excludeRegex: RELIABILITY_EXCLUDE_REGEX,
  },
}

export function listTreeEntries(repoRoot, paths, excludeRegex = null) {
  const missing = paths.filter((p) => !existsSync(path.join(repoRoot, p)))
  if (missing.length > 0) {
    throw new Error(`PR 分片缓存输入清单存在缺失路径（fail-closed）：${missing.join(', ')}`)
  }
  if (paths.length === 0) return []
  const env = { ...process.env }
  // 钩子或 worktree 子进程环境下剥离外层 GIT_* 变量，确保按 repoRoot 读取对应仓库树
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
    'GIT_COMMON_DIR',
  ]) {
    delete env[key]
  }
  const output = execFileSync('git', ['ls-tree', '-r', '--full-tree', 'HEAD', '--', ...paths], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  })
  return output
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .filter((line) => {
      if (!excludeRegex) return true
      const tabIdx = line.indexOf('\t')
      const filePath = tabIdx >= 0 ? line.slice(tabIdx + 1) : line
      return !excludeRegex.test(filePath)
    })
    .sort()
}

export function computeShardFingerprint({
  repoRoot,
  shard,
  eventName,
  prNumber,
  baseSha,
  runReliability = '',
  runCriticalE2e = '',
}) {
  const def = SHARD_DEFINITIONS[shard]
  if (!def) {
    throw new Error(`未知分片名：${shard}`)
  }
  const cleanPr = String(prNumber ?? '').trim()
  const cleanBase = String(baseSha ?? '').trim()
  if (eventName !== 'pull_request' || !cleanPr || !cleanBase) {
    return { eligible: false, key: '', hash: '' }
  }

  const entries = listTreeEntries(repoRoot, def.paths, def.excludeRegex)
  const digest = createHash('sha256')
  digest.update(`schema=${CACHE_SCHEMA_VERSION}\n`)
  digest.update(`shard=${shard}\n`)
  digest.update(`base_sha=${cleanBase}\n`)
  // 可靠性分片同时承载条件触发的 critical-mock 与 ui-harness，必须把执行开关纳入指纹防止跨 commit 错复用跳过。
  if (shard.startsWith('reliability-')) {
    digest.update(`run_reliability=${String(runReliability).trim()}\n`)
    digest.update(`run_critical_e2e=${String(runCriticalE2e).trim()}\n`)
  }
  for (const entry of entries) {
    digest.update(entry)
    digest.update('\n')
  }
  const hash = digest.digest('hex').slice(0, 20)
  const key = `fe-pr-shard-reuse-${CACHE_SCHEMA_VERSION}-${shard}-pr${cleanPr}-${cleanBase.slice(0, 8)}-${hash}`
  return { eligible: true, key, hash }
}

function parseArgs(argv) {
  const result = {
    shard: '',
    eventName: '',
    prNumber: '',
    baseSha: '',
    runReliability: '',
    runCriticalE2e: '',
    githubOutput: '',
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--shard') result.shard = argv[++i] ?? ''
    else if (arg === '--event-name') result.eventName = argv[++i] ?? ''
    else if (arg === '--pr-number') result.prNumber = argv[++i] ?? ''
    else if (arg === '--base-sha') result.baseSha = argv[++i] ?? ''
    else if (arg === '--run-reliability') result.runReliability = argv[++i] ?? ''
    else if (arg === '--run-critical-e2e') result.runCriticalE2e = argv[++i] ?? ''
    else if (arg === '--github-output') result.githubOutput = argv[++i] ?? ''
  }
  return result
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = parseArgs(process.argv.slice(2))
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  const { eligible, key, hash } = computeShardFingerprint({
    repoRoot,
    shard: args.shard,
    eventName: args.eventName,
    prNumber: args.prNumber,
    baseSha: args.baseSha,
    runReliability: args.runReliability,
    runCriticalE2e: args.runCriticalE2e,
  })
  const lines = [`eligible=${eligible ? 'true' : 'false'}`, `key=${key}`, `hash=${hash}`]
  if (args.githubOutput) {
    appendFileSync(args.githubOutput, `${lines.join('\n')}\n`, 'utf8')
  }
  console.log(lines.join('\n'))
}
