#!/usr/bin/env node
// 用途：安全清理前端（及可选配对后端）本机未跟踪的测试/缓存/临时产物目录，默认仅预览，加 --apply 执行删除。
// 用法：npm run clean:local [-- --apply] [--include-logs] [--include-backend]。
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export const FRONTEND_TARGETS = [
  'test-results',
  'playwright-report',
  'coverage',
  '.playwright-cli',
  '.fe-acceptance-state',
  'output',
  'test-excel-abc',
]

export const FRONTEND_LOG_TARGETS = ['logs']

export const BACKEND_TARGETS = [
  'tmp',
  'reports',
  '.be-acceptance-state',
  '.ruff_cache',
  'batch-platform.iml',
]

export const BACKEND_LOG_TARGETS = ['logs']

export function parseArgs(argv) {
  const options = {
    apply: false,
    includeLogs: false,
    includeBackend: false,
    backendRoot: resolve(root, '../file-batch-system'),
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--apply') options.apply = true
    else if (arg === '--dry-run') options.apply = false
    else if (arg === '--include-logs') options.includeLogs = true
    else if (arg === '--include-backend') options.includeBackend = true
    else if (arg === '--backend-root') options.backendRoot = resolve(argv[++i])
  }
  return options
}

export function isTrackedInGit(repoRoot, relPath) {
  try {
    const out = execFileSync('git', ['ls-files', '--', relPath], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return out.length > 0
  } catch {
    // 无法确认 Git 跟踪状态时保守拒绝删除。
    return true
  }
}

export function measureSizeBytes(targetPath) {
  if (!existsSync(targetPath)) return 0
  const stat = statSync(targetPath)
  if (!stat.isDirectory()) return stat.size
  let total = 0
  for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
    const full = join(targetPath, entry.name)
    if (entry.isSymbolicLink()) continue
    total += entry.isDirectory() ? measureSizeBytes(full) : statSync(full).size
  }
  return total
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function planCleanup(repoRoot, targets, trackedChecker = isTrackedInGit) {
  const items = []
  for (const relPath of targets) {
    const absPath = join(repoRoot, relPath)
    if (!existsSync(absPath)) continue
    if (trackedChecker(repoRoot, relPath)) {
      items.push({ repoRoot, relPath, absPath, sizeBytes: 0, skippedTracked: true })
      continue
    }
    items.push({
      repoRoot,
      relPath,
      absPath,
      sizeBytes: measureSizeBytes(absPath),
      skippedTracked: false,
    })
  }
  return items
}

export function executeCleanup(items, apply) {
  let reclaimedBytes = 0
  let deletedCount = 0
  let skippedCount = 0
  for (const item of items) {
    if (item.skippedTracked) {
      skippedCount += 1
      continue
    }
    reclaimedBytes += item.sizeBytes
    if (apply) {
      rmSync(item.absPath, { recursive: true, force: true })
      deletedCount += 1
    }
  }
  return { reclaimedBytes, deletedCount, skippedCount }
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv)
  const feTargets = [...FRONTEND_TARGETS, ...(options.includeLogs ? FRONTEND_LOG_TARGETS : [])]
  const items = [...planCleanup(root, feTargets)]

  if (options.includeBackend && existsSync(options.backendRoot)) {
    const beTargets = [...BACKEND_TARGETS, ...(options.includeLogs ? BACKEND_LOG_TARGETS : [])]
    items.push(...planCleanup(options.backendRoot, beTargets))
  }

  if (items.length === 0) {
    console.log('[clean-local] 没有需要清理的本地残留目录。')
    return 0
  }

  const mode = options.apply ? 'APPLY' : 'DRY-RUN'
  console.log(`[clean-local] 模式=${mode}，命中 ${items.length} 项：`)
  for (const item of items) {
    if (item.skippedTracked) {
      console.log(`  - [跳过：已纳入Git跟踪] ${item.absPath}`)
    } else {
      console.log(`  - [${formatBytes(item.sizeBytes)}] ${item.absPath}`)
    }
  }

  const summary = executeCleanup(items, options.apply)
  if (options.apply) {
    console.log(
      `[clean-local] 已清理 ${summary.deletedCount} 项，释放 ${formatBytes(summary.reclaimedBytes)}（跳过已跟踪 ${summary.skippedCount} 项）。`,
    )
  } else {
    console.log(
      `[clean-local] 预计可释放 ${formatBytes(summary.reclaimedBytes)}；确认清理请追加 --apply（含日志加 --include-logs，含后端加 --include-backend）。`,
    )
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
