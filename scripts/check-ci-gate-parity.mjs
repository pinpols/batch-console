#!/usr/bin/env node
// 用途：校验前端 PR Gate 与 Full CI Gate 覆盖差异矩阵与 Ruleset 必需检查名称一致性。
// 用法：在仓库根目录执行 node scripts/check-ci-gate-parity.mjs。
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { classifyPaths } from './ci/classify-pr-scope.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GATE_CODE = 'CI_GATE_PARITY'
const GATE_NAME = 'PR 与 Full Gate 覆盖差异治理'
const VALID_STRATEGIES = new Set(['required', 'risk-tiered', 'full-only'])

/**
 * 解析 GitHub Actions workflow 顶层 jobs ID 集合与所有 job display name 集合。
 * @param {string} yamlText
 */
export function parseWorkflowJobs(yamlText) {
  const jobIds = new Set()
  const jobNames = new Set()
  let inJobs = false
  let currentJob = null

  for (const line of yamlText.split('\n')) {
    if (/^jobs:\s*(?:#.*)?$/.test(line)) {
      inJobs = true
      continue
    }
    if (inJobs && line && !/^[ \t#]/.test(line)) {
      inJobs = false
      currentJob = null
      continue
    }
    if (!inJobs) continue

    const jobMatch = /^  ([A-Za-z0-9_-]+):\s*(?:#.*)?$/.exec(line)
    if (jobMatch) {
      currentJob = jobMatch[1]
      jobIds.add(currentJob)
      continue
    }
    if (currentJob) {
      const nameMatch = /^    name:\s*['"]?([^'"#\n]+?)['"]?\s*(?:#.*)?$/.exec(line)
      if (nameMatch) jobNames.add(nameMatch[1].trim())
    }
  }
  return { jobIds, jobNames }
}

/**
 * 校验前端覆盖矩阵、PR/Full workflow 映射与 Ruleset 必需检查名称。
 * @param {string} repoRoot
 */
export function validateParity(repoRoot) {
  const errors = []
  const matrixPath = join(repoRoot, 'docs/governance/ci-gate-coverage-matrix.json')
  const fullPath = join(repoRoot, '.github/workflows/full-ci-gate.yml')
  const prPath = join(repoRoot, '.github/workflows/pr-gate.yml')

  for (const p of [matrixPath, fullPath, prPath]) {
    if (!existsSync(p)) {
      return [`缺少必需文件: ${p}`]
    }
  }

  const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'))
  const fullParsed = parseWorkflowJobs(readFileSync(fullPath, 'utf8'))
  const prParsed = parseWorkflowJobs(readFileSync(prPath, 'utf8'))
  const declared = matrix.full_gate_jobs ?? {}

  for (const job of fullParsed.jobIds) {
    if (!Object.prototype.hasOwnProperty.call(declared, job)) {
      errors.push(`full-ci-gate.yml 作业 '${job}' 未登记到 docs/governance/ci-gate-coverage-matrix.json`)
    }
  }
  for (const job of Object.keys(declared)) {
    if (!fullParsed.jobIds.has(job)) {
      errors.push(`ci-gate-coverage-matrix.json 登记了不存在的 Full Gate 作业 '${job}'`)
    }
  }

  for (const [job, entry] of Object.entries(declared)) {
    const strategy = String(entry?.pr_coverage ?? '')
    if (!VALID_STRATEGIES.has(strategy)) {
      errors.push(`作业 '${job}' 的 pr_coverage='${strategy}' 非法`)
    }
    const prJobs = entry?.pr_jobs
    if (!Array.isArray(prJobs)) {
      errors.push(`作业 '${job}' 的 pr_jobs 必须为数组`)
    } else {
      if ((strategy === 'required' || strategy === 'risk-tiered') && prJobs.length === 0) {
        errors.push(`作业 '${job}' 声明为 ${strategy}，必须映射至少一个 pr-gate.yml 作业`)
      }
      for (const prJob of prJobs) {
        if (!prParsed.jobIds.has(prJob)) {
          errors.push(`作业 '${job}' 映射的 PR Gate 作业 '${prJob}' 在 pr-gate.yml 中不存在`)
        }
      }
    }
    const rationale = String(entry?.rationale ?? '').trim()
    if (rationale.length < 6) {
      errors.push(`作业 '${job}' 缺少有效 rationale 说明（至少 6 字）`)
    }
  }

  const allJobNames = new Set([...fullParsed.jobNames, ...prParsed.jobNames])
  for (const checkName of matrix.required_checks ?? []) {
    if (!allJobNames.has(checkName)) {
      errors.push(`Ruleset 必需检查名称 '${checkName}' 在 pr-gate.yml / full-ci-gate.yml 中缺失`)
    }
  }

  // 校验 critical_business_journeys：声明路径须真实存在且能触发 classify-pr-scope 的 run-critical-e2e
  if (Array.isArray(matrix.critical_business_journeys)) {
    for (const journey of matrix.critical_business_journeys) {
      const journeyId = String(journey?.id ?? '').trim() || '(unknown)'
      if (!Array.isArray(journey?.paths) || journey.paths.length === 0) {
        errors.push(`关键业务旅程 '${journeyId}' 缺少有效 paths 列表`)
        continue
      }
      for (const declaredPath of journey.paths) {
        const clean = String(declaredPath ?? '').trim()
        if (!clean) {
          errors.push(`关键业务旅程 '${journeyId}' 包含空路径`)
          continue
        }
        const exists =
          existsSync(join(repoRoot, clean)) ||
          existsSync(join(repoRoot, `${clean}.ts`)) ||
          existsSync(join(repoRoot, `${clean}.vue`))
        if (!exists) {
          errors.push(`关键业务旅程 '${journeyId}' 声明的路径 '${clean}' 在仓库中不存在`)
        }
        const probeFile = clean.endsWith('/') ? `${clean}Probe.vue` : `${clean}.ts`
        const scope = classifyPaths([probeFile])
        if (!scope['run-critical-e2e']) {
          errors.push(
            `关键业务旅程 '${journeyId}' 的路径 '${clean}' 未在 scripts/ci/classify-pr-scope.mjs 中触发 run-critical-e2e`,
          )
        }
      }
    }
  }

  return errors
}

export function main() {
  const errors = validateParity(root)
  if (errors.length > 0) {
    console.error(`❌ 不通过 | code=${GATE_CODE} | gate=${GATE_NAME} | exit_code=1`)
    for (const error of errors) console.error(`  - ${error}`)
    return 1
  }
  console.log(`✅ 通过 | code=${GATE_CODE} | gate=${GATE_NAME}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
