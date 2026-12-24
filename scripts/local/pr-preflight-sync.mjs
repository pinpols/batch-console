#!/usr/bin/env node
// 用途：提 PR 前扫描本仓开放 PR 文件重叠（含热点文件高亮）及配对后端开放 PR 的 OpenAPI/契约变动，提前预防多 PR 冲突。
// 用法：npm run pr:preflight [-- --no-fetch] [--no-check-backend] [--strict] [--json]。
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const HOTSPOT_PATTERNS = [
  /^CHANGELOG\.md$/,
  /^src\/types\/api\.generated\.ts$/,
  /^package(?:-lock)?\.json$/,
  /^src\/locales\//,
  /^src\/router\//,
  /^\.github\/workflows\//,
]

const FRONTEND_API_PATTERNS = [/^src\/api\//, /^src\/types\/api\.generated\.ts$/]
const BACKEND_CONTRACT_PATTERNS = [
  /^docs\/api\/console-api\.openapi\.yaml$/,
  /^batch-console-api\//,
]

export function isHotspotFile(file) {
  return HOTSPOT_PATTERNS.some((pattern) => pattern.test(file))
}

export function isFrontendApiFile(file) {
  return FRONTEND_API_PATTERNS.some((pattern) => pattern.test(file))
}

export function isBackendContractFile(file) {
  return BACKEND_CONTRACT_PATTERNS.some((pattern) => pattern.test(file))
}

export function detectPrOverlaps(localFiles, openPrs, currentBranch = '') {
  const localSet = new Set(localFiles)
  const overlaps = []
  for (const pr of openPrs || []) {
    if (currentBranch && pr.headRefName === currentBranch) continue
    const prFiles = (pr.files || []).map((item) => (typeof item === 'string' ? item : item.path))
    const shared = prFiles.filter((file) => localSet.has(file)).sort()
    if (shared.length === 0) continue
    overlaps.push({
      number: pr.number,
      title: pr.title,
      headRefName: pr.headRefName,
      url: pr.url,
      sharedFiles: shared,
      hotspotFiles: shared.filter(isHotspotFile),
    })
  }
  return overlaps
}

export function detectBackendContractRisks(localFiles, backendOpenPrs) {
  const localTouchesApi = localFiles.some(isFrontendApiFile)
  const risks = []
  for (const pr of backendOpenPrs || []) {
    const prFiles = (pr.files || []).map((item) => (typeof item === 'string' ? item : item.path))
    const contractFiles = prFiles.filter(isBackendContractFile).sort()
    if (contractFiles.length === 0) continue
    risks.push({
      number: pr.number,
      title: pr.title,
      headRefName: pr.headRefName,
      url: pr.url,
      contractFiles,
      highRisk: localTouchesApi,
    })
  }
  return { localTouchesApi, risks }
}

function runCmd(bin, args) {
  return execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function parseArgs(argv) {
  const options = {
    base: 'origin/main',
    fetch: true,
    checkBackend: true,
    backendRepo: 'pinpols/file-batch-system',
    strict: false,
    json: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--base') options.base = argv[++i]
    else if (arg === '--no-fetch') options.fetch = false
    else if (arg === '--check-backend') options.checkBackend = true
    else if (arg === '--no-check-backend') options.checkBackend = false
    else if (arg === '--backend-repo') options.backendRepo = argv[++i]
    else if (arg === '--strict') options.strict = true
    else if (arg === '--json') options.json = true
  }
  return options
}

function listOpenPrs(repo) {
  const args = [
    'pr',
    'list',
    '--state',
    'open',
    '--limit',
    '50',
    '--json',
    'number,title,headRefName,url,files',
  ]
  if (repo) args.push('--repo', repo)
  const raw = runCmd('gh', args)
  return raw ? JSON.parse(raw) : []
}

function collectLocalChangedFiles(base) {
  const files = new Set()
  for (const args of [
    ['diff', '--name-only', `${base}...HEAD`],
    ['diff', '--name-only'],
    ['diff', '--cached', '--name-only'],
  ]) {
    try {
      const out = runCmd('git', args)
      for (const line of out.split('\n').filter(Boolean)) files.add(line)
    } catch {
      // 忽略单次 diff 失败（如无基线），由外层继续汇总。
    }
  }
  return [...files].sort()
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv)
  if (options.fetch) {
    try {
      runCmd('git', ['fetch', 'origin', 'main'])
    } catch {
      console.error('[pr-preflight] 警告：git fetch origin main 失败，将使用本地引用继续检查')
    }
  }
  const currentBranch = runCmd('git', ['branch', '--show-current'])
  const localFiles = collectLocalChangedFiles(options.base)

  let openPrs = []
  try {
    openPrs = listOpenPrs(null)
  } catch (error) {
    console.error(`[pr-preflight] 无法查询本仓开放 PR（请检查 gh 登录状态）: ${error.message}`)
    return 2
  }
  const overlaps = detectPrOverlaps(localFiles, openPrs, currentBranch)

  let backendCheck = {
    localTouchesApi: localFiles.some(isFrontendApiFile),
    risks: [],
    skipped: !options.checkBackend,
  }
  if (options.checkBackend) {
    try {
      const backendPrs = listOpenPrs(options.backendRepo)
      backendCheck = { ...detectBackendContractRisks(localFiles, backendPrs), skipped: false }
    } catch (error) {
      backendCheck.error = error.message
    }
  }

  const report = {
    branch: currentBranch,
    base: options.base,
    localFileCount: localFiles.length,
    openPrCount: openPrs.length,
    overlaps,
    backendCheck,
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else {
    console.log(
      `[pr-preflight] 分支=${currentBranch || '(detached)'} 基线=${options.base} 本地变更=${localFiles.length} 个文件 本仓开放PR=${openPrs.length} 个`,
    )
    if (overlaps.length === 0) {
      console.log('  ✅ 本仓开放 PR 零文件重叠，可直接基于最新 main 并行提交 PR。')
    } else {
      console.log(`  ⚠️ 发现 ${overlaps.length} 个本仓开放 PR 存在文件重叠：`)
      for (const item of overlaps) {
        console.log(`    - PR #${item.number} (${item.headRefName}): ${item.title}`)
        console.log(`      重叠文件 (${item.sharedFiles.length}): ${item.sharedFiles.join(', ')}`)
        if (item.hotspotFiles.length > 0) {
          console.log(`      热点文件: ${item.hotspotFiles.join(', ')}`)
        }
      }
      console.log(
        '    建议：若存在前置依赖请改用 Stacked PR；纯生成物（如 api.generated.ts）冲突时重新运行 npm run gen:api。',
      )
    }
    if (!options.checkBackend) {
      console.log('  ℹ️ 已跳过配对后端契约检查（--no-check-backend）。')
    } else if (backendCheck.error) {
      console.log(`  ⚠️ 无法查询配对后端 ${options.backendRepo} 开放 PR: ${backendCheck.error}`)
    } else if (backendCheck.risks.length === 0) {
      console.log(`  ✅ 配对后端 ${options.backendRepo} 暂无涉及 OpenAPI/Console API 的开放 PR。`)
    } else {
      const level = backendCheck.localTouchesApi ? '🔴 高风险' : 'ℹ️ 提示'
      console.log(
        `  ${level} 配对后端 ${options.backendRepo} 有 ${backendCheck.risks.length} 个开放 PR 涉及 OpenAPI/Console API：`,
      )
      for (const risk of backendCheck.risks) {
        console.log(
          `    - 后端 PR #${risk.number} (${risk.headRefName}): ${risk.title} [${risk.contractFiles.slice(0, 3).join(', ')}]`,
        )
      }
      if (backendCheck.localTouchesApi) {
        console.log(
          '    建议：本分支同时改动了 src/api 或 api.generated.ts，请遵循「后端先行合并 → 前端 npm run gen:api 对齐」顺序。',
        )
      }
    }
  }

  if (options.strict && overlaps.length > 0) return 1
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
