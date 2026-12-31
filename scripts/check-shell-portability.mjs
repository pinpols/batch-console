#!/usr/bin/env node
// 用途：检查 Shell 脚本在 Linux CI 与 macOS 本地的跨平台兼容性，以及内嵌 bash -c / sh -c 语法正确性。
// 用法：在仓库根目录执行 node scripts/check-shell-portability.mjs。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const GATE_CODE = 'SHELL_PORTABILITY'
const GATE_NAME = 'Shell 跨平台兼容性'
const EXTRA_FILES = ['.husky/pre-commit', '.husky/pre-push']
const EXEMPTION = /^#\s*shell-min-version:\s*4\b/m

// Linux/macOS 命令差异规则：永远不受 # shell-min-version: 4 豁免
const PORTABILITY_LINE_RULES = [
  {
    name: 'bsd-sed-in-place',
    pattern: /\bsed\s+-i\s+(['"]{2}|'')/,
    message: '使用临时文件 + mv，替代 BSD 专属的 sed -i。',
  },
  {
    name: 'bsd-date-v',
    pattern: /\bdate\s+-v[+-]?\d/,
    message: '使用可移植的时间计算，替代 BSD 专属的 date -v。',
  },
  {
    name: 'bsd-stat-f-without-linux-fallback',
    pattern: /\bstat\s+-f\b/,
    allow: /\|\|\s*stat\s+-c\b/,
    message: 'stat -f 必须提供 Linux 的 stat -c 回退。',
  },
  {
    name: 'macos-open',
    pattern: /\bopen\s+-a\b/,
    message: 'open 仅 macOS 可用，请加 OS 判断或改用跨平台命令。',
  },
  {
    name: 'pbcopy-pbpaste',
    pattern: /\b(pbcopy|pbpaste)\b/,
    message: 'pbcopy/pbpaste 仅 macOS 可用，不要用于仓库自动化。',
  },
  {
    name: 'osascript',
    pattern: /\bosascript\b/,
    message: 'osascript 仅 macOS 可用，不要用于仓库自动化。',
  },
  {
    name: 'gnu-xargs-r',
    pattern: /\bxargs\b[^|;\n]*\s-r\b/,
    message: 'BSD xargs 不支持 -r，请改用读循环。',
  },
]

// Bash 3.2 语法兼容规则：仅在文件头显式声明 # shell-min-version: 4 时豁免
const BASH32_LINE_RULES = [
  {
    name: 'lowercase-expansion',
    pattern: /\$\{[A-Za-z_][A-Za-z0-9_]*,,}/,
    message: 'Bash 3.2 不支持 ${var,,}，请使用 tr。',
  },
  {
    name: 'uppercase-expansion',
    pattern: /\$\{[A-Za-z_][A-Za-z0-9_]*\^\^}/,
    message: 'Bash 3.2 不支持 ${var^^}，请使用 tr。',
  },
  { name: 'mapfile', pattern: /\bmapfile\b/, message: 'mapfile 需要 Bash 4+，请改用 while read。' },
  {
    name: 'readarray',
    pattern: /\breadarray\b/,
    message: 'readarray 需要 Bash 4+，请改用 while read。',
  },
  {
    name: 'associative-array',
    pattern: /\b(declare|local|typeset)\s+-[A-Za-z]*A(\s|$)/,
    message: '关联数组需要 Bash 4+，请改用索引数组或其他查表方式。',
  },
  {
    name: 'bash42-var-test',
    pattern: /\[\[\s+-v\s+[A-Za-z_][A-Za-z0-9_]*/,
    message: '[[ -v var ]] 需要 Bash 4.2+，请改用 [[ -n "${var+x}" ]] 兼容 macOS Bash 3.2。',
  },
]

const FILE_RULES = [
  {
    name: 'shasum-sha256-without-fallback',
    usage: /\bshasum\s+-a\s+256\b/,
    fallback: /\bsha256sum\b/,
    message: 'Linux 使用 sha256sum，shasum 仅作回退。',
  },
  {
    name: 'shasum-sha512-without-fallback',
    usage: /\bshasum\s+-a\s+512\b/,
    fallback: /\bsha512sum\b/,
    message: 'Linux 使用 sha512sum，shasum 仅作回退。',
  },
  {
    name: 'shasum-without-linux-fallback',
    usage: /\bshasum\b/,
    fallback: /\b(sha1sum|sha256sum|sha512sum)\b/,
    message: '许多 Linux 镜像没有 shasum，请优先 sha*sum。',
  },
  {
    name: 'md5-without-md5sum',
    usage: /\bmd5\s+-[A-Za-z]/,
    fallback: /\bmd5sum\b/,
    message: 'md5 仅 macOS 可用，请使用 md5sum 回退。',
  },
]

function isCommentOrBlank(line) {
  const trimmed = line.trim()
  return trimmed === '' || trimmed.startsWith('#')
}

function isBash4Declared(content) {
  return EXEMPTION.test(content.split('\n').slice(0, 15).join('\n'))
}

/**
 * 提取单行内静态 `bash -c '...'` / `sh -c "..."` 字符串并用 `bash -n` / `sh -n` 校验语法，
 * 拦截外层 `bash -n` 无法发现的内嵌脚本语法错误。
 */
function checkNestedShellSyntax(relativePath, lines) {
  const errors = []
  const nestedRe = /\b(bash|sh)\s+(?:-[a-zA-Z]+\s+)*-c\s+(['"])/g

  lines.forEach((line, index) => {
    if (isCommentOrBlank(line)) return
    nestedRe.lastIndex = 0
    let m
    while ((m = nestedRe.exec(line)) !== null) {
      const shellBin = m[1]
      const quote = m[2]
      const start = m.index + m[0].length
      let end = -1
      let script = ''
      for (let i = start; i < line.length; i += 1) {
        const ch = line[i]
        if (quote === '"' && ch === '\\' && i + 1 < line.length) {
          const next = line[i + 1]
          if (next === '"' || next === '$' || next === '`' || next === '\\') {
            script += next
          } else {
            script += ch + next
          }
          i += 1
          continue
        }
        if (ch === quote) {
          end = i
          break
        }
        script += ch
      }
      if (end === -1) continue
      const trimmed = script.trim()
      // 跳过纯变量间接执行（如 bash -c "$CMD"）
      if (!trimmed || /^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?$/.test(trimmed)) continue

      try {
        execFileSync(shellBin, ['-n'], {
          input: `${trimmed}\n`,
          stdio: ['pipe', 'pipe', 'pipe'],
          encoding: 'utf8',
        })
      } catch (err) {
        const detail = String(err.stderr || err.message || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)[0]
        errors.push(
          `${relativePath}:${index + 1}: nested-shell-syntax: 内嵌 ${shellBin} -c 语法错误: ${detail || 'syntax error'}`,
        )
      }
    }
  })

  return errors
}

export function scanContent(relativePath, content) {
  const bash4Only = isBash4Declared(content)
  const activeLineRules = bash4Only
    ? PORTABILITY_LINE_RULES
    : [...PORTABILITY_LINE_RULES, ...BASH32_LINE_RULES]
  const errors = []
  const lines = content.split('\n')
  lines.forEach((line, index) => {
    if (isCommentOrBlank(line)) return
    for (const rule of activeLineRules) {
      if (!rule.pattern.test(line)) continue
      if (rule.allow?.test(line)) continue
      errors.push(`${relativePath}:${index + 1}: ${rule.name}: ${rule.message}`)
    }
  })
  for (const rule of FILE_RULES) {
    if (!rule.usage.test(content) || rule.fallback.test(content)) continue
    const line = lines.findIndex((candidate) => rule.usage.test(candidate))
    errors.push(`${relativePath}:${line + 1}: ${rule.name}: ${rule.message}`)
  }
  errors.push(...checkNestedShellSyntax(relativePath, lines))
  return errors
}

export function shellFiles() {
  const tracked = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.sh'],
    { cwd: root, encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean)
  for (const extra of EXTRA_FILES) {
    if (existsSync(join(root, extra)) && !tracked.includes(extra)) tracked.push(extra)
  }
  return tracked
}

export function scanRepository(files = shellFiles()) {
  const errors = []
  for (const file of files) {
    const absolute = join(root, file)
    if (!existsSync(absolute)) continue
    errors.push(...scanContent(relative(root, absolute), readFileSync(absolute, 'utf8')))
  }
  return errors
}

export function main() {
  const files = shellFiles()
  const errors = scanRepository(files)
  if (errors.length > 0) {
    console.error(`❌ 不通过 | code=${GATE_CODE} | gate=${GATE_NAME} | exit_code=1`)
    for (const error of errors) console.error(`  - ${error}`)
    return 1
  }
  console.log(`✅ 通过 | code=${GATE_CODE} | gate=${GATE_NAME} | files=${files.length}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main())
}
