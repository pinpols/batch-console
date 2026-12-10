/**
 * CSS 设计 Token 存在性、深色嵌套作用域与增量样式异味守卫纯逻辑。
 *
 * 规则分层：
 * - 全量强制阻断（当前主干零存量）：未定义且无回退的项目 Token、深色 .pill-tabs 非直接子级泄漏、
 *   将 --el-fill-color-light 塌陷为卡片纯白。
 * - 增量变更阻断（新增/修改行）：业务样式硬编码 #hex、无替代焦点环的 outline: none/0。
 */

export const PROJECT_TOKEN_PREFIX =
  /^--(?:color|surface|space|font|radius|shadow|overlay|layout|table|z|m|brand|ui|syntax|motion|button|input|card|page|workspace|form|line-height|text)-/

const HEX_EXEMPT_PATH_PATTERNS = [
  /^src\/styles\/tokens[^/]*\.css$/,
  /^src\/layout-mobile\/styles\/mobile-tokens\.css$/,
  /^src\/charts\//,
  /^src\/constants\/(?:theme|workflowStatusTheme)\.ts$/,
]

/**
 * 保留换行符地去除 CSS 块注释，保证后续正则定位的行号与原文一致。
 */
export function stripCssCommentsPreserveLines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
}

/**
 * 提取文本中所有自定义属性声明（含 CSS 声明、JS setProperty 与内联样式对象键）。
 */
export function collectDeclaredCssVars(text) {
  const vars = new Set()
  const stripped = stripCssCommentsPreserveLines(text)
  for (const match of stripped.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
    vars.add(match[1])
  }
  for (const match of text.matchAll(/setProperty\(\s*['"](--[a-zA-Z0-9_-]+)['"]/g)) {
    vars.add(match[1])
  }
  for (const match of text.matchAll(/['"](--[a-zA-Z0-9_-]+)['"]\s*:/g)) {
    vars.add(match[1])
  }
  return vars
}

/**
 * 从 .css 或 .vue 文件中提取样式片段及其在原文件中的起始 1-based 行号。
 */
export function extractStyleBlocks(file, text) {
  if (file.endsWith('.css')) {
    return [{ content: text, startLine: 1 }]
  }
  if (!file.endsWith('.vue')) return []
  const blocks = []
  const pattern = /<style\b[^>]*>([\s\S]*?)<\/style>/g
  for (const match of text.matchAll(pattern)) {
    const bodyStart = match.index + match[0].indexOf(match[1])
    const startLine = text.slice(0, bodyStart).split('\n').length
    blocks.push({ content: match[1], startLine })
  }
  return blocks
}

function lineNumberAt(text, index, baseLine = 1) {
  return baseLine + text.slice(0, index).split('\n').length - 1
}

function isLineInRanges(line, ranges) {
  if (!ranges || ranges.length === 0) return false
  return ranges.some(([start, end]) => line >= start && line <= end)
}

function isHexExemptFile(file) {
  return HEX_EXEMPT_PATH_PATTERNS.some((pattern) => pattern.test(file))
}

function hasExemptionComment(lines, lineIndex, tag) {
  const current = lines[lineIndex] ?? ''
  const previous = lineIndex > 0 ? (lines[lineIndex - 1] ?? '') : ''
  return current.includes(tag) || previous.includes(tag)
}

function blockHasAlternativeFocusRing(css, matchIndex) {
  const openBrace = css.lastIndexOf('{', matchIndex)
  const closeBrace = css.indexOf('}', matchIndex)
  if (openBrace === -1 || closeBrace === -1) return false
  const body = css.slice(openBrace + 1, closeBrace)
  return /\b(?:box-shadow|border-color)\s*:/i.test(body)
}

/**
 * 检查单个文件的 CSS Token 存在性、深色作用域及增量样式反模式。
 */
export function inspectCssTokensInFile({
  file,
  text,
  globalDeclaredVars,
  changedLineRanges = null,
}) {
  const findings = []
  const localDeclared = new Set(globalDeclaredVars)
  for (const name of collectDeclaredCssVars(text)) localDeclared.add(name)

  const blocks = extractStyleBlocks(file, text)
  const allLines = text.split('\n')

  for (const block of blocks) {
    const stripped = stripCssCommentsPreserveLines(block.content)

    // 1. 全量：禁止无回退地引用未定义的项目级 CSS Token
    for (const match of stripped.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g)) {
      const tokenName = match[1]
      const hasFallback = Boolean(match[2] && match[2].trim())
      if (PROJECT_TOKEN_PREFIX.test(tokenName) && !localDeclared.has(tokenName) && !hasFallback) {
        findings.push({
          rule: 'undefined-project-token',
          file,
          line: lineNumberAt(stripped, match.index, block.startLine),
          detail: `引用了未定义的项目 Token ${tokenName}（且无回退值）`,
        })
      }
    }

    // 2. 全量：禁止深色 .pill-tabs 使用宽泛后代选择器污染二级下划线页签
    for (const match of stripped.matchAll(/html\.dark\s+\.pill-tabs\s+\.el-tabs__/g)) {
      findings.push({
        rule: 'dark-pill-tabs-descendant',
        file,
        line: lineNumberAt(stripped, match.index, block.startLine),
        detail: '深色 .pill-tabs 覆盖必须使用直接子级（> .el-tabs__header），禁止后代选择器污染嵌套页签',
      })
    }

    // 3. 全量：禁止将 --el-fill-color-light 映射为纯白卡片底色导致表面层次塌陷
    for (const match of stripped.matchAll(
      /--el-fill-color-light\s*:\s*(?:var\(\s*--color-bg-card\s*\)|#(?:fff|ffffff)\b)/gi,
    )) {
      findings.push({
        rule: 'fill-light-card-collapse',
        file,
        line: lineNumberAt(stripped, match.index, block.startLine),
        detail: '--el-fill-color-light 不得直接映射为卡片纯白，需保持与卡片表面的层次对比',
      })
    }

    // 以下规则按变更行增量阻断，防止新增样式腐化且不制造存量噪音
    if (!changedLineRanges || changedLineRanges.length === 0) continue

    // 4. 增量：非 Token/图表文件禁止新增硬编码 #hex
    if (!isHexExemptFile(file)) {
      for (const match of stripped.matchAll(
        /(?<![a-zA-Z0-9_-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g,
      )) {
        const line = lineNumberAt(stripped, match.index, block.startLine)
        if (!isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'hex-exempt:')) continue
        findings.push({
          rule: 'raw-hex-color',
          file,
          line,
          detail: `新增硬编码颜色 ${match[0]}；请改用 tokens-handoff.css / mobile-tokens.css 语义变量（确需例外请加 /* hex-exempt: 原因 */）`,
        })
      }
    }

    // 5. 增量：禁止新增无替代焦点指示的 outline: none / outline: 0
    for (const match of stripped.matchAll(/\boutline\s*:\s*(?:none|0)\b/gi)) {
      const line = lineNumberAt(stripped, match.index, block.startLine)
      if (!isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'focus-ring-override:')) continue
      if (blockHasAlternativeFocusRing(stripped, match.index)) continue
      findings.push({
        rule: 'outline-none-without-ring',
        file,
        line,
        detail: '新增 outline: none/0 但同规则块未提供替代焦点环（box-shadow/border-color）；请保留 :focus-visible 或注明 /* focus-ring-override: 原因 */',
      })
    }
  }

  return findings
}
