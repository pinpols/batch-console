/**
 * Vue 模板与桌面/移动端交互反模式静态守卫纯逻辑。
 *
 * 规则分层（全部升级为全仓零存量强制阻断；显式传入 changedLineRanges 时可降级为增量检查）：
 *   1. copyable-inside-overflow-tooltip：静态 show-overflow-tooltip 列内嵌 <CopyableText>
 *   2. bare-el-pagination：业务视图直接使用裸 <el-pagination>（应使用 TablePagerBar / ProTable）
 *   3. mobile-native-select：移动端视图使用原生 <select>（应使用 MPickerSheet）
 *   4. mobile-desktop-dag-embed：移动端视图直接嵌入桌面重型 DAG 画布
 *   5. mobile-wallet-missing-inert：移动端叠卡折叠容器缺少 :inert 或 :aria-hidden
 *   6. tooltip-button-missing-trigger-keys：<el-tooltip> 包裹按钮时缺少 :trigger-keys="[]"
 *   7. raw-json-parse-in-view：桌面/移动业务视图直接使用原生 JSON.parse（应优先 safeParseJson / parseJsonSafe）
 *   8. fixed-column-misuses-min-width：固定性质表格列（DatetimeColumn 或 align="right" 数值列）禁止使用 min-width 挤占主体列
 *   9. raw-chinese-in-template：业务视图/组件模板禁止裸写中文文案（应统一走 t('namespace.key')）
 */

function stripHtmlCommentsPreserveLines(html) {
  return html.replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, ' '))
}

function lineNumberAt(text, index, baseLine = 1) {
  return baseLine + text.slice(0, index).split('\n').length - 1
}

function isLineInRanges(line, ranges) {
  if (!ranges || ranges.length === 0) return false
  return ranges.some(([start, end]) => line >= start && line <= end)
}

function hasExemptionComment(lines, lineIndex, tag) {
  const current = lines[lineIndex] ?? ''
  const previous = lineIndex > 0 ? (lines[lineIndex - 1] ?? '') : ''
  return current.includes(tag) || previous.includes(tag)
}

function extractTagBlock(source, tagName) {
  const openPattern = new RegExp(`<${tagName}\\b([^>]*)>`, 'g')
  const closeToken = `</${tagName}>`
  const openToken = `<${tagName}`
  const results = []

  for (const match of source.matchAll(openPattern)) {
    const attrs = match[1] ?? ''
    const openEnd = match.index + match[0].length
    // 跳过自闭合标签，避免跨标签误匹配到下一个同类标签
    if (/\/\s*$/.test(attrs)) continue

    // 简单深度计数定位配对闭合标签
    let depth = 1
    let cursor = openEnd
    while (depth > 0 && cursor < source.length) {
      const nextOpen = source.indexOf(openToken, cursor)
      const nextClose = source.indexOf(closeToken, cursor)
      if (nextClose === -1) break
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const gt = source.indexOf('>', nextOpen)
        if (gt === -1) break
        const isSelfClosing = source[gt - 1] === '/'
        if (!isSelfClosing) depth += 1
        cursor = gt + 1
      } else {
        depth -= 1
        if (depth === 0) {
          results.push({
            attrs,
            body: source.slice(openEnd, nextClose),
            startIndex: match.index,
            bodyStartIndex: openEnd,
          })
          break
        }
        cursor = nextClose + closeToken.length
      }
    }
  }
  return results
}

function extractSfcSection(text, tag) {
  const blocks = extractTagBlock(text, tag)
  if (blocks.length === 0) return null
  const first = blocks[0]
  const startLine = text.slice(0, first.bodyStartIndex).split('\n').length
  return { content: first.body, startLine }
}

/**
 * 检查单个 .vue 文件的 UI 与可访问性反模式。
 */
export function inspectUiAntipatternsInFile({ file, text, changedLineRanges = null }) {
  const findings = []
  const allLines = text.split('\n')
  const templateSection = extractSfcSection(text, 'template')
  const scriptSection = extractSfcSection(text, 'script')
  const isMobileView = file.startsWith('src/views-mobile/') || file.startsWith('src/layout-mobile/')
  const isDesktopView = file.startsWith('src/views/')

  if (templateSection) {
    const tpl = stripHtmlCommentsPreserveLines(templateSection.content)

    // 1. 全量：禁止静态 show-overflow-tooltip 表格列内嵌 <CopyableText>
    for (const col of extractTagBlock(tpl, 'el-table-column')) {
      // 动态 :show-overflow-tooltip="..."（如与 v-if 互斥）不误拦；静态属性或 :show-overflow-tooltip="true" 必拦
      const hasStaticOverflowTooltip =
        /(?:^|\s)show-overflow-tooltip(?:\s|$|=true|="true")/.test(col.attrs) ||
        /:show-overflow-tooltip="true"/.test(col.attrs)
      if (hasStaticOverflowTooltip && /<CopyableText\b/.test(col.body)) {
        findings.push({
          rule: 'copyable-inside-overflow-tooltip',
          file,
          line: lineNumberAt(tpl, col.startIndex, templateSection.startLine),
          detail:
            '<el-table-column show-overflow-tooltip> 不得与 <CopyableText> 叠用，会导致双重省略号并裁切查看/复制图标',
        })
      }
    }

    // 8. 全量：固定性质表格列（DatetimeColumn / align="right" 数值列）禁止使用 min-width
    if (!isMobileView) {
      for (const match of tpl.matchAll(/<DatetimeColumn\b([^>]*?)\/?>/g)) {
        const attrs = match[1] ?? ''
        const hasMinWidth = /(?<![-\w]):?min-width=/.test(attrs)
        const hasWidth = /(?<![-\w]):?width=/.test(attrs)
        if (hasMinWidth && !hasWidth) {
          const line = lineNumberAt(tpl, match.index, templateSection.startLine)
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          findings.push({
            rule: 'fixed-column-misuses-min-width',
            file,
            line,
            detail:
              '<DatetimeColumn> 属于固定宽度时间列，禁止传 min-width（请使用 width 或省略以复用默认固定列宽）',
          })
        }
      }
      for (const match of tpl.matchAll(/<el-table-column\b([^>]*?)\/?>/g)) {
        const attrs = match[1] ?? ''
        const isRight = /\balign="right"/.test(attrs)
        const hasMinWidth = /(?<![-\w]):?min-width=/.test(attrs)
        const hasWidth = /(?<![-\w]):?width=/.test(attrs)
        if (isRight && hasMinWidth && !hasWidth) {
          const line = lineNumberAt(tpl, match.index, templateSection.startLine)
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          findings.push({
            rule: 'fixed-column-misuses-min-width',
            file,
            line,
            detail:
              '右对齐数值列属于固定宽度列，禁止使用 min-width（请改用固定 width，仅为主体文本列保留 min-width）',
          })
        }
      }
    }

    // 2. 全量：业务视图禁止使用裸 <el-pagination>
    if (isDesktopView) {
      for (const match of tpl.matchAll(/<el-pagination\b/g)) {
        findings.push({
          rule: 'bare-el-pagination',
          file,
          line: lineNumberAt(tpl, match.index, templateSection.startLine),
          detail: '业务页面禁止手写裸 <el-pagination>，请统一复用 TablePagerBar 或 ProTable 内置分页',
        })
      }
    }

    // 3. 全量：移动端禁止原生 <select>
    if (isMobileView) {
      for (const match of tpl.matchAll(/<select\b/g)) {
        findings.push({
          rule: 'mobile-native-select',
          file,
          line: lineNumberAt(tpl, match.index, templateSection.startLine),
          detail: '移动端禁止使用原生 <select>，请统一使用 MPickerSheet 底部选择器',
        })
      }

      // 4. 全量：移动端叠卡折叠体必须绑定 :inert 与 :aria-hidden（排除 -inner / --open 子类）
      for (const match of tpl.matchAll(/<div\b[^>]*m-wallet-card__collapse(?![\w-])[^>]*>/g)) {
        const tagText = match[0]
        if (!/:inert=/.test(tagText) || !/:aria-hidden=/.test(tagText)) {
          findings.push({
            rule: 'mobile-wallet-missing-inert',
            file,
            line: lineNumberAt(tpl, match.index, templateSection.startLine),
            detail: '移动端 .m-wallet-card__collapse 必须同时绑定 :inert 与 :aria-hidden 防止隐藏按钮截获键盘焦点',
          })
        }
      }
    }

    // 5. 全量：<el-tooltip> 包裹按钮须声明 :trigger-keys="[]" 避免劫持 Enter/Space
    for (const tip of extractTagBlock(tpl, 'el-tooltip')) {
      const line = lineNumberAt(tpl, tip.startIndex, templateSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (/<(?:el-button|button)\b/.test(tip.body) && !/trigger-keys/.test(tip.attrs)) {
        findings.push({
          rule: 'tooltip-button-missing-trigger-keys',
          file,
          line,
          detail:
            '<el-tooltip> 包裹按钮时须传 :trigger-keys="[]" 防止拦截按钮原生 Enter/Space 键盘激活',
        })
      }
    }

    // 9. 全量：业务页面/组件模板禁止直接裸写中文文本节点（展示样例 Showcase 与语言切换单字「中」除外）
    if (!file.startsWith('src/showcase/') && !file.includes('ComponentShowcase')) {
      const textOnly = tpl
        .replace(/\{\{[\s\S]*?\}\}/g, (m) => m.replace(/[^\n]/g, ' '))
        .replace(/<[^>]+>/g, (m) => m.replace(/[^\n]/g, ' '))
      const tplLines = textOnly.split('\n')
      for (let i = 0; i < tplLines.length; i++) {
        const trimmed = tplLines[i].trim()
        if (!trimmed || trimmed === '中') continue
        if (!/[\u4e00-\u9fff]/.test(trimmed)) continue
        const line = templateSection.startLine + i
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'i18n-raw-ok:')) continue
        findings.push({
          rule: 'raw-chinese-in-template',
          file,
          line,
          detail: `模板中禁止裸写中文文本「${trimmed.slice(0, 24)}」，请统一使用 t('namespace.key')`,
        })
      }
    }
  }

  // 6. 全量：移动端禁止直接嵌入桌面重型 DAG 画布
  if (file.startsWith('src/views-mobile/')) {
    for (const match of text.matchAll(/(?:@vue-flow\/|DagCanvas|WorkflowDesigner)/g)) {
      findings.push({
        rule: 'mobile-desktop-dag-embed',
        file,
        line: lineNumberAt(text, match.index, 1),
        detail: '移动端 /m/* 页面禁止直接嵌入桌面重型 DAG 画布，应使用原生移动时间线与节点弹层',
      })
    }
  }

  // 7. 全量：业务视图禁止直接使用原生 JSON.parse，须改用 safeParseJson / parseJsonSafe 保留 >2^53 大整数精度
  if ((isDesktopView || isMobileView) && scriptSection) {
    for (const match of scriptSection.content.matchAll(/\bJSON\.parse\s*\(/g)) {
      const line = lineNumberAt(scriptSection.content, match.index, scriptSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'json-parse-safe:')) continue
      findings.push({
        rule: 'raw-json-parse-in-view',
        file,
        line,
        detail:
          '业务视图禁止使用原生 JSON.parse（可能静默截断 >2^53 雪花 ID）；请改用 safeParseJson / parseJsonSafe（确认无大整数请加 /* json-parse-safe: 原因 */）',
      })
    }
  }

  return findings
}
