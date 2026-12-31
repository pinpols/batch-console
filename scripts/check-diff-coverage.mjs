#!/usr/bin/env node
// 用途：校验本次变更新增或修改的可执行行是否达到覆盖率门槛（含新建未测文件按 0% 计入）。
// 用法：在仓库根目录执行 node scripts/check-diff-coverage.mjs [--base origin/main] [--coverage coverage/coverage-final.json] [--threshold 70]。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
let tsCompiler = null
try {
  tsCompiler = require('typescript')
} catch {
  tsCompiler = null
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GATE_CODE = 'FE_DIFF_COVERAGE'
const GATE_NAME = '增量覆盖率'

// 与 vite.config.ts 的 coverage.include 保持一致：这些核心目录的新建/改动文件即使未出现在 coverage-final.json 也必须计入 0% 覆盖。
const COVERED_SCOPE_PATTERNS = [
  /^src\/api\//,
  /^src\/utils\//,
  /^src\/stores\//,
  /^src\/composables\//,
  /^src\/router\//,
]
const TEST_OR_TYPE_FILE_RE = /(?:\.(?:test|spec)\.(?:ts|tsx|js|mjs)|\.d\.ts)$/

export function isInCoverageScope(file) {
  const clean = file.replace(/^\.\//, '')
  if (TEST_OR_TYPE_FILE_RE.test(clean)) return false
  if (!/\.(?:ts|tsx|js|mjs|vue)$/.test(clean)) return false
  return COVERED_SCOPE_PATTERNS.some((pattern) => pattern.test(clean))
}

function extractVueScriptSource(vueText) {
  const lines = vueText.split('\n')
  const output = new Array(lines.length).fill('')
  const scriptBlockRe = /<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi
  let match
  while ((match = scriptBlockRe.exec(vueText)) !== null) {
    const fullMatch = match[0]
    const body = match[1]
    const openTagEnd = fullMatch.indexOf('>') + 1
    const bodyStartOffset = match.index + openTagEnd
    const startLineIndex = vueText.slice(0, bodyStartOffset).split('\n').length - 1
    const bodyLines = body.split('\n')
    for (let i = 0; i < bodyLines.length; i += 1) {
      output[startLineIndex + i] = bodyLines[i]
    }
  }
  return output.join('\n')
}

function hasDeclareModifier(ts, node) {
  if (!ts.canHaveModifiers(node)) return false
  const modifiers = ts.getModifiers(node)
  return Boolean(modifiers?.some((mod) => mod.kind === ts.SyntaxKind.DeclareKeyword))
}

function resolveScriptKind(ts, file) {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX
  if (file.endsWith('.js') || file.endsWith('.mjs')) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

/**
 * 使用 TypeScript AST 收集源码中真正会产生运行时代码的 1-based 行号；
 * 跳过 interface、type alias、declare 环境声明、import 以及纯类型 export。
 */
export function collectExecutableLines(file, rawSource) {
  const sourceText = file.endsWith('.vue') ? extractVueScriptSource(rawSource) : rawSource
  if (!sourceText.trim()) return new Set()

  if (!tsCompiler) {
    throw new Error(
      '缺少 typescript 编译器依赖，拒绝回退到非 AST 解析；请在运行增量覆盖率前安装与 package-lock.json 一致的 typescript 版本。',
    )
  }

  const ts = tsCompiler
  const sourceFile = ts.createSourceFile(
    file.endsWith('.vue') ? `${file}.ts` : file,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    resolveScriptKind(ts, file),
  )
  const executableLines = new Set()
  const markStartLine = (node) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
    executableLines.add(line + 1)
  }

  const isRuntimeExpressionNode = (node) =>
    ts.isCallExpression(node) ||
    ts.isNewExpression(node) ||
    ts.isBinaryExpression(node) ||
    ts.isConditionalExpression(node) ||
    ts.isPropertyAccessExpression(node) ||
    ts.isElementAccessExpression(node) ||
    ts.isPropertyAssignment(node) ||
    ts.isShorthandPropertyAssignment(node) ||
    ts.isSpreadAssignment(node) ||
    ts.isSpreadElement(node) ||
    ts.isObjectLiteralExpression(node) ||
    ts.isArrayLiteralExpression(node) ||
    ts.isTemplateExpression(node) ||
    ts.isTaggedTemplateExpression(node) ||
    ts.isAwaitExpression(node) ||
    ts.isYieldExpression(node) ||
    ts.isPrefixUnaryExpression(node) ||
    ts.isPostfixUnaryExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isStringLiteral(node) ||
    ts.isNumericLiteral(node) ||
    ts.isBigIntLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isRegularExpressionLiteral(node) ||
    ts.isIdentifier(node) ||
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    node.kind === ts.SyntaxKind.ThisKeyword ||
    ts.isCaseClause(node) ||
    ts.isDefaultClause(node) ||
    ts.isCatchClause(node)

  const visit = (node) => {
    if (
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isEmptyStatement(node) ||
      ts.isTypeNode(node) ||
      ts.isTypeParameterDeclaration(node) ||
      hasDeclareModifier(ts, node)
    ) {
      return
    }
    if (ts.isImportEqualsDeclaration(node)) {
      if (!node.isTypeOnly) markStartLine(node)
      return
    }
    if (ts.isVariableDeclaration(node)) {
      // 跳过变量类型标注，仅对声明起点、解构默认值和初始化表达式统计可执行续行
      markStartLine(node)
      if (ts.isObjectBindingPattern(node.name) || ts.isArrayBindingPattern(node.name)) {
        visit(node.name)
      }
      if (node.initializer) visit(node.initializer)
      return
    }
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isConstructorDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node)
    ) {
      if (!node.body) return
      markStartLine(node)
      visit(node.body)
      return
    }
    if (ts.isPropertyDeclaration(node)) {
      if (node.initializer) {
        markStartLine(node)
        visit(node.initializer)
      }
      return
    }
    if (ts.isClassStaticBlockDeclaration(node)) {
      markStartLine(node)
      visit(node.body)
      return
    }
    if (ts.isClassDeclaration(node)) {
      markStartLine(node)
      for (const member of node.members) visit(member)
      return
    }
    if (ts.isEnumDeclaration(node)) {
      markStartLine(node)
      return
    }
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      if (ts.isBlock(node.body)) {
        visit(node.body)
      } else {
        markStartLine(node.body)
        visit(node.body)
      }
      return
    }
    if (
      ts.isVariableStatement(node) ||
      ts.isExpressionStatement(node) ||
      ts.isReturnStatement(node) ||
      ts.isThrowStatement(node) ||
      ts.isIfStatement(node) ||
      ts.isSwitchStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isTryStatement(node) ||
      ts.isBreakStatement(node) ||
      ts.isContinueStatement(node) ||
      ts.isDebuggerStatement(node) ||
      ts.isWithStatement(node) ||
      ts.isLabeledStatement(node) ||
      ts.isExportAssignment(node) ||
      isRuntimeExpressionNode(node)
    ) {
      markStartLine(node)
    }
    ts.forEachChild(node, visit)
  }

  for (const stmt of sourceFile.statements) {
    visit(stmt)
  }
  return executableLines
}

function resolveUncoveredSourceText(absolutePath, lineMap) {
  if (existsSync(absolutePath)) {
    return readFileSync(absolutePath, 'utf8')
  }
  const maxLine = Math.max(...lineMap.keys())
  const lines = Array.from({ length: maxLine }, (_, index) => lineMap.get(index + 1) ?? '')
  return lines.join('\n')
}

function parseArgs(argv) {
  const options = {
    base: process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : 'origin/main',
    coverage: 'coverage/coverage-final.json',
    threshold: 70,
  }
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--base') options.base = argv[++index]
    else if (argv[index] === '--coverage') options.coverage = argv[++index]
    else if (argv[index] === '--threshold') options.threshold = Number(argv[++index])
  }
  return options
}

export function parseDiffWithContent(diffText) {
  const changes = new Map()
  let current = null
  let lineNo = 0
  for (const line of diffText.split('\n')) {
    if (line.startsWith('+++ b/')) {
      current = line.slice('+++ b/'.length)
      if (!changes.has(current)) changes.set(current, new Map())
      continue
    }
    if (line.startsWith('+++ /dev/null')) {
      current = null
      continue
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (hunk && current) {
      lineNo = Number(hunk[1])
      const count = hunk[2] === undefined ? 1 : Number(hunk[2])
      if (count === 0) lineNo = 0
      continue
    }
    if (!current || lineNo <= 0) continue
    if (line.startsWith('+') && !line.startsWith('+++')) {
      changes.get(current).set(lineNo, line.slice(1))
      lineNo += 1
    } else if (!line.startsWith('-') && !line.startsWith('\\')) {
      lineNo += 1
    }
  }
  return changes
}

export function parseDiff(diffText) {
  const withContent = parseDiffWithContent(diffText)
  const changes = new Map()
  for (const [file, lineMap] of withContent) {
    changes.set(file, new Set(lineMap.keys()))
  }
  return changes
}

export function computeDiffCoverage(diffText, coverage, threshold) {
  const changes = parseDiffWithContent(diffText)
  const files = {}
  let covered = 0
  let total = 0
  for (const [file, lineMap] of changes) {
    if (lineMap.size === 0 || !/\.(ts|tsx|js|mjs|vue)$/.test(file)) continue
    const absolute = resolve(root, file)
    const entry =
      coverage[absolute] ??
      Object.entries(coverage).find(([candidate]) => candidate.endsWith(`/${file}`))?.[1]
    if (!entry?.statementMap || !entry?.s) {
      // 核心覆盖范围内的文件缺失于 coverage-final.json（典型为新建零单测文件），按新增可执行行 0% 计入，防止假绿。
      if (!isInCoverageScope(file)) continue
      const sourceText = resolveUncoveredSourceText(absolute, lineMap)
      const executableLines = collectExecutableLines(file, sourceText)
      let executableCount = 0
      for (const lineNo of lineMap.keys()) {
        if (executableLines.has(lineNo)) executableCount += 1
      }
      if (executableCount === 0) continue
      files[file] = { covered: 0, total: executableCount, uncoveredFile: true }
      total += executableCount
      continue
    }
    let fileCovered = 0
    let fileTotal = 0
    for (const [id, statement] of Object.entries(entry.statementMap)) {
      if (!lineMap.has(statement.start.line)) continue
      fileTotal += 1
      if (entry.s[id] > 0) fileCovered += 1
    }
    if (fileTotal === 0) continue
    files[file] = { covered: fileCovered, total: fileTotal }
    covered += fileCovered
    total += fileTotal
  }
  const percent = total === 0 ? 100 : (covered / total) * 100
  return { files, covered, total, percent, passed: percent >= threshold }
}

function loadCoverage(path) {
  if (!existsSync(path)) {
    console.error(
      `覆盖率文件不存在: ${path}（先运行 npm run test:unit -- --coverage --coverage.reporter=json）`,
    )
    return null
  }
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function main() {
  const options = parseArgs(process.argv.slice(2))
  const coverage = loadCoverage(resolve(root, options.coverage))
  if (!coverage) return 2
  const diff = execFileSync(
    'git',
    ['diff', '--unified=0', `${options.base}...HEAD`, '--', 'src', 'e2e/fixtures'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const result = computeDiffCoverage(diff, coverage, options.threshold)
  for (const [file, stat] of Object.entries(result.files)) {
    const note = stat.uncoveredFile ? ' (未命中任何单测)' : ''
    console.log(`  - ${file}: ${stat.covered}/${stat.total}${note}`)
  }
  const summary = `covered=${result.covered} total=${result.total} percent=${result.percent.toFixed(2)} threshold=${options.threshold}`
  if (!result.passed) {
    console.error(`❌ 不通过 | code=${GATE_CODE} | gate=${GATE_NAME} | exit_code=1`)
    console.error(`  - 新增/修改可执行行覆盖率不足：${summary}`)
    return 1
  }
  console.log(`✅ 通过 | code=${GATE_CODE} | gate=${GATE_NAME} | ${summary}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
