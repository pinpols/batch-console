#!/usr/bin/env node
// 用途：按变更文件路径细粒度分类前端 PR 门禁路由，供 pr-gate 与 full-ci-gate 复用（fail-closed）。
// 用法：EVENT_NAME=pull_request BASE_SHA=<sha> HEAD_SHA=<sha> node scripts/ci/classify-pr-scope.mjs

import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DOCKER_RELEVANT_EXACT = new Set([
  '.dockerignore',
  'package.json',
  'package-lock.json',
  'index.html',
  '.github/workflows/full-ci-gate.yml',
  'scripts/ci/classify-pr-scope.sh',
  'scripts/ci/classify-pr-scope.mjs',
])

const DEPS_FILES = new Set([
  'package.json',
  'package-lock.json',
  '.nvmrc',
  '.node-version',
])

const UNIT_RUNNER_SCRIPTS = new Set([
  'scripts/ci/merge-vitest-shards.mjs',
  'scripts/ci/compute-pr-shard-hash.mjs',
  'scripts/check-diff-coverage.mjs',
  'scripts/test-unit.sh',
  'scripts/lib/gate-result.sh',
  'scripts/ci/classify-pr-scope.sh',
  'scripts/ci/classify-pr-scope.mjs',
])

const BUILD_RUNNER_SCRIPTS = new Set([
  'scripts/check-release-compatibility.mjs',
  'scripts/check-bundle-size.mjs',
  'scripts/ci/compute-pr-shard-hash.mjs',
  'scripts/lib/gate-result.sh',
  'scripts/ci/classify-pr-scope.sh',
  'scripts/ci/classify-pr-scope.mjs',
])

const RELIABILITY_RUNNER_SCRIPTS = new Set([
  'scripts/report-task-performance.mjs',
  'scripts/run-playwright.mjs',
  'scripts/ci/compute-pr-shard-hash.mjs',
  'scripts/lib/gate-result.sh',
  'scripts/ci/classify-pr-scope.sh',
  'scripts/ci/classify-pr-scope.mjs',
])

const OPENAPI_SCRIPTS = new Set([
  'scripts/ci/resolve-backend-openapi.sh',
  'scripts/check-api-drift.sh',
  'scripts/gen-api-types.sh',
  'scripts/ci/classify-pr-scope.sh',
  'scripts/ci/classify-pr-scope.mjs',
])

const STATIC_ASSET_EXT_RE =
  /\.(png|ico|svg|jpg|jpeg|webp|gif|avif|woff|woff2|ttf|eot|webmanifest|json|xml|txt)$/i

const APP_CONFIG_EXACT = new Set([
  'index.html',
  'env.d.ts',
  '.prettierrc',
  '.prettierrc.json',
  '.prettierrc.cjs',
  '.prettierrc.mjs',
  '.editorconfig',
  '.gitignore',
])

function isDocsPath(p) {
  return (
    p.endsWith('.md') ||
    p.endsWith('.mdx') ||
    p.startsWith('docs/') ||
    p.startsWith('.agents/') ||
    p === 'LICENSE' ||
    p === 'NOTICE'
  )
}

function isWorkflowPath(p) {
  return p.startsWith('.github/workflows/')
}

function isDockerRelevantPath(p) {
  if (DOCKER_RELEVANT_EXACT.has(p)) return true
  if (
    p.startsWith('Dockerfile') ||
    p.startsWith('docker/') ||
    p.startsWith('nginx') ||
    p.startsWith('deploy/') ||
    p.startsWith('vite.config.')
  ) {
    return true
  }
  return false
}

function isRuntimeProgressVitestFile(p) {
  return p.startsWith('e2e/fixtures/runtime-progress/') && p.endsWith('.test.ts')
}

function isUnitTestPath(p) {
  if (
    p.startsWith('vitest.config.') ||
    p.startsWith('src/test/') ||
    p.startsWith('e2e/fixtures/runtime-progress/')
  ) {
    return true
  }
  if (!p.startsWith('src/')) return false
  return (
    p.endsWith('.test.ts') ||
    p.endsWith('.test.tsx') ||
    p.endsWith('.spec.ts') ||
    p.endsWith('.spec.tsx') ||
    p.includes('/__tests__/')
  )
}

function isReliabilityPath(p) {
  if (isRuntimeProgressVitestFile(p)) return false
  return (
    p.startsWith('e2e/') ||
    p.startsWith('playwright.') ||
    p === 'src/utils/taskPerformance.ts'
  )
}

function isStaticAssetPath(p) {
  return p.startsWith('public/') && STATIC_ASSET_EXT_RE.test(p)
}

function isApiPath(p) {
  return (
    p.startsWith('src/api/') ||
    p.startsWith('src/types/') ||
    p.startsWith('scripts/gen-api')
  )
}

function isI18nPath(p) {
  return p.startsWith('src/locales/') || p.startsWith('scripts/check-i18n')
}

function isAppConfigPath(p) {
  return (
    APP_CONFIG_EXACT.has(p) ||
    p.startsWith('vite.config.') ||
    p.startsWith('tsconfig') ||
    p.startsWith('eslint.config.') ||
    p.startsWith('postcss.config.') ||
    p.startsWith('tailwind.config.')
  )
}

/**
 * 对单条仓库相对路径归类，返回命中的域集合；未识别路径标记为 unknown（fail-closed）。
 * @param {string} rawPath
 * @returns {Set<string>}
 */
export function classifyPath(rawPath) {
  const p = rawPath.replace(/^\.\//, '')
  const scopes = new Set()

  if (isDocsPath(p)) scopes.add('docs')
  if (isWorkflowPath(p)) scopes.add('workflow')
  if (p.startsWith('.github/actions/')) scopes.add('ci-scripts')
  if (p.startsWith('scripts/')) scopes.add('ci-scripts')
  if (DEPS_FILES.has(p)) scopes.add('deps')
  if (isDockerRelevantPath(p)) scopes.add('docker-relevant')
  if (isApiPath(p)) scopes.add('api')
  if (isI18nPath(p)) scopes.add('i18n')
  if (isUnitTestPath(p)) scopes.add('unit-test')
  if (isReliabilityPath(p)) scopes.add('reliability')
  if (isStaticAssetPath(p)) scopes.add('assets')

  if (p.startsWith('public/') && /\.(js|mjs|cjs|ts)$/i.test(p)) {
    scopes.add('app-code')
  }
  if (isAppConfigPath(p)) {
    scopes.add('app-code')
  }
  if (p.startsWith('src/') && !isUnitTestPath(p) && !isI18nPath(p)) {
    scopes.add('app-code')
  }

  if (UNIT_RUNNER_SCRIPTS.has(p)) scopes.add('unit-runner')
  if (BUILD_RUNNER_SCRIPTS.has(p)) scopes.add('build-runner')
  if (RELIABILITY_RUNNER_SCRIPTS.has(p)) scopes.add('reliability-runner')
  if (OPENAPI_SCRIPTS.has(p)) scopes.add('openapi-runner')

  if (scopes.size === 0) scopes.add('unknown')
  return scopes
}

/**
 * 汇总多条变更路径，输出各门禁执行布尔值（fail-closed）。
 * @param {string[]} paths
 */
export function classifyPaths(paths) {
  const normalized = paths.map((p) => p.trim()).filter(Boolean)
  if (normalized.length === 0) {
    return fullFallbackResult()
  }

  const allScopes = new Set()
  let allDocs = true
  let allWorkflow = true

  for (const p of normalized) {
    const itemScopes = classifyPath(p)
    for (const s of itemScopes) allScopes.add(s)
    if (!isDocsPath(p) || itemScopes.has('unknown')) allDocs = false
    if (!isWorkflowPath(p)) allWorkflow = false
  }

  const has = (name) => allScopes.has(name)
  const unknown = has('unknown')
  const docsOnly = allDocs && !unknown
  const workflowOnly = !docsOnly && allWorkflow && !unknown

  const dockerRelevant = has('docker-relevant') || unknown
  const runFastLint = !docsOnly && !workflowOnly
  const runUnit =
    runFastLint &&
    (has('app-code') ||
      has('unit-test') ||
      has('deps') ||
      has('api') ||
      has('i18n') ||
      has('unit-runner') ||
      unknown)
  const runBuild =
    runFastLint &&
    (has('app-code') ||
      has('unit-test') ||
      has('assets') ||
      has('deps') ||
      has('api') ||
      has('i18n') ||
      dockerRelevant ||
      has('build-runner') ||
      unknown)
  const runReliability =
    runFastLint &&
    (has('app-code') ||
      has('deps') ||
      has('api') ||
      has('reliability') ||
      has('reliability-runner') ||
      unknown)
  const runOpenapiDrift =
    runFastLint &&
    (has('api') || has('deps') || has('openapi-runner') || unknown)
  const runNpmAudit = runFastLint && (has('deps') || unknown)

  return {
    'docs-only': docsOnly,
    'workflow-only': workflowOnly,
    'docker-relevant': dockerRelevant,
    'run-fast-lint': runFastLint,
    'run-unit': runUnit,
    'run-build': runBuild,
    'run-reliability': runReliability,
    'run-openapi-drift': runOpenapiDrift,
    'run-npm-audit': runNpmAudit,
    scopes: [...allScopes].sort(),
  }
}

export function fullFallbackResult() {
  return {
    'docs-only': false,
    'workflow-only': false,
    'docker-relevant': true,
    'run-fast-lint': true,
    'run-unit': true,
    'run-build': true,
    'run-reliability': true,
    'run-openapi-drift': true,
    'run-npm-audit': true,
    scopes: ['full'],
  }
}

function getChangedFiles(baseSha, headSha) {
  const out = execFileSync(
    'git',
    ['diff', '--no-renames', '--name-only', `${baseSha}...${headSha}`],
    { encoding: 'utf8' },
  )
  return out
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function main() {
  const eventName = process.env.EVENT_NAME || ''
  if (!eventName) {
    console.error('需要 GITHUB 事件名 (EVENT_NAME)')
    process.exit(1)
  }

  let result
  if (eventName === 'pull_request') {
    const baseSha = process.env.BASE_SHA || ''
    const headSha = process.env.HEAD_SHA || ''
    if (!baseSha || !headSha) {
      console.error('PR 范围判定缺少 BASE_SHA / HEAD_SHA')
      process.exit(1)
    }
    const files = getChangedFiles(baseSha, headSha)
    result = classifyPaths(files)
  } else {
    result = fullFallbackResult()
  }

  const outputKeys = [
    'docs-only',
    'workflow-only',
    'docker-relevant',
    'run-fast-lint',
    'run-unit',
    'run-build',
    'run-reliability',
    'run-openapi-drift',
    'run-npm-audit',
  ]

  const lines = outputKeys.map((key) => `${key}=${result[key]}`)
  lines.push(`scopes=${result.scopes.join(',')}`)

  const githubOutput = process.env.GITHUB_OUTPUT
  if (githubOutput) {
    appendFileSync(githubOutput, `${lines.join('\n')}\n`, 'utf8')
  }

  const summary = lines.join(' ')
  console.log(summary)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main()
}
