/**
 * CSS 设计 Token 存在性、深色嵌套作用域与增量样式异味守卫纯逻辑。
 *
 * 规则分层（全部升级为全仓零存量强制阻断；显式传入 changedLineRanges 时可降级为增量检查）：
 * - 未定义且无回退的项目 Token、深色 .pill-tabs 非直接子级泄漏、将 --el-fill-color-light 塌陷为卡片纯白
 * - 业务样式硬编码 #hex、无替代焦点环的 outline: none/0、正文字号 < 11px、循环动效缺减动效退场
 * - 桌面端业务/布局自定义实心高饱和主/绿/橙色块（要求使用 color-mix 磨砂浅底）
 */

export const PROJECT_TOKEN_PREFIX =
  /^--(?:color|surface|space|font|radius|shadow|overlay|layout|table|z|m|brand|ui|syntax|motion|button|input|card|page|workspace|form|line-height|text)-/

const HEX_EXEMPT_PATH_PATTERNS = [
  /^src\/styles\/tokens[^/]*\.css$/,
  /^src\/layout-mobile\/styles\/mobile-tokens\.css$/,
  /^src\/charts\//,
  /^src\/constants\/(?:theme|workflowStatusTheme)\.ts$/,
]

const SOLID_ACCENT_CHECK_PATH_PATTERN = /^src\/(?:views|components|layout)\//
const SOLID_ACCENT_EXEMPT_PATH_PATTERNS = [
  /^src\/views\/(?:login|auth)\//i,
  /\/Login\.vue$/,
  /^src\/charts\//,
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

function shouldCheckSolidAccentBlock(file) {
  if (!SOLID_ACCENT_CHECK_PATH_PATTERN.test(file)) return false
  return !SOLID_ACCENT_EXEMPT_PATH_PATTERNS.some((pattern) => pattern.test(file))
}

function hasExemptionComment(lines, lineIndex, tag) {
  const candidates = [lines[lineIndex] ?? '', lineIndex > 0 ? (lines[lineIndex - 1] ?? '') : '']
  for (const line of candidates) {
    const idx = line.indexOf(tag)
    if (idx === -1) continue
    let reason = line.slice(idx + tag.length)
    for (const closer of ['*/', '--!>', '-->']) {
      const end = reason.indexOf(closer)
      if (end !== -1) reason = reason.slice(0, end)
    }
    if (reason.trim().length >= 3) return true
  }
  return false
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
        detail:
          '深色 .pill-tabs 覆盖必须使用直接子级（> .el-tabs__header），禁止后代选择器污染嵌套页签',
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

    // 4. 全量：非 Token/图表文件禁止硬编码 #hex（传入 changedLineRanges 时仅检查变更行）
    if (!isHexExemptFile(file)) {
      for (const match of stripped.matchAll(
        /(?<![a-zA-Z0-9_-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g,
      )) {
        const line = lineNumberAt(stripped, match.index, block.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'hex-exempt:')) continue
        findings.push({
          rule: 'raw-hex-color',
          file,
          line,
          detail: `禁止硬编码颜色 ${match[0]}；请改用 tokens.css / mobile-tokens.css 语义变量（确需例外请加 /* hex-exempt: 原因 */）`,
        })
      }
    }

    // 5. 全量：禁止无替代焦点指示的 outline: none / outline: 0
    for (const match of stripped.matchAll(/\boutline\s*:\s*(?:none|0)\b/gi)) {
      const line = lineNumberAt(stripped, match.index, block.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'focus-ring-override:')) continue
      if (blockHasAlternativeFocusRing(stripped, match.index)) continue
      findings.push({
        rule: 'outline-none-without-ring',
        file,
        line,
        detail:
          '禁止 outline: none/0 且同规则块未提供替代焦点环（box-shadow/border-color）；请保留 :focus-visible 或注明 /* focus-ring-override: 原因 */',
      })
    }

    // 6. 全量：正文与控件字号下限 11px（0px 空白折叠除外；微缩缩略图等确需例外须注明 /* font-size-micro-ok: 原因 */）
    for (const match of stripped.matchAll(/\bfont-size\s*:\s*([0-9]+(?:\.[0-9]+)?)px\b/gi)) {
      const px = Number.parseFloat(match[1])
      if (!(px > 0 && px < 11)) continue
      const line = lineNumberAt(stripped, match.index, block.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'font-size-micro-ok:')) continue
      findings.push({
        rule: 'font-size-below-min',
        file,
        line,
        detail: `禁止字号 ${match[1]}px（低于 11px 可读下限）；请至少使用 11px 或语义字阶变量（微缩缩略图确需例外请加 /* font-size-micro-ok: 原因 */）`,
      })
    }

    // 7. 全量：循环动效（animation: ... infinite）须在同文件声明 @media (prefers-reduced-motion: reduce) 退场
    const hasReducedMotionGuard = /prefers-reduced-motion\s*:\s*reduce/i.test(stripped)
    if (!hasReducedMotionGuard) {
      for (const match of stripped.matchAll(
        /\banimation(?:-iteration-count)?\s*:[^;{}]*\binfinite\b/gi,
      )) {
        const line = lineNumberAt(stripped, match.index, block.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'reduced-motion-exempt:')) continue
        findings.push({
          rule: 'infinite-animation-without-reduced-motion',
          file,
          line,
          detail:
            '检测到 infinite 循环动效，但当前样式块缺少 @media (prefers-reduced-motion: reduce) 静默退场规则',
        })
      }
    }

    // 8. 全量：桌面业务/组件/布局禁止自定义实心主/成功/警告色块配反白文字（要求改用 color-mix 磨砂浅底）
    if (shouldCheckSolidAccentBlock(file)) {
      const solidBgPattern =
        /\bbackground(?:-color)?\s*:\s*var\(\s*(--(?:color-(?:primary|primary-hover|success|warning)|button-primary-bg))\s*\)\s*(?:!important\s*)?;/i
      const inverseColorPattern =
        /(?:^|[;\s])color\s*:\s*(?:white|#(?:fff|ffffff)\b|var\(\s*--(?:color-on-primary|color-on-status|color-bg-card|button-primary-text)\s*\))\s*(?:!important\s*)?;/i

      for (const blockMatch of stripped.matchAll(/\{([^{}]+)\}/g)) {
        const body = blockMatch[1]
        const bgMatch = body.match(solidBgPattern)
        if (!bgMatch || !inverseColorPattern.test(body)) continue
        const bgAbsoluteIndex = blockMatch.index + 1 + bgMatch.index
        const line = lineNumberAt(stripped, bgAbsoluteIndex, block.startLine)
        const blockOpenLine = lineNumberAt(stripped, blockMatch.index, block.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (
          hasExemptionComment(allLines, line - 1, 'solid-accent-ok:') ||
          hasExemptionComment(allLines, blockOpenLine - 1, 'solid-accent-ok:')
        ) {
          continue
        }
        findings.push({
          rule: 'solid-accent-button-block',
          file,
          line,
          detail: `禁止在桌面业务/布局中手写实心色块（${bgMatch[1]} 配反白文字）；请改用 color-mix 磨砂浅底（确需例外请加 /* solid-accent-ok: 原因 */）`,
        })
      }
    }

    // 9. 全量：禁止全局或组件样式对表单输入控件（特别是 .el-date-editor）设置固定像素/rem max-width，
    //    避免表单内日期/下拉/数字框与同列 el-input 右缘不齐（允许 100% / calc() / min() / none 与 query-form / popper）
    const formCtrlSelectorRe =
      /\.el-(?:date-editor|select|input-number|cascader|autocomplete|tree-select)\b/i
    const formCtrlExemptSelectorRe = /\.(?:query-form|el-picker-panel|el-popper)\b/i
    const fixedMaxWidthRe = /\bmax-width\s*:\s*([0-9]+(?:\.[0-9]+)?(?:px|rem))\b/i
    for (const ruleMatch of stripped.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
      const selector = ruleMatch[1]
      const body = ruleMatch[2]
      if (!formCtrlSelectorRe.test(selector) || formCtrlExemptSelectorRe.test(selector)) continue
      const mwMatch = body.match(fixedMaxWidthRe)
      if (!mwMatch) continue
      const mwIndex = ruleMatch.index + selector.length + 1 + mwMatch.index
      const selStartIndex = ruleMatch.index + (selector.length - selector.trimStart().length)
      const line = lineNumberAt(stripped, mwIndex, block.startLine)
      const selLine = lineNumberAt(stripped, selStartIndex, block.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (
        hasExemptionComment(allLines, line - 1, 'form-width-ok:') ||
        hasExemptionComment(allLines, selLine - 1, 'form-width-ok:')
      ) {
        continue
      }
      findings.push({
        rule: 'form-control-fixed-max-width',
        file,
        line,
        detail: `禁止对表单控件设置固定 max-width: ${mwMatch[1]}（会导致与同列 el-input / el-select 宽度不齐）；请保持 100% 列宽对齐（确需例外请加 /* form-width-ok: 原因 */）`,
      })
    }

    // 10. 全量：禁止桌面页面/业务样式直接给 .el-button 写死像素高度，按钮高度须统一由全局 --control-height-* Token 管控
    const isGlobalOrMobileButtonSheet =
      file === 'src/styles/element-override.css' ||
      file === 'src/styles/app.css' ||
      file === 'src/styles/tokens.css' ||
      file.startsWith('src/styles/mobile') ||
      file.startsWith('src/views-mobile/')
    if (!isGlobalOrMobileButtonSheet) {
      const btnHeightRe = /\b(?:min-)?height\s*:\s*([0-9]+(?:\.[0-9]+)?px)\b/i
      for (const ruleMatch of stripped.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
        const selector = ruleMatch[1]
        const body = ruleMatch[2]
        if (!/\.el-button\b/.test(selector)) continue
        if (/\.is-(?:link|text|circle)\b/.test(selector)) continue
        const hMatch = body.match(btnHeightRe)
        if (!hMatch) continue
        const hIndex = ruleMatch.index + selector.length + 1 + hMatch.index
        const selStartIndex = ruleMatch.index + (selector.length - selector.trimStart().length)
        const line = lineNumberAt(stripped, hIndex, block.startLine)
        const selLine = lineNumberAt(stripped, selStartIndex, block.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (
          hasExemptionComment(allLines, line - 1, 'button-height-ok:') ||
          hasExemptionComment(allLines, selLine - 1, 'button-height-ok:')
        ) {
          continue
        }
        findings.push({
          rule: 'el-button-fixed-height-override',
          file,
          line,
          detail: `禁止在业务/页面样式中硬写 .el-button 固定高度（${hMatch[0]}），请统一继承全局 --control-height-md / --control-height-sm（确需例外请加 /* button-height-ok: 原因 */）`,
        })
      }
    }

    // 9. 全量：禁止在 :hover / :focus 规则内声明 scrollbar-color（Chromium 121+ 会瞬间禁用 ::-webkit-scrollbar 触发宽度抖动），
    // 自动放行 @supports not selector(::-webkit-scrollbar) 内的 Firefox 专用回退块。
    const strippedNoFirefoxFallback = stripped.replace(
      /@supports\s+not\s+selector\s*\(\s*::-webkit-scrollbar\s*\)\s*\{[\s\S]*?\n\}/g,
      (m) => m.replace(/[^\n]/g, ' '),
    )
    const hoverRuleRe = /([^{}@]+)\{([^{}]+)\}/g
    for (const ruleMatch of strippedNoFirefoxFallback.matchAll(hoverRuleRe)) {
      const selector = ruleMatch[1] ?? ''
      if (!/:(?:hover|focus(?:-within|-visible)?)\b/.test(selector)) continue
      const body = ruleMatch[2] ?? ''
      const scMatch = /\bscrollbar-color\s*:[^;{}]+/i.exec(body)
      if (!scMatch) continue
      const scIndex = ruleMatch.index + selector.length + 1 + scMatch.index
      const selStartIndex = ruleMatch.index + (selector.length - selector.trimStart().length)
      const line = lineNumberAt(strippedNoFirefoxFallback, scIndex, block.startLine)
      const selLine = lineNumberAt(strippedNoFirefoxFallback, selStartIndex, block.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (
        hasExemptionComment(allLines, line - 1, 'scrollbar-color-ok:') ||
        hasExemptionComment(allLines, selLine - 1, 'scrollbar-color-ok:')
      ) {
        continue
      }
      findings.push({
        rule: 'hover-scrollbar-color-jitter',
        file,
        line,
        detail:
          '禁止在 :hover/:focus 规则中声明 scrollbar-color（Chromium 121+ 会禁用 ::-webkit-scrollbar 切回宽滚动条引发页面抖动）；请改用 ::-webkit-scrollbar-thumb 显色或包裹于 @supports not selector(::-webkit-scrollbar)（确需例外请加 /* scrollbar-color-ok: 原因 */）',
      })
    }
  }

  return findings
}
