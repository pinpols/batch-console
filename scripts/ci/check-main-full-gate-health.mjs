#!/usr/bin/env node
// 用途：检查前端 main 分支 Full CI 漏触发与四态健康（healthy/red/pending/unknown），支持红灯撤销已登记自动合并。
// 用法：node scripts/ci/check-main-full-gate-health.mjs --mode watchdog|automerge|revoke-candidates [参数]。
import { appendFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { classifyPaths } from './classify-pr-scope.mjs'

const RECOVERY_LABELS = new Set(['fix-main', 'hotfix', 'revert'])
const RED_CONCLUSIONS = new Set(['failure', 'timed_out', 'action_required', 'cancelled'])
const ACTIVE_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'pending'])

/**
 * 判断 main 提交是否需要 Full CI（纯文档改动以外一律要求触发 Full CI）。
 * @param {string[]} changedFiles
 */
export function commitRequiresFullGate(changedFiles) {
  if (!changedFiles || changedFiles.length === 0) return true
  const scope = classifyPaths(changedFiles)
  return !scope['docs-only']
}

/**
 * 区分主干 Full CI 四态健康：healthy / red / pending / unknown。
 */
export function classifyMainHealth(runs = [], { apiOk = true } = {}) {
  if (!apiOk) return { mainHealth: 'unknown', latestCompleted: null }
  const completedRuns = runs.filter((r) => String(r.status || '') === 'completed')
  const activeRuns = runs.filter((r) => ACTIVE_STATUSES.has(String(r.status || '')))
  const latestCompleted = completedRuns[0] ?? null

  if (latestCompleted) {
    const conclusion = String(latestCompleted.conclusion || '').trim().toLowerCase()
    if (RED_CONCLUSIONS.has(conclusion)) return { mainHealth: 'red', latestCompleted }
    if (activeRuns.length > 0) return { mainHealth: 'pending', latestCompleted }
    if (conclusion === 'success') return { mainHealth: 'healthy', latestCompleted }
    return { mainHealth: 'unknown', latestCompleted }
  }
  if (activeRuns.length > 0) return { mainHealth: 'pending', latestCompleted: null }
  return { mainHealth: 'unknown', latestCompleted: null }
}

/**
 * 评估 main 分支 Full CI 漏触发与连续红灯升级状态。
 */
export function evaluateWatchdog({
  headSha,
  headCommittedAt,
  changedFiles = [],
  runs = [],
  now = new Date(),
  graceMinutes = 5,
  escalationMinutes = 30,
  apiOk = true,
}) {
  const requiresFull = commitRequiresFullGate(changedFiles)
  const committedMs = Date.parse(headCommittedAt)
  const ageMinutes = Number.isNaN(committedMs)
    ? graceMinutes
    : Math.max(0, (now.getTime() - committedMs) / 60_000)

  const headRuns = runs.filter((r) => String(r.head_sha || '') === headSha)
  const activeRuns = runs.filter((r) => ACTIVE_STATUSES.has(String(r.status || '')))

  let needsDispatch = false
  let dispatchReason = 'full-ci already exists or not required'
  if (!apiOk) {
    dispatchReason = 'GitHub API unavailable'
  } else if (!requiresFull) {
    dispatchReason = 'HEAD commit is docs-only'
  } else if (headRuns.length > 0) {
    dispatchReason = `HEAD already has ${headRuns.length} full-ci run(s)`
  } else if (activeRuns.length > 0) {
    dispatchReason = 'another full-ci run is already queued/in_progress on main'
  } else if (ageMinutes < graceMinutes) {
    dispatchReason = `within grace window (${ageMinutes.toFixed(1)}m < ${graceMinutes}m)`
  } else {
    needsDispatch = true
    dispatchReason = `missed full-ci trigger detected for ${headSha.slice(0, 8)} (age ${ageMinutes.toFixed(1)}m)`
  }

  const { mainHealth, latestCompleted } = classifyMainHealth(runs, { apiOk })
  let escalate = false
  let redMinutes = 0
  if (mainHealth === 'red' && latestCompleted) {
    const updatedMs = Date.parse(String(latestCompleted.updated_at || latestCompleted.created_at || ''))
    if (!Number.isNaN(updatedMs)) {
      redMinutes = Math.max(0, (now.getTime() - updatedMs) / 60_000)
      escalate = redMinutes >= escalationMinutes
    }
  }

  return {
    head_sha: headSha,
    requires_full: requiresFull,
    age_minutes: Number(ageMinutes.toFixed(1)),
    needs_dispatch: needsDispatch,
    dispatch_reason: dispatchReason,
    main_health: mainHealth,
    red_minutes: Number(redMinutes.toFixed(1)),
    escalate,
    latest_completed_run_id: latestCompleted?.id ?? '',
    latest_completed_conclusion: latestCompleted?.conclusion ?? '',
  }
}

/**
 * 按四态健康（healthy/red/pending/unknown）判定是否允许自动合并；异常或未知态一律 fail-closed 暂停。
 */
export function evaluateAutomerge({
  mainHealth = '',
  latestConclusion = '',
  apiStatus = 'ok',
  prLabels = [],
}) {
  const normalized = new Set(prLabels.map((l) => l.trim().toLowerCase()).filter(Boolean))
  const isRecovery = [...normalized].some((l) => RECOVERY_LABELS.has(l))

  let state = mainHealth.trim().toLowerCase()
  if (apiStatus.trim().toLowerCase() !== 'ok') {
    state = 'unknown'
  } else if (!state) {
    const conclusion = latestConclusion.trim().toLowerCase()
    if (conclusion === 'success') state = 'healthy'
    else if (RED_CONCLUSIONS.has(conclusion)) state = 'red'
    else state = 'unknown'
  }

  if (state === 'healthy') {
    return {
      allow_automerge: true,
      main_health: 'healthy',
      is_recovery: isRecovery,
      reason: 'main full-ci-gate is healthy (success)',
    }
  }
  if (state === 'pending') {
    return {
      allow_automerge: false,
      main_health: 'pending',
      is_recovery: isRecovery,
      reason: 'main full-ci-gate is still pending/in_progress; pausing normal auto-merge until main verification completes',
    }
  }
  if (state === 'red') {
    if (isRecovery) {
      return {
        allow_automerge: true,
        main_health: 'red',
        is_recovery: true,
        reason: 'main full-ci-gate is red, allowing PR with recovery label',
      }
    }
    return {
      allow_automerge: false,
      main_health: 'red',
      is_recovery: false,
      reason: 'main full-ci-gate is red; pausing normal auto-merge',
    }
  }
  return {
    allow_automerge: false,
    main_health: 'unknown',
    is_recovery: isRecovery,
    reason: 'main full-ci-gate health is unknown or API query failed; fail-closed pausing auto-merge',
  }
}

/**
 * 筛选指向 main、已开启 auto_merge 且不含恢复标签的 open PR 编号，供红灯时撤销自动合并。
 */
export function selectPrsToRevokeAutomerge(openPrs = []) {
  const numbers = []
  for (const pr of openPrs) {
    const baseRef = pr?.base?.ref ?? pr?.base_ref ?? ''
    if (baseRef !== 'main') continue
    if (!pr?.auto_merge) continue
    const labels = (Array.isArray(pr.labels) ? pr.labels : [])
      .map((item) => (typeof item === 'string' ? item : item?.name || ''))
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (labels.some((l) => RECOVERY_LABELS.has(l))) continue
    if (typeof pr.number === 'number') numbers.push(pr.number)
  }
  return numbers.sort((a, b) => a - b)
}

function parseArg(args, flag, fallback = '') {
  const idx = args.indexOf(flag)
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback
}

function main() {
  const args = process.argv.slice(2)
  const mode = parseArg(args, '--mode')
  const githubOutput = parseArg(args, '--github-output', process.env.GITHUB_OUTPUT || '')

  if (mode === 'revoke-candidates') {
    const inputPath = parseArg(args, '--input-json')
    if (!inputPath) {
      console.error('revoke-candidates 模式需要 --input-json')
      process.exit(2)
    }
    const prs = JSON.parse(readFileSync(inputPath, 'utf8'))
    for (const num of selectPrsToRevokeAutomerge(Array.isArray(prs) ? prs : [])) {
      console.log(num)
    }
    return
  }

  let result
  if (mode === 'automerge') {
    const apiStatus = parseArg(args, '--api-status', 'ok')
    const latestConclusion = parseArg(args, '--latest-conclusion')
    let mainHealth = parseArg(args, '--main-health')
    const inputPath = parseArg(args, '--input-json')
    if (inputPath && apiStatus === 'ok') {
      const payload = JSON.parse(readFileSync(inputPath, 'utf8'))
      const runs = Array.isArray(payload) ? payload : payload.workflow_runs ?? []
      mainHealth = classifyMainHealth(runs, { apiOk: true }).mainHealth
    }
    const prLabels = parseArg(args, '--pr-labels')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    result = evaluateAutomerge({ mainHealth, latestConclusion, apiStatus, prLabels })
  } else if (mode === 'watchdog') {
    const inputPath = parseArg(args, '--input-json')
    if (!inputPath) {
      console.error('watchdog 模式需要 --input-json')
      process.exit(2)
    }
    const payload = JSON.parse(readFileSync(inputPath, 'utf8'))
    const now = payload.now ? new Date(payload.now) : new Date()
    result = evaluateWatchdog({
      headSha: String(payload.head_sha || ''),
      headCommittedAt: String(payload.head_committed_at || ''),
      changedFiles: Array.isArray(payload.changed_files) ? payload.changed_files : [],
      runs: Array.isArray(payload.runs) ? payload.runs : [],
      now,
      graceMinutes: Number(parseArg(args, '--grace-minutes', '5')),
      escalationMinutes: Number(parseArg(args, '--escalation-minutes', '30')),
      apiOk: payload.api_ok !== false,
    })
  } else {
    console.error('必须指定 --mode watchdog|automerge|revoke-candidates')
    process.exit(2)
  }

  if (githubOutput) {
    const lines = Object.entries(result).map(([k, v]) => `${k}=${v}`)
    appendFileSync(githubOutput, `${lines.join('\n')}\n`, 'utf8')
  }
  console.log(JSON.stringify(result))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main()
}
