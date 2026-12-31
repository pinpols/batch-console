#!/usr/bin/env node
// 用途：阻止静默跳过的测试，并要求隔离项声明 Issue、责任人与到期日。
// 用法：在仓库根目录执行 node scripts/check-test-quarantine.mjs [--today YYYY-MM-DD]。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GATE_CODE = 'TEST_QUARANTINE'
const GATE_NAME = '测试隔离治理'
const UNCONDITIONAL_PATTERNS = [
  /\.\s*(?:skip|fixme)\s*\(\s*(['"`]|\))/,
  /\b(?:xit|xtest|xdescribe)\s*\(/,
  /\b(?:test|it|describe)\s*\([^)]*\{\s*[^}]*\bskip\s*:\s*true\b/,
]
const UNCONDITIONAL_BOOL_TRUE = /\b(?:test|it|describe)\.(?:skip|fixme)\(\s*true\b/
const EXCLUSIVE_PATTERNS = [
  /\.\s*only\s*\(/,
  /\b(?:fit|fdescribe)\s*\(/,
  /\b(?:test|it|describe)\s*\([^)]*\{\s*[^}]*\bonly\s*:\s*true\b/,
]
const ANNOTATION = /quarantine:\s*issue=(\S+)\s+owner=(@?\S+)\s+expires=(\d{4}-\d{2}-\d{2})/

/**
 * 判断行内指定字符偏移是否位于单/双/模板字符串字面量或行注释内部，避免误报门禁自测夹具字符串。
 */
function isInsideStringOrComment(line, targetIndex) {
  let quote = null
  for (let i = 0; i < targetIndex; i += 1) {
    const ch = line[i]
    if (quote) {
      if (ch === '\\') {
        i += 1
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '/' && line[i + 1] === '/') return true
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch
    }
  }
  return quote !== null
}

function matchesCode(line, regex) {
  const m = regex.exec(line)
  if (!m) return false
  return !isInsideStringOrComment(line, m.index)
}

/**
 * 判断 `test.skip(true, ...)` / `test.fixme(true, ...)` 是否处于条件分支（if/else/switch/catch）内部。
 * 若直接位于顶层或 `test(...)` / `describe(...)` 块顶层，则属于无条件跳过，必须登记隔离注释。
 */
function isGuardedByConditionalBranch(lines, lineIndex) {
  const currentLine = lines[lineIndex]
  const match = UNCONDITIONAL_BOOL_TRUE.exec(currentLine)
  if (!match) return false
  const prefix = currentLine.slice(0, match.index)
  if (/\bif\s*\(/.test(prefix) || /\belse\b/.test(prefix) || /\?\s*$/.test(prefix.trim())) {
    return true
  }

  const currentIndent = currentLine.match(/^(\s*)/)[1].length
  if (currentIndent === 0) return false

  for (let i = lineIndex - 1; i >= 0; i -= 1) {
    const candidate = lines[i]
    const trimmed = candidate.trim()
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
      continue
    }
    const indent = candidate.match(/^(\s*)/)[1].length
    if (indent >= currentIndent) continue
    if (/^(?:}\s*)?(?:if\s*\(|else\b|catch\s*\(|case\b|default\s*:)/.test(trimmed)) {
      return true
    }
    // 遇到缩进更小的非条件语句（如 test( / describe( / beforeEach(），说明位于用例顶层
    return false
  }
  return false
}

export function testFiles() {
  const output = execFileSync(
    'git',
    [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
      '--',
      'src',
      'e2e',
      'scripts/tests',
    ],
    { cwd: root, encoding: 'utf8' },
  )
  return output
    .split('\0')
    .filter(Boolean)
    .filter((file) => /\.(test|spec)\.(ts|tsx|js|mjs)$/.test(file))
}

export function checkContent(file, content, today) {
  const errors = []
  const lines = content.split('\n')
  lines.forEach((line, index) => {
    const trimmed = line.trim()
    if (
      !trimmed ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*')
    ) {
      return
    }

    if (EXCLUSIVE_PATTERNS.some((re) => matchesCode(line, re))) {
      errors.push(`${file}:${index + 1}: exclusive-test: 提交中不能保留 .only / fit / fdescribe`)
    }

    const isDirectUnconditional = UNCONDITIONAL_PATTERNS.some((re) => matchesCode(line, re))
    const isUnconditionalTrue =
      matchesCode(line, UNCONDITIONAL_BOOL_TRUE) && !isGuardedByConditionalBranch(lines, index)

    if (!isDirectUnconditional && !isUnconditionalTrue) return

    const annotation = `${lines[index - 1] ?? ''}\n${line}`
    const match = ANNOTATION.exec(annotation)
    if (!match) {
      errors.push(
        `${file}:${index + 1}: missing-quarantine: 无条件跳过需声明 issue、owner 和 expires`,
      )
      return
    }
    if (match[3] < today) {
      errors.push(`${file}:${index + 1}: expired-quarantine: 隔离已于 ${match[3]} 到期`)
    }
  })
  return errors
}

export function main() {
  const today = new Date().toISOString().slice(0, 10)
  const errors = []
  for (const file of testFiles()) {
    const absolute = join(root, file)
    if (!existsSync(absolute)) continue
    errors.push(...checkContent(file, readFileSync(absolute, 'utf8'), today))
  }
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
