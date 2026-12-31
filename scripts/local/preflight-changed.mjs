#!/usr/bin/env node
/**
 * 按变更文件选择本地预检项。
 *
 * 目标不是替代 CI 全量门禁，而是在提交前拦住最常见、最便宜的漂移：
 * - locale 变更后忘跑 i18n
 * - API / 生成类型变更后忘跑 OpenAPI drift
 * - package 版本或 lockfile 漂移
 * - 文档站入口改坏
 * - src 代码改动后未做类型检查
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = new Set(process.argv.slice(2))
const staged = args.has('--staged')
const all = args.has('--all')

function gitChangedFiles() {
  const commands = all
    ? [
        ['diff', '--name-only', '-z', 'HEAD', '--'],
        ['ls-files', '--others', '--exclude-standard', '-z'],
      ]
    : [['diff', '--name-only', '-z', ...(staged ? ['--cached'] : ['HEAD']), '--']]
  const files = new Set()
  for (const commandArgs of commands) {
    const res = spawnSync('git', commandArgs, { encoding: 'utf8' })
    if (res.status !== 0) {
      process.stderr.write(res.stderr || res.stdout)
      process.exit(res.status ?? 1)
    }
    for (const file of res.stdout.split('\0').filter(Boolean)) {
      files.add(file)
    }
  }
  return [...files]
}

function hasAny(files, predicates) {
  return files.some((file) => predicates.some((p) => p(file)))
}

let gateTempDir
let failureFile
let statsFile
let ownsStatsFile = false
let runnerErrors = 0

function run(code, group, label, command, commandArgs) {
  const gateArgs = [
    'scripts/ci/run-gate.sh',
    '--group',
    group,
    code,
    label,
    '--',
    command,
    ...commandArgs,
  ]
  const res = spawnSync('bash', gateArgs, {
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      BATCH_GATE_COLLECT: '1',
      BATCH_GATE_FAILURE_FILE: failureFile,
      BATCH_GATE_STATS_FILE: statsFile,
    },
  })
  if (res.status !== 0) runnerErrors += 1
}

function runNpm(code, group, label, script, args = []) {
  run(code, group, label, 'npm', ['run', script, ...(args.length > 0 ? ['--', ...args] : [])])
}

function assertCollected() {
  const res = spawnSync(
    'bash',
    ['-c', 'source scripts/lib/gate-result.sh; gate_assert_collected'],
    {
      stdio: 'inherit',
      shell: false,
      env: {
        ...process.env,
        BATCH_GATE_FAILURE_FILE: failureFile,
        BATCH_GATE_STATS_FILE: ownsStatsFile ? statsFile : '',
        BATCH_GATE_SUMMARY_TITLE: '前端 preflight 按需门禁汇总',
      },
    },
  )
  rmSync(gateTempDir, { recursive: true, force: true })
  if (runnerErrors > 0 || res.status !== 0) process.exit(1)
}

function hasUnstagedChanges(paths) {
  const res = spawnSync('git', ['diff', '--quiet', '--', ...paths], { stdio: 'inherit' })
  if (res.status === 0) return false
  if (res.status === 1) return true
  process.exit(res.status ?? 1)
}

const files = gitChangedFiles()

if (files.length === 0) {
  console.log('[preflight] no changed files, skip')
  process.exit(0)
}

gateTempDir = mkdtempSync(join(tmpdir(), 'batch-console-preflight-'))
failureFile = join(gateTempDir, 'failures.tsv')
if (process.env.BATCH_GATE_STATS_FILE) {
  statsFile = process.env.BATCH_GATE_STATS_FILE
  ownsStatsFile = false
} else {
  statsFile = join(gateTempDir, 'stats.tsv')
  ownsStatsFile = true
}

run('FE_ENCODING', 'hygiene', 'UTF-8 文本编码', process.execPath, [
  'scripts/check-text-encoding.mjs',
  '--files',
  ...files,
])

const srcChanged = hasAny(files, [(f) => /^src\/.+\.(vue|ts|tsx)$/.test(f)])
const typecheckChanged = hasAny(files, [
  (f) => /^src\/.+\.(vue|ts|tsx)$/.test(f),
  (f) => /^tsconfig(?:\.(?:app|node|e2e))?\.json$/.test(f),
  (f) => f === 'vite.config.ts',
  (f) => /^e2e\/support\/.+\.ts$/.test(f),
  (f) =>
    /^e2e\/(?:critical-business-mock|ui-invariant-harness|visual-regression|mobile-smoke|mobile-accessibility|performance-.+)\.spec\.ts$/.test(
      f,
    ),
])
const eslintConfigChanged = hasAny(files, [
  (f) => f === 'eslint.config.js',
  (f) => /^e2e\/.+\.(ts|tsx)$/.test(f),
])
const lintStagedAlreadyDone = process.env.PREFLIGHT_LINT_STAGED_DONE === '1'
const localeChanged = hasAny(files, [
  (f) => /^src\/locales\/.+\.(ts|json)$/.test(f),
  (f) => /^src\/.+\.(vue|ts|tsx)$/.test(f),
])
const apiChanged = hasAny(files, [
  (f) => /^src\/api\/.+\.ts$/.test(f),
  (f) => f === 'src/types/api.generated.ts',
  (f) => /^src\/types\/.+\.ts$/.test(f),
])
const packageChanged = hasAny(files, [
  (f) => f === 'package.json',
  (f) => f === 'package-lock.json',
])
const docsChanged = hasAny(files, [
  (f) => /^docs\//.test(f),
  (f) => /^tools\/docs-bridge\/frontend\//.test(f),
  (f) => /^scripts\/docs-(prepare|build|serve|lib)\./.test(f),
  (f) => /^scripts\/check-docs(?:-freshness)?\.mjs$/.test(f),
  (f) => /^scripts\/lib\/docs-freshness\.mjs$/.test(f),
  (f) => /^scripts\/tests\/docs-freshness\.test\.mjs$/.test(f),
  (f) => /^scripts\/(lib\/docs-publication|tests\/docs-publication\.test)\.mjs$/.test(f),
])
const docsFreshnessScriptChanged = hasAny(files, [
  (f) => /^scripts\/check-docs-freshness\.mjs$/.test(f),
  (f) => /^scripts\/lib\/docs-freshness\.mjs$/.test(f),
  (f) => /^scripts\/tests\/docs-freshness\.test\.mjs$/.test(f),
])
const docsBuildChanged = hasAny(files, [
  (f) => /^tools\/docs-bridge\/frontend\//.test(f),
  (f) => /^scripts\/docs-(prepare|build|serve|lib)\./.test(f),
  (f) => /^scripts\/(lib\/docs-publication|tests\/docs-publication\.test)\.mjs$/.test(f),
])
const architectureChanged = hasAny(files, [
  (f) => /^src\/.+\.(vue|ts|tsx)$/.test(f),
  (f) => /^scripts\/check-architecture\.mjs$/.test(f),
])
const uiGuardChanged = hasAny(files, [
  (f) => /^src\/.+\.(vue|css|ts|tsx)$/.test(f),
  (f) =>
    /^scripts\/(?:check-(?:css-tokens|ui-antipatterns|table-widths)|lib\/(?:css-tokens|ui-antipatterns)-guard)\.mjs$/.test(
      f,
    ),
  (f) => /^scripts\/tests\/(?:css-tokens|ui-antipatterns|table-widths)\.test\.mjs$/.test(f),
])
const uiGuardScriptChanged = hasAny(files, [
  (f) =>
    /^scripts\/(?:check-(?:css-tokens|ui-antipatterns|table-widths)|lib\/(?:css-tokens|ui-antipatterns)-guard)\.mjs$/.test(
      f,
    ),
  (f) => /^scripts\/tests\/(?:css-tokens|ui-antipatterns|table-widths)\.test\.mjs$/.test(f),
])
const readabilityScriptChanged = hasAny(files, [
  (f) =>
    /^scripts\/(?:check-readability-calls|lib\/readability-callsite|tests\/readability-callsite\.test)\.mjs$/.test(
      f,
    ),
])
const shellChanged = hasAny(files, [
  (f) => /\.sh$/.test(f),
  (f) => /^\.husky\/(?:pre-commit|pre-push)$/.test(f),
  (f) => /^scripts\/check-shell(?:-scripts\.sh|-portability\.mjs)$/.test(f),
])
const scriptMetaChanged = hasAny(files, [(f) => /^scripts\//.test(f)])
const testQuarantineChanged = hasAny(files, [
  (f) => /\.(?:test|spec)\.(?:ts|tsx|js|mjs)$/.test(f),
  (f) => f === 'scripts/check-test-quarantine.mjs',
])
const baselineChanged = hasAny(files, [
  (f) =>
    /^config\/(?:maintainability-baseline|ui-complexity-baseline|baseline-expansion-approvals)\.json$/.test(
      f,
    ),
  (f) => f === 'scripts/check-governance-baseline-expansion.mjs',
])
const testFixtureSourceChanged = hasAny(files, [
  (f) => /^src\/.+\.(vue|ts|tsx)$/.test(f),
  (f) => /^e2e\/.+\.(spec\.ts|cjs|mjs|json)$/.test(f),
  (f) => f === 'playwright.config.cjs',
  (f) => f === 'playwright.reliability.config.cjs',
  (f) => f === 'playwright.ui-harness.config.cjs',
  (f) => f === 'src/constants/storageKeys.json',
  (f) => f === 'scripts/check-test-fixture-sources.mjs',
])
const performanceReliabilityChanged = hasAny(files, [
  (f) => /^e2e\/performance-.+\.spec\.ts$/.test(f),
  (f) =>
    /^e2e\/support\/(?:task-performance|performance-evidence|resource-tracker|ui-harness-mocks|mobile-mocks)\.ts$/.test(
      f,
    ),
  (f) => f === 'playwright.reliability.config.cjs',
  (f) =>
    /^src\/(?:utils\/taskPerformance|composables\/(?:taskPerformance\.integration|sseTaskPerformance\.integration|useListFilterFeedback|useLatestListLoad|useSseAutoReload|useProgressSnapshot|useInfiniteList))\.ts$/.test(
      f,
    ),
])
const taskPerformanceReportChanged = hasAny(files, [
  (f) => f === 'scripts/report-task-performance.mjs',
  (f) => f === 'scripts/tests/task-performance-report.test.mjs',
])
const releaseCompatChanged = hasAny(files, [
  (f) => f === 'scripts/check-release-compatibility.mjs',
  (f) => f === 'scripts/tests/release-compatibility.test.mjs',
  (f) => f === 'scripts/tests/startup-asset-recovery.test.mjs',
  (f) => f === 'public/app-bootstrap.js',
  (f) => f === 'nginx/default.conf.template',
  (f) => f === 'vite.config.ts',
  (f) => f === 'index.html',
])
const environmentChanged = hasAny(files, [
  (f) => /^\.env/.test(f),
  (f) => /^config\/frontend-env\.json$/.test(f),
  (f) => f === 'Dockerfile' || /^docker-compose/.test(f),
  (f) => /^\.github\/workflows\//.test(f),
])
const containerGovernanceChanged = hasAny(files, [
  (f) => f === 'Dockerfile' || /^docker-compose.*\.ya?ml$/.test(f),
  (f) => f === '.github/workflows/build-image.yml',
  (f) => f === 'scripts/check-container-governance.mjs',
  (f) => f === 'scripts/tests/container-governance.test.mjs',
])
const containerGovernanceScriptChanged = hasAny(files, [
  (f) => f === 'scripts/check-container-governance.mjs',
  (f) => f === 'scripts/tests/container-governance.test.mjs',
])
const workflowChanged = hasAny(files, [
  (f) => /^\.github\/workflows\//.test(f),
  (f) => f === 'docs/governance/ci-gate-coverage-matrix.json',
  (f) => f === 'scripts/check-ci-gate-parity.mjs',
  (f) => f === 'scripts/ci/classify-pr-scope.mjs',
])
const complianceChanged = hasAny(files, [
  (f) => f === 'package.json' || f === 'package-lock.json',
  (f) => /^scripts\/(generate-frontend-compliance|check-compliance-drift)\.mjs$/.test(f),
])
const releaseImpact = hasAny(files, [
  (f) =>
    /^(src\/|public\/|index\.html$|vite\.config\.ts$|Dockerfile$|docker-compose.*\.ya?ml$|nginx\/|package(?:-lock)?\.json$)/.test(
      f,
    ),
])

const commentScopeChanged = hasAny(files, [
  (f) => /^(src|e2e|scripts)\/.+\.(cjs|css|js|mjs|sh|ts|tsx|vue)$/.test(f),
  (f) =>
    [
      'eslint.config.js',
      'playwright.config.cjs',
      'playwright.visual.config.cjs',
      'playwright.reliability.config.cjs',
      'playwright.ui-harness.config.cjs',
      'vite.config.ts',
    ].includes(f),
])

if (commentScopeChanged) {
  run('FE_COMMENTS', 'quality', '中文解释性注释', process.execPath, [
    'scripts/check-comment-language.mjs',
    '--files',
    ...files,
  ])
}

if (packageChanged) {
  if (staged) {
    if (hasUnstagedChanges(['package.json', 'package-lock.json'])) {
      console.error('[preflight] package 文件还有未暂存改动，拒绝自动生成合规快照')
      runnerErrors += 1
    } else {
      run('FE_SBOM_SYNC', 'supply-chain', '重建并暂存 SBOM 与许可证清单', 'bash', [
        '-c',
        'npm run compliance:sbom && git add -- docs/compliance/sbom.json docs/compliance/THIRD-PARTY-LICENSES.md',
      ])
    }
  }
  runNpm('FE_VERSION', 'configuration', '版本对齐', 'check:version')
}

if (eslintConfigChanged || (srcChanged && !lintStagedAlreadyDone)) {
  runNpm('FE_LINT', 'quality', 'ESLint', 'lint:check')
}

if (typecheckChanged) {
  runNpm('FE_TYPECHECK', 'quality', 'TypeScript 类型检查', 'typecheck')
}

if (srcChanged) {
  runNpm('FE_READABILITY_CALLS', 'quality', '调用现场深层嵌套', 'check:readability-calls')
}

if (readabilityScriptChanged) {
  runNpm('FE_READABILITY_CALLS_TEST', 'testing', '调用现场门禁正反例', 'test:readability-calls')
}

if (localeChanged) {
  runNpm('FE_I18N', 'localization', '国际化词条一致性', 'check:i18n')
}

if (apiChanged) {
  runNpm('FE_API_DRIFT', 'contracts', 'OpenAPI 漂移', 'gen:api:check')
}

if (architectureChanged) {
  runNpm('FE_ARCHITECTURE', 'quality', '架构边界', 'check:architecture')
  runNpm('FE_MAINTAINABILITY', 'quality', '可维护性限制', 'check:maintainability')
}

if (uiGuardChanged) {
  runNpm('FE_UI_COMPLEXITY', 'quality', 'UI 复杂度预算', 'check:ui-complexity')
  runNpm('FE_CSS_TOKENS', 'quality', 'CSS 设计 Token 与深色作用域', 'check:css-tokens')
  runNpm('FE_UI_ANTIPATTERNS', 'quality', '桌面与移动 UI 交互反模式', 'check:ui-antipatterns')
  runNpm('FE_TABLE_WIDTHS', 'quality', '表格列宽预算', 'check:table-widths')
}

if (uiGuardScriptChanged) {
  runNpm('FE_CSS_TOKENS_TEST', 'testing', 'CSS Token 门禁正反例', 'test:css-tokens')
  runNpm('FE_UI_ANTIPATTERNS_TEST', 'testing', 'UI 反模式门禁正反例', 'test:ui-antipatterns')
  run('FE_TABLE_WIDTHS_TEST', 'testing', '表格列宽门禁正反例', process.execPath, [
    '--test',
    'scripts/tests/table-widths.test.mjs',
  ])
}

if (testQuarantineChanged) {
  runNpm('FE_TEST_QUARANTINE', 'testing', '测试隔离治理', 'check:test:quarantine')
}

if (baselineChanged) {
  runNpm('FE_BASELINE_EXPANSION', 'governance', '治理基线扩张审批', 'check:baseline-expansion')
}

if (shellChanged) {
  runNpm('FE_SHELL', 'governance', 'Shell 治理', 'check:shell')
  runNpm('FE_SHELL_PORTABILITY', 'governance', 'Shell 跨平台兼容性', 'check:shell:portability')
}

if (scriptMetaChanged) {
  runNpm('FE_SCRIPT_METADATA', 'governance', '脚本头、索引与语言白名单', 'check:script:metadata')
}

const changedScriptTests = files.filter(
  (f) => /^scripts\/tests\/.+\.test\.mjs$/.test(f) && f !== 'scripts/tests/nginx-routing.test.mjs',
)
if (changedScriptTests.length > 0) {
  run('FE_CHANGED_SCRIPT_TESTS', 'testing', '变更脚本单测（自动发现）', process.execPath, [
    '--test',
    ...changedScriptTests,
  ])
}

if (testFixtureSourceChanged) {
  runNpm(
    'FE_TEST_FIXTURE_SOURCES',
    'testing',
    '测试 fixture 事实来源',
    'check:test-fixture-sources',
  )
}

if (performanceReliabilityChanged) {
  runNpm('FE_PERFORMANCE_UNIT', 'testing', '任务性能与可靠性定向单测', 'test:performance:unit')
}

if (taskPerformanceReportChanged) {
  runNpm(
    'FE_TASK_PERFORMANCE_REPORT_TEST',
    'testing',
    '任务性能报告门禁正反例',
    'test:task-performance-report',
  )
}

if (releaseCompatChanged) {
  runNpm('FE_RELEASE_COMPAT_TEST', 'testing', '发布兼容与回退门禁正反例', 'test:release-compat')
}

if (environmentChanged) {
  runNpm('FE_ENV', 'configuration', '环境变量治理', 'check:env')
}

if (containerGovernanceChanged) {
  runNpm('FE_CONTAINER_GOVERNANCE', 'governance', '容器镜像与 Compose 标签治理', 'check:container')
}

if (containerGovernanceScriptChanged) {
  runNpm('FE_CONTAINER_GOVERNANCE_TEST', 'testing', '容器标签治理门禁正反例', 'test:container')
}

if (workflowChanged) {
  runNpm('FE_WORKFLOWS', 'governance', 'Workflow 治理', 'check:workflows')
  runNpm('FE_CI_PARITY', 'governance', 'PR 与 Full Gate 覆盖差异治理', 'check:ci-parity')
}

if (docsChanged) {
  runNpm('FE_DOCS', 'docs', '文档链接与路径', 'check:docs')
  runNpm('FE_DOCS_FRESHNESS', 'docs', '文档索引与状态新鲜度', 'check:docs-freshness')
  runNpm('FE_GO_LIVE_READINESS', 'docs', '上线准入文档覆盖', 'check:go-live-readiness')
}

if (docsFreshnessScriptChanged) {
  runNpm('FE_DOCS_FRESHNESS_TEST', 'testing', '文档新鲜度门禁正反例', 'test:docs-freshness')
}

if (docsBuildChanged) {
  runNpm('FE_DOCS_BUILD', 'docs', '统一文档构建', 'docs:build')
}

if (complianceChanged) {
  runNpm('FE_COMPLIANCE', 'supply-chain', 'SBOM 与许可证漂移', 'compliance:check')
}

if (releaseImpact) {
  runNpm('FE_CHANGELOG', 'docs', 'Changelog 覆盖', 'check:changelog')
}

assertCollected()
console.log('\n[preflight] changed-file checks passed')
