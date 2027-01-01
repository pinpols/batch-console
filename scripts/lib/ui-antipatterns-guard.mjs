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
 *  10. form-control-fixed-width-in-vertical-form：非行内表单控件禁止使用固定宽度类（query-w-120..360）或内联固定 width
 *  11. input-number-missing-controls-right：桌面端 <el-input-number> 必须声明 controls-position="right" 保持左对齐统一
 *  12. descriptions-label-width-override：<el-descriptions> 禁止私自覆写 label-width（统一走全局 120px + table-layout: fixed）
 *  13. mobile-desktop-view-vue-import：移动端禁止直接导入桌面端 @/views/**\/*.vue 组件（确需跨端共用须注明 mobile-desktop-view-ok）
 *  14. mobile-desktop-heavy-widget：移动端模板禁止嵌入桌面重型容器（el-table / el-descriptions / el-pagination / el-tabs / el-form / SectionCard / ListPageQueryBar / PageHeader / ProTable / TablePagerBar / EChart）
 *  15. mobile-view-single-root：移动端路由页（src/views-mobile/M*.vue）模板顶层必须为单一稳定根节点（禁止顶层多节点或 v-if/v-else 切换双根节点，避免 <Transition>+<KeepAlive> 切页叠影）
 *  16. mobile-teleport-to-body：移动端页面模板禁止直接 <Teleport to="body"> 脱离 .mobile-layout 样式作用域（确需自包含独立样式弹层须注明 mobile-teleport-ok）
 *  17. mobile-tabs-position-override：移动端页面禁止覆盖 .m-tabs 的 position: static/relative 破坏全站液态玻璃 Tab 吸顶悬浮
 *  20. deep-card-body-padding-descendant：禁止无直接子代限定符的后代 :deep(.el-card__body) 清零内边距或覆写共享卡片基元（须改用 :deep(> .el-card__body) 防止击穿嵌套 MetricCard/el-card）
 *  21. hardcoded-viewport-height-calc：桌面页面/组件样式禁止使用硬编码 height: ...calc(100vh|100dvh - ...)（忽略顶部动态横幅如 NoTenantBanner，应走 flex 链或声明 viewport-calc-ok）
 *  22. vue-query-raw-is-pending：视图层禁止直接将 TanStack Query 的 isPending 绑定为加载/禁用态而不叠加租户/enabled 守卫（enabled=false 时 v5 isPending 恒为 true，会锁死无限骨架屏）
 *  23. tabs-content-extra-chrome：桌面业务视图/组件禁止给 .el-tabs__content 额外施加非零 border 或 padding（会形成三层套框并破坏页签/筛选条/表格三边齐平）
 *  24. workspace-card-auto-height-shrink：桌面业务视图/组件禁止将 .workspace-card 覆写为 flex: 0 ... 收缩高度（会导致切页/切 Tab 外卡忽高忽低视觉割裂）
 *  25. raw-datetime-in-template：业务视图/组件模板禁止直接裸渲染原始后端时间戳字段（{{ row.createdAt }}、:title="String(row.heartbeatAt)" 或无 formatter/slot 的 <el-table-column prop="updatedAt" />），统一使用 <DatetimeText> / <DatetimeColumn> / fmtDatetime
 *  26. custom-query-bar-margin-bottom：桌面业务视图/组件禁止对查询栏（.query-form / .ops-filter-toolbar / .*-query）覆盖非零且非 var(--page-block-gap) 的下边距，保持三层分组纵向间距统一（确需例外须注明 query-gap-ok:）
 *  27. mobile-card-inline-ai-btn：移动端页面（src/views-mobile/**\/*.vue）禁止放置非 mobile-pill 形态的 <AiTroubleshootButton>（列表卡片一律收入 ActionSheet，仅异常详情页头使用 variant="mobile-pill"；确需例外须注明 mobile-ai-btn-ok:）
 */

const RAW_DATETIME_FIELD_NAMES =
  'createdAt|updatedAt|startedAt|endedAt|finishedAt|completedAt|expiresAt|expiredAt|occurredAt|submittedAt|triggeredAt|scheduledAt|executedAt|checkedAt|collectedAt|observedAt|validUntil|etaAt|decidedAt|approvedAt|reviewedAt|deletedAt|revokedAt|arrivedAt|firedAt|heartbeatAt|publishedAt|sentAt|lastRunAt|nextRunAt|lastLoginAt|lastSeenAt|lastHeartbeatAt|modifiedAt|pausedAt|resumedAt|cancelledAt|failedAt|retriedAt|effectiveFromAt|effectiveToAt'

const RAW_DATETIME_ACCESS_RE = new RegExp(
  `\\b[A-Za-z_$][\\w$?.]*\\.(${RAW_DATETIME_FIELD_NAMES})\\b`,
)
const RAW_DATETIME_PROP_RE = new RegExp(`^(?:${RAW_DATETIME_FIELD_NAMES})$`)

function findRawDatetimeField(expr) {
  // 去掉单/双引号字符串字面量，避免 t('foo.createdAt') 误判
  let cleaned = expr.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""')
  // 反复剥离已知时间格式化函数调用（支持单层嵌套括号）
  const formatterCallRe =
    /\b(?:fmt[A-Za-z0-9_]*|format[A-Za-z0-9_]*|relativeDayTime|relTime|dayjs)\s*\([^()]*\)/g
  let prev
  do {
    prev = cleaned
    cleaned = cleaned.replace(formatterCallRe, '__FMT__')
  } while (cleaned !== prev)
  // 去掉三元表达式 `?` 之前的纯判空条件（如 `row.finishedAt ? fmtDatetime(row.finishedAt) : '—'`）
  const qIdx = cleaned.indexOf('?')
  if (qIdx !== -1 && cleaned[qIdx + 1] !== '.' && cleaned[qIdx + 1] !== '?') {
    cleaned = cleaned.slice(qIdx + 1)
  }
  const hit = RAW_DATETIME_ACCESS_RE.exec(cleaned)
  return hit ? hit[0] : null
}

function stripHtmlCommentsPreserveLines(html) {
  return html.replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, ' '))
}

function stripCssCommentsPreserveLines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
}

function stripJsCommentsPreserveLines(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(
      /(^|[^:\\])\/\/[^\n]*/g,
      (match, prefix) => `${prefix}${' '.repeat(match.length - prefix.length)}`,
    )
}

function extractStyleBlocks(file, text) {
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

function extractQueryPendingBindings(scriptText) {
  const stripped = stripJsCommentsPreserveLines(scriptText)
  const bindings = new Set()
  const destructureRe = /\b(?:const|let|var)\s*\{([\s\S]*?)\}\s*=\s*use[A-Za-z0-9_]+\s*\(/g
  for (const match of stripped.matchAll(destructureRe)) {
    const body = match[1] ?? ''
    for (const part of body.split(',')) {
      const cleaned = part.trim()
      if (!cleaned) continue
      const aliasMatch = /^isPending\s*:\s*([A-Za-z_$][A-Za-z0-9_$]*)(?:\s*=.*)?$/.exec(cleaned)
      if (aliasMatch) {
        bindings.add(aliasMatch[1])
        continue
      }
      if (/^isPending(?:\s*=.*)?$/.test(cleaned)) {
        bindings.add('isPending')
      }
    }
  }
  return [...bindings]
}

function extractEnclosingExpression(code, index) {
  // 向上回溯至当前语句边界（分号或未闭合语句起点），向下扫描至分号或闭合括号终点，以覆盖多行 computed(...)
  let start = index
  let parenDepth = 0
  while (start > 0) {
    const ch = code[start - 1]
    if (ch === ')') {
      parenDepth += 1
    } else if (ch === '(') {
      if (parenDepth === 0) break
      parenDepth -= 1
    } else if (parenDepth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
      break
    }
    start -= 1
  }
  let end = index
  parenDepth = 0
  while (end < code.length) {
    const ch = code[end]
    if (ch === '(') {
      parenDepth += 1
    } else if (ch === ')') {
      if (parenDepth === 0) break
      parenDepth -= 1
    } else if (parenDepth === 0 && (ch === ';' || ch === '}' || ch === ',')) {
      break
    }
    end += 1
  }
  return code.slice(start, end)
}

function hasPendingActivationGuard(expr, id, { allowNegatedOr = false } = {}) {
  // 必须通过 && 或条件三元将 isPending 与租户/启用态守卫结合，仅写 isPending || isFetching 不算受控；
  // 模板 :disabled 允许 `!tenant.tenantId || isPending` 这类显式无租户禁用写法。
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const withoutSelf = expr.replace(new RegExp(`\\b${escaped}(?:\\.value)?\\b`, 'g'), '')
  const guardKeywordRe =
    /\b(?:enabled|serverEnabled|queryEnabled|hasTenant|tenantId|tenant|active|ready|canRead|canAccess|loaded|loggedIn|authenticated|selected|scope|open|visible)\b/i
  if (expr.includes('&&') && guardKeywordRe.test(withoutSelf)) return true
  if (expr.includes('?') && expr.includes(':') && guardKeywordRe.test(withoutSelf)) return true
  if (
    allowNegatedOr &&
    expr.includes('||') &&
    /!\s*[\w.]+/.test(withoutSelf) &&
    guardKeywordRe.test(withoutSelf)
  ) {
    return true
  }
  return false
}

function lineNumberAt(text, index, baseLine = 1) {
  return baseLine + text.slice(0, index).split('\n').length - 1
}

function isLineInRanges(line, ranges) {
  if (!ranges || ranges.length === 0) return false
  return ranges.some(([start, end]) => line >= start && line <= end)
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

function extractTagBlock(source, tagName) {
  const openPattern = new RegExp(`<${tagName}(?=[\\s/>])([^>]*)>`, 'g')
  const closeToken = `</${tagName}>`
  const nextOpenRe = new RegExp(`<${tagName}(?=[\\s/>])`, 'g')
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
      nextOpenRe.lastIndex = cursor
      const nextOpenMatch = nextOpenRe.exec(source)
      const nextOpen = nextOpenMatch ? nextOpenMatch.index : -1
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

function countTopLevelElements(tpl) {
  let depth = 0
  let count = 0
  let secondIndex = -1
  const tagRe = /<\/?([A-Za-z][A-Za-z0-9-]*)(?=[\s/>])[^>]*>/g
  for (const match of tpl.matchAll(tagRe)) {
    const raw = match[0]
    const isClose = raw.startsWith('</')
    const isSelfClosing =
      raw.endsWith('/>') ||
      /^<(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b/i.test(raw)
    if (isClose) {
      depth = Math.max(0, depth - 1)
      continue
    }
    if (depth === 0) {
      count += 1
      if (count === 2) secondIndex = match.index
    }
    if (!isSelfClosing) {
      depth += 1
    }
  }
  return { count, secondIndex }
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
          detail:
            '业务页面禁止手写裸 <el-pagination>，请统一复用 TablePagerBar 或 ProTable 内置分页',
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
            detail:
              '移动端 .m-wallet-card__collapse 必须同时绑定 :inert 与 :aria-hidden 防止隐藏按钮截获键盘焦点',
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

    // 9. 全量：业务页面/组件模板禁止直接裸写中文文本节点与用户可见属性（展示样例 Showcase 与语言切换单字「中」除外）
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

      // 9b. 同步拦截 label/placeholder/title/content/aria-label/empty-text/description 等静态属性中的裸中文
      const attrChineseRe =
        /(?<![:\w-])(?:label|placeholder|title|content|aria-label|empty-text|description)="([^"]*[\u4e00-\u9fff][^"]*)"/g
      for (const match of tpl.matchAll(attrChineseRe)) {
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'i18n-raw-ok:')) continue
        findings.push({
          rule: 'raw-chinese-in-template',
          file,
          line,
          detail: `模板属性禁止裸写中文「${match[1].slice(0, 24)}」，请改用 :attr="t('namespace.key')"`,
        })
      }
    }

    // 18. 全量：模板内联 style="..." 禁止硬写 #hex 颜色（绕过 css-tokens 守卫）
    for (const match of tpl.matchAll(
      /\bstyle="[^"]*(?<![a-zA-Z0-9_-])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b[^"]*"/g,
    )) {
      const line = lineNumberAt(tpl, match.index, templateSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'hex-exempt:')) continue
      findings.push({
        rule: 'inline-style-hardcoded-color',
        file,
        line,
        detail:
          '模板内联 style 禁止硬编码 #hex 颜色，请改用 CSS Token 变量或语义类（确需例外请加 <!-- hex-exempt: 原因 -->）',
      })
    }

    // 10. 全量：非行内 <el-form> 内表单控件禁止使用固定像素宽度类（query-w-120..360）或内联固定 width（避免与同列控件不齐）
    if (!isMobileView) {
      for (const formBlock of extractTagBlock(tpl, 'el-form')) {
        const isInlineForm =
          /(?:^|\s)inline(?:\s|$|=true|="true")/.test(formBlock.attrs) ||
          /\bquery-form\b/.test(formBlock.attrs)
        if (isInlineForm) continue
        const ctrlRe =
          /<(?:el-input|el-select|MetaSelect|el-date-picker|InstantPicker|DateRangePicker|el-time-picker|el-time-select|el-input-number|el-cascader|el-autocomplete|el-tree-select)\b([^>]*?)\/?>/g
        for (const match of formBlock.body.matchAll(ctrlRe)) {
          const attrs = match[1] ?? ''
          const fixedQw = attrs.match(/\bquery-w-\d+\b/)
          const fixedInlineW = attrs.match(/style="[^"]*\bwidth\s*:\s*(?!100%)(?!auto)[^";]+/i)
          if (!fixedQw && !fixedInlineW) continue
          const line = lineNumberAt(
            tpl,
            formBlock.bodyStartIndex + match.index,
            templateSection.startLine,
          )
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          if (hasExemptionComment(allLines, line - 1, 'form-width-ok:')) continue
          findings.push({
            rule: 'form-control-fixed-width-in-vertical-form',
            file,
            line,
            detail: `非行内表单控件禁止写死固定宽度（${fixedQw?.[0] ?? fixedInlineW?.[0]}），请保持 100% 列宽对齐（确需例外请加 <!-- form-width-ok: 原因 -->）`,
          })
        }
      }

      // 11. 全量：桌面端 <el-input-number> 统一声明 controls-position="right"，保持数值左对齐与右侧步进器一致
      for (const match of tpl.matchAll(/<el-input-number\b([^>]*?)\/?>/g)) {
        const attrs = match[1] ?? ''
        if (/\bcontrols-position="right"/.test(attrs)) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'input-number-controls-ok:')) continue
        findings.push({
          rule: 'input-number-missing-controls-right',
          file,
          line,
          detail:
            '<el-input-number> 必须声明 controls-position="right"，以保证数值左对齐并与全站表单输入控件风格一致',
        })
      }

      // 12. 全量：<el-descriptions> 禁止私自覆写 label-width（统一由全局 120px + table-layout: fixed 对齐）
      for (const match of tpl.matchAll(/<el-descriptions(?=\s|>)([^>]*)>/g)) {
        const attrs = match[1] ?? ''
        if (!/(?<![-\w]):?label-width=/.test(attrs)) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'descriptions-width-ok:')) continue
        findings.push({
          rule: 'descriptions-label-width-override',
          file,
          line,
          detail:
            '<el-descriptions> 禁止私自覆写 label-width，请复用全局统一样式确保全站详情展示列对齐（确需例外请加 <!-- descriptions-width-ok: 原因 -->）',
        })
      }

      // 13. 全量：桌面主操作栏 / 顶栏 / 查询条禁止混用 size="small" 按钮（统一默认 --control-height-md 与全站对齐）
      const primaryBarBlocks = []
      for (const barMatch of tpl.matchAll(
        /<(ListPageQueryBar|PageHeader)\b[^>]*>[\s\S]*?<\/\1>/g,
      )) {
        primaryBarBlocks.push({ content: barMatch[0], offset: barMatch.index })
      }
      for (const divMatch of tpl.matchAll(
        /<div\b[^>]*class="[^"]*\b(?:workspace-card__bar-right|run-topbar__actions|job-detail-topbar__actions)\b[^"]*"[^>]*>/g,
      )) {
        let depth = 0
        let endIdx = tpl.length
        const divTagRe = /<\/?div\b[^>]*>/g
        divTagRe.lastIndex = divMatch.index
        let tok
        while ((tok = divTagRe.exec(tpl))) {
          if (tok[0].endsWith('/>')) continue
          if (tok[0].startsWith('</')) depth -= 1
          else depth += 1
          if (depth === 0) {
            endIdx = tok.index + tok[0].length
            break
          }
        }
        primaryBarBlocks.push({
          content: tpl.slice(divMatch.index, endIdx),
          offset: divMatch.index,
        })
      }
      const flaggedButtonLines = new Set()
      for (const bar of primaryBarBlocks) {
        for (const btnMatch of bar.content.matchAll(
          /<(el-button|AiTroubleshootButton)\b([^>]*?)\/?>/g,
        )) {
          const tagName = btnMatch[1]
          const attrs = btnMatch[2] ?? ''
          if (!/\bsize=["']small["']/.test(attrs)) continue
          if (tagName === 'el-button' && /(?:^|\s)(?:link|text)(?=\s|$|=)/.test(attrs)) continue
          const line = lineNumberAt(tpl, bar.offset + btnMatch.index, templateSection.startLine)
          if (flaggedButtonLines.has(line)) continue
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          if (hasExemptionComment(allLines, line - 1, 'button-size-ok:')) continue
          flaggedButtonLines.add(line)
          findings.push({
            rule: 'desktop-primary-bar-small-button',
            file,
            line,
            detail:
              '桌面页顶栏 / 查询条 / 工作区主操作栏禁止使用 size="small" 按钮（会导致与同排默认按钮高度不齐）；请使用默认尺寸（确需例外请加 <!-- button-size-ok: 原因 -->）',
          })
        }
      }

      // 13b. 全量：桌面表格行操作 .table-actions 统一使用 size="small"（防止默认高度撑高表格行）
      for (const divMatch of tpl.matchAll(
        /<div\b[^>]*class="[^"]*\btable-actions\b[^"]*"[^>]*>/g,
      )) {
        let depth = 0
        let endIdx = tpl.length
        const divTagRe = /<\/?div\b[^>]*>/g
        divTagRe.lastIndex = divMatch.index
        let tok
        while ((tok = divTagRe.exec(tpl))) {
          if (tok[0].endsWith('/>')) continue
          if (tok[0].startsWith('</')) depth -= 1
          else depth += 1
          if (depth === 0) {
            endIdx = tok.index + tok[0].length
            break
          }
        }
        const blockText = tpl.slice(divMatch.index, endIdx)
        for (const btnMatch of blockText.matchAll(/<el-button\b([^>]*?)\/?>/g)) {
          const attrs = btnMatch[1] ?? ''
          if (/(?:^|\s)(?:link|text)(?=\s|$|=)/.test(attrs)) continue
          if (/\bsize=["']small["']/.test(attrs) || /:size=/.test(attrs)) continue
          const line = lineNumberAt(tpl, divMatch.index + btnMatch.index, templateSection.startLine)
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          if (hasExemptionComment(allLines, line - 1, 'button-size-ok:')) continue
          findings.push({
            rule: 'desktop-table-action-non-small-button',
            file,
            line,
            detail:
              '表格行操作 .table-actions 内的 <el-button> 必须声明 size="small"，防止默认高度撑高表格行（确需例外请加 <!-- button-size-ok: 原因 -->）',
          })
        }
      }
    }

    // 25. 全量：模板禁止直接裸渲染原始后端时间戳字段（须统一走 <DatetimeText> / <DatetimeColumn> / fmtDatetime）
    if (!file.startsWith('src/showcase/') && !file.includes('ComponentShowcase')) {
      // 25a. Mustache 插值 {{ ... }}
      for (const match of tpl.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
        const expr = (match[1] ?? '').trim()
        const rawField = findRawDatetimeField(expr)
        if (!rawField) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'raw-datetime-ok:')) continue
        findings.push({
          rule: 'raw-datetime-in-template',
          file,
          line,
          detail: `模板插值禁止直接输出原始时间戳字段「${rawField}」，请改用 <DatetimeText> 或 fmtDatetime() 统一按展示时区格式化（确需例外请加 <!-- raw-datetime-ok: 原因 -->）`,
        })
      }

      // 25b. 悬停提示 :title="..."
      for (const match of tpl.matchAll(/(?<![\w-]):title=(?:"([^"]+)"|'([^']+)')/g)) {
        const expr = (match[1] ?? match[2] ?? '').trim()
        const rawField = findRawDatetimeField(expr)
        if (!rawField) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'raw-datetime-ok:')) continue
        findings.push({
          rule: 'raw-datetime-in-template',
          file,
          line,
          detail: `模板 :title 禁止直接绑定原始时间戳字段「${rawField}」，请改用 fmtDatetime() 格式化（确需例外请加 <!-- raw-datetime-ok: 原因 -->）`,
        })
      }

      // 25c. 无 formatter 且无 slot 的裸 <el-table-column prop="...At" />
      for (const match of tpl.matchAll(
        /<el-table-column\b([^>]*?)\/>|<el-table-column\b([^>]*?)>([\s\S]*?)<\/el-table-column>/g,
      )) {
        const attrs = match[1] ?? match[2] ?? ''
        const body = match[3] ?? ''
        const propMatch = /\bprop=["']([^"']+)["']/.exec(attrs)
        if (!propMatch || !RAW_DATETIME_PROP_RE.test(propMatch[1])) continue
        if (/\b:?formatter=/.test(attrs) || body.trim().length > 0) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'raw-datetime-ok:')) continue
        findings.push({
          rule: 'raw-datetime-in-template',
          file,
          line,
          detail: `<el-table-column prop="${propMatch[1]}" /> 未格式化原始时间戳，请改用 <DatetimeColumn> 或在单元格内使用 <DatetimeText>（确需例外请加 <!-- raw-datetime-ok: 原因 -->）`,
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

  // 13. 全量：移动端禁止直接导入桌面 @/views/**/*.vue 组件（避免把桌面组件硬塞进手机页）
  if (isMobileView && scriptSection) {
    for (const match of scriptSection.content.matchAll(/from\s+['"]@\/views\/[^'"]+\.vue['"]/g)) {
      const line = lineNumberAt(scriptSection.content, match.index, scriptSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'mobile-desktop-view-ok:')) continue
      findings.push({
        rule: 'mobile-desktop-view-vue-import',
        file,
        line,
        detail:
          '移动端禁止直接导入桌面端 @/views/**/*.vue 组件；请使用原生移动端组件或抽离移动端适配实现（确需三屏共用请加 /* mobile-desktop-view-ok: 原因 */）',
      })
    }
  }

  // 14. 全量：移动端模板禁止直接嵌入桌面重型容器（表格、详情表、分页、桌面卡片、查询栏等）
  if (isMobileView && templateSection) {
    const tpl = stripHtmlCommentsPreserveLines(templateSection.content)
    const heavyWidgetRe =
      /<(el-table|el-descriptions|el-pagination|el-tabs|el-form|SectionCard|ListPageQueryBar|PageHeader|ProTable|TablePagerBar|EChart)(?=[\s/>])/g
    for (const match of tpl.matchAll(heavyWidgetRe)) {
      const line = lineNumberAt(tpl, match.index, templateSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'mobile-desktop-widget-ok:')) continue
      findings.push({
        rule: 'mobile-desktop-heavy-widget',
        file,
        line,
        detail: `移动端模板禁止直接嵌入桌面重型组件 <${match[1]}>，请使用原生移动端布局与组件（确需例外请加 <!-- mobile-desktop-widget-ok: 原因 -->）`,
      })
    }
  }

  // 15. 全量：移动端路由页顶层必须单一稳定根节点（禁止多根节点或 v-if/v-else 双组件根，防止 <Transition>+<KeepAlive> 切页叠影）
  if (/^src\/views-mobile\/M[^/]+\.vue$/.test(file) && templateSection) {
    const tpl = stripHtmlCommentsPreserveLines(templateSection.content)
    const { count, secondIndex } = countTopLevelElements(tpl)
    if (count > 1) {
      const line = lineNumberAt(tpl, secondIndex, templateSection.startLine)
      if (!changedLineRanges || isLineInRanges(line, changedLineRanges)) {
        findings.push({
          rule: 'mobile-view-single-root',
          file,
          line,
          detail:
            '移动端路由页模板顶层必须保持单一稳定根节点（请用单个 <div> 包裹条件分支），避免 <Transition>+<KeepAlive> 切页出现双页叠影',
        })
      }
    }
  }

  // 16. 全量：移动端页面禁止直接 <Teleport to="body"> 脱离 .mobile-layout 样式作用域
  if (file.startsWith('src/views-mobile/') && templateSection) {
    const tpl = stripHtmlCommentsPreserveLines(templateSection.content)
    for (const match of tpl.matchAll(/<Teleport\b[^>]*\bto=["']body["'][^>]*>/gi)) {
      const line = lineNumberAt(tpl, match.index, templateSection.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'mobile-teleport-ok:')) continue
      findings.push({
        rule: 'mobile-teleport-to-body',
        file,
        line,
        detail:
          '移动端页面禁止使用 <Teleport to="body">（会脱离 .mobile-layout 导致移动端样式与 Token 丢失）；请留在页面内用 position: fixed（确需自包含独立样式弹层请加 <!-- mobile-teleport-ok: 原因 -->）',
      })
    }
  }

  // 17. 全量：移动端页面禁止覆盖 .m-tabs 的吸顶悬浮定位
  if (file.startsWith('src/views-mobile/')) {
    const tabsOverrideRe = /\.m-tabs(?:\b|[^{]*)\{[^}]*\bposition\s*:\s*(?:static|relative)\b/gs
    for (const match of text.matchAll(tabsOverrideRe)) {
      const line = lineNumberAt(text, match.index, 1)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'mobile-tabs-position-ok:')) continue
      findings.push({
        rule: 'mobile-tabs-position-override',
        file,
        line,
        detail:
          '移动端页面禁止覆盖 .m-tabs 的 position: static/relative，全站液态玻璃 Tab 统一保持吸顶悬浮',
      })
    }

    // 27. 全量：移动端页面禁止在列表卡片直接放置独立 AI 图标按钮（须统一走三层入口：底栏 AI / 详情页 mobile-pill / 列表卡 ActionSheet）
    if (templateSection) {
      const tpl = stripHtmlCommentsPreserveLines(templateSection.content)
      for (const match of tpl.matchAll(/<AiTroubleshootButton\b([^>]*?)\/?>/g)) {
        const attrs = match[1] ?? ''
        if (/\bvariant=["']mobile-pill["']/.test(attrs)) continue
        const line = lineNumberAt(tpl, match.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'mobile-ai-btn-ok:')) continue
        findings.push({
          rule: 'mobile-card-inline-ai-btn',
          file,
          line,
          detail:
            '移动端列表卡片禁止直接平铺 <AiTroubleshootButton>（含 variant="mobile-btn"）；列表请收入「更多」ActionSheet，仅异常详情页头使用 variant="mobile-pill"（确需例外请加 <!-- mobile-ai-btn-ok: 原因 -->）',
        })
      }
    }
  }

  // 7. 全量：业务视图与 API 客户端（.vue / .ts）禁止直接使用原生 JSON.parse，须改用 safeParseJson / parseJsonSafe 保留 >2^53 大整数精度
  const isApiOrView = isDesktopView || isMobileView || file.startsWith('src/api/')
  const jsonCheckContent = file.endsWith('.vue')
    ? scriptSection
      ? { content: scriptSection.content, startLine: scriptSection.startLine }
      : null
    : { content: text, startLine: 1 }
  if (isApiOrView && jsonCheckContent) {
    for (const match of jsonCheckContent.content.matchAll(/\bJSON\.parse\s*\(/g)) {
      const line = lineNumberAt(jsonCheckContent.content, match.index, jsonCheckContent.startLine)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'json-parse-safe:')) continue
      findings.push({
        rule: 'raw-json-parse-in-view',
        file,
        line,
        detail:
          '业务视图与 API 客户端禁止使用原生 JSON.parse（可能静默截断 >2^53 雪花 ID）；请改用 safeParseJson / parseJsonSafe（确认无大整数请加 /* json-parse-safe: 原因 */）',
      })
    }
  }

  // 8. 全量：桌面业务视图禁止私自给 .el-tabs__header 加 border-bottom（避免 Tab 栏下方出现多余横线与空白带）
  if (isDesktopView) {
    const tabHeaderBorderRe = /:deep\([^)]*\.el-tabs__header[^)]*\)\s*\{[^}]*border-bottom\s*:/gs
    for (const match of text.matchAll(tabHeaderBorderRe)) {
      const line = lineNumberAt(text, match.index, 1)
      if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
      if (hasExemptionComment(allLines, line - 1, 'tab-header-border-ok:')) continue
      findings.push({
        rule: 'custom-tab-header-border',
        file,
        line,
        detail:
          '禁止在业务视图私自给 .el-tabs__header 添加 border-bottom，顶栏与内框样式由 src/styles/app.css 全局 Token 统一管控（确需例外请加 /* tab-header-border-ok: 原因 */）',
      })
    }
  }

  // 19. 全量：禁止在 .vue / .ts 源文件中遗留 emoji 字符（AGENTS.md 编码规范）
  for (let i = 0; i < allLines.length; i++) {
    if (!/[\u{1F300}-\u{1FAFF}]/u.test(allLines[i])) continue
    const line = i + 1
    if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
    if (hasExemptionComment(allLines, i, 'emoji-ok:')) continue
    findings.push({
      rule: 'emoji-in-source',
      file,
      line,
      detail: '禁止在源码中使用 emoji 字符，请改用语义图标或纯文本（确需例外请加 emoji-ok: 原因）',
    })
  }

  // 20 & 21. 桌面业务视图与组件样式守卫（覆盖 .vue <style> 与独立 .css）
  const isDesktopStyleTarget =
    (file.startsWith('src/views/') || file.startsWith('src/components/')) &&
    (file.endsWith('.vue') || file.endsWith('.css'))
  if (isDesktopStyleTarget) {
    const styleBlocks = extractStyleBlocks(file, text)
    const isSharedCardPrimitive =
      file === 'src/components/common/SectionCard.vue' ||
      file === 'src/components/common/MetricCard.vue'

    for (const block of styleBlocks) {
      const stripped = stripCssCommentsPreserveLines(block.content)

      // 20. 全量：禁止无直接子代限定符的 :deep(.el-card__body) 清零内边距或覆写共享卡片基元
      for (const ruleMatch of stripped.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
        const selector = ruleMatch[1]
        const body = ruleMatch[2]
        const deepCardBodyRe = /:deep\(\s*([^)]*\.el-card__body[^)]*)\)/g
        let hasUnscopedDescendant = false
        for (const deepMatch of selector.matchAll(deepCardBodyRe)) {
          const inner = deepMatch[1] ?? ''
          // 允许 :deep(> .el-card__body) 或 :deep(.foo > .el-card__body)
          if (
            !/(?:^|>)\s*\.el-card__body\b/.test(inner.trim()) ||
            /^\.el-card__body\b/.test(inner.trim())
          ) {
            hasUnscopedDescendant = true
            break
          }
        }
        if (!hasUnscopedDescendant) continue

        const setsZeroPadding = /(?:^|[;\s])padding\s*:\s*0(?:\s*!important)?\s*(?:;|$)/i.test(body)
        if (!setsZeroPadding && !isSharedCardPrimitive) continue

        const selStartIndex = ruleMatch.index + (selector.length - selector.trimStart().length)
        const selLine = lineNumberAt(stripped, selStartIndex, block.startLine)
        const padMatch = body.match(/(?:^|[;\s])padding\s*:\s*0(?:\s*!important)?\s*(?:;|$)/i)
        const reportLine = padMatch
          ? lineNumberAt(
              stripped,
              ruleMatch.index + selector.length + 1 + padMatch.index,
              block.startLine,
            )
          : selLine
        if (changedLineRanges && !isLineInRanges(reportLine, changedLineRanges)) continue
        if (
          hasExemptionComment(allLines, reportLine - 1, 'card-body-padding-ok:') ||
          hasExemptionComment(allLines, selLine - 1, 'card-body-padding-ok:')
        ) {
          continue
        }
        findings.push({
          rule: 'deep-card-body-padding-descendant',
          file,
          line: reportLine,
          detail:
            '禁止使用无直接子代限定符的后代 :deep(.el-card__body) 清零内边距或覆写共享卡片基元（会击穿嵌套 MetricCard/el-card）；请改用 :deep(> .el-card__body)（确需例外请加 /* card-body-padding-ok: 原因 */）',
        })
      }

      // 21. 全量：禁止桌面视图/组件硬编码固定 height: ...calc(100vh|100dvh - ...)
      for (const hMatch of stripped.matchAll(/(?<![a-z-])height\s*:([^;{}]+)/gi)) {
        const value = hMatch[1] ?? ''
        if (!/\bcalc\s*\([^;{}]*\b100d?vh\b/i.test(value)) continue
        const line = lineNumberAt(stripped, hMatch.index, block.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'viewport-calc-ok:')) continue
        findings.push({
          rule: 'hardcoded-viewport-height-calc',
          file,
          line,
          detail: `禁止硬编码固定视口高度计算（height:${value.trim()}），会忽略顶部动态横幅（如 NoTenantBanner）导致底栏裁切与双滚动条；请改用 flex 高度链（确需画布/分栏例外请加 /* viewport-calc-ok: 原因 */）`,
        })
      }

      // 23 & 24. 全量：禁止 scoped CSS 给 .el-tabs__content 额外套框/内边距，禁止收缩 .workspace-card 满屏高度
      for (const ruleMatch of stripped.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
        const selector = ruleMatch[1] ?? ''
        const body = ruleMatch[2] ?? ''
        const selStartIndex = ruleMatch.index + (selector.length - selector.trimStart().length)
        const selLine = lineNumberAt(stripped, selStartIndex, block.startLine)

        // 23. tabs-content-extra-chrome
        if (/\.el-tabs__content\b/.test(selector)) {
          let hitIndex = -1
          for (const decl of body.matchAll(
            /(?:^|;)\s*(border(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left|inline|block))?)\s*:\s*([^;{}]+)/gi,
          )) {
            const prop = (decl[1] ?? '').toLowerCase()
            const val = (decl[2] ?? '').trim().toLowerCase()
            const isCleared =
              prop.startsWith('border')
                ? val === '0' || val === '0px' || val === 'none'
                : /^(?:0(?:px|rem|em|%)?(?:\s+|$))+$/.test(val)
            if (!isCleared) {
              hitIndex = decl.index
              break
            }
          }
          if (hitIndex !== -1) {
            const reportLine = lineNumberAt(
              stripped,
              ruleMatch.index + selector.length + 1 + hitIndex,
              block.startLine,
            )
            if (!changedLineRanges || isLineInRanges(reportLine, changedLineRanges)) {
              if (
                !hasExemptionComment(allLines, reportLine - 1, 'tabs-content-chrome-ok:') &&
                !hasExemptionComment(allLines, selLine - 1, 'tabs-content-chrome-ok:')
              ) {
                findings.push({
                  rule: 'tabs-content-extra-chrome',
                  file,
                  line: reportLine,
                  detail:
                    '禁止在页面/组件样式中为 .el-tabs__content 添加 border 或非零 padding（会破坏两层边界与页签/筛选条/表格三边齐平；确需例外请加 /* tabs-content-chrome-ok: 原因 */）',
                })
              }
            }
          }
        }

        // 24. workspace-card-auto-height-shrink
        if (/\.workspace-card\b/.test(selector)) {
          const shrinkMatch = body.match(/(?:^|[;\s])flex\s*:\s*0\s+0\s+auto\b/i)
          if (shrinkMatch) {
            const reportLine = lineNumberAt(
              stripped,
              ruleMatch.index + selector.length + 1 + shrinkMatch.index,
              block.startLine,
            )
            if (!changedLineRanges || isLineInRanges(reportLine, changedLineRanges)) {
              if (
                !hasExemptionComment(allLines, reportLine - 1, 'workspace-card-height-ok:') &&
                !hasExemptionComment(allLines, selLine - 1, 'workspace-card-height-ok:')
              ) {
                findings.push({
                  rule: 'workspace-card-auto-height-shrink',
                  file,
                  line: reportLine,
                  detail:
                    '禁止将 .workspace-card 覆写为 flex: 0 0 auto 收缩高度（会导致切页/切 Tab 外卡忽高忽低视觉割裂；应保持外卡满屏高并由内部内容舞台承接高度）',
                })
              }
            }
          }
        }

        // 26. custom-query-bar-margin-bottom
        const isSharedQueryBar =
          file === 'src/components/table/ListPageQueryBar.vue' ||
          file === 'src/components/table/OpsFilterToolbar.vue'
        if (!isSharedQueryBar) {
          const selectorParts = selector.split(',').map((s) => s.trim())
          const targetsQueryBar = selectorParts.some((part) =>
            /(?:^|[\s>+~,(])\.(?:query-form|ops-filter-toolbar|[a-z0-9_-]+-query)\)?$/.test(part),
          )
          if (targetsQueryBar) {
            for (const decl of body.matchAll(/(?:^|;)\s*(margin-bottom|margin)\s*:\s*([^;{}]+)/gi)) {
              const prop = (decl[1] ?? '').toLowerCase()
              const val = (decl[2] ?? '').trim()
              let bottomToken = val
              if (prop === 'margin') {
                const tokens = val.split(/\s+/).filter(Boolean)
                if (tokens.length === 1) bottomToken = tokens[0]
                else if (tokens.length === 2) bottomToken = tokens[0]
                else if (tokens.length >= 3) bottomToken = tokens[2]
              }
              const isZero = /^0(?:px|rem|em|%)?(?:\s*!important)?$/i.test(bottomToken)
              const usesStandardGap = /var\(\s*--page-block-gap(?:\s*,|\s*\))/i.test(bottomToken)
              if (isZero || usesStandardGap) continue
              const reportLine = lineNumberAt(
                stripped,
                ruleMatch.index + selector.length + 1 + decl.index,
                block.startLine,
              )
              if (changedLineRanges && !isLineInRanges(reportLine, changedLineRanges)) continue
              if (
                hasExemptionComment(allLines, reportLine - 1, 'query-gap-ok:') ||
                hasExemptionComment(allLines, selLine - 1, 'query-gap-ok:')
              ) {
                continue
              }
              findings.push({
                rule: 'custom-query-bar-margin-bottom',
                file,
                line: reportLine,
                detail: `禁止对查询栏覆盖自定义下边距（${prop}: ${val}）；请交由共享组件默认 var(--page-block-gap) 或显式归零（确需例外请加 /* query-gap-ok: 原因 */）`,
              })
            }
          }
        }
      }
    }
  }

  // 22. 全量：视图/组件禁止直接将 TanStack Query 的 isPending 绑定为加载/禁用态而不叠加租户或 enabled 守卫
  const isQueryViewTarget =
    (file.startsWith('src/views/') ||
      file.startsWith('src/components/') ||
      file.startsWith('src/views-mobile/')) &&
    file.endsWith('.vue')
  if (isQueryViewTarget && scriptSection) {
    const pendingBindings = extractQueryPendingBindings(scriptSection.content)
    if (pendingBindings.length > 0) {
      const strippedScript = stripJsCommentsPreserveLines(scriptSection.content)
      for (const id of pendingBindings) {
        const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

        // 22a. 模板属性中直接绑定原始 isPending（未叠加租户/enabled 守卫）
        if (templateSection) {
          const tpl = stripHtmlCommentsPreserveLines(templateSection.content)
          const tplAttrRe = new RegExp(
            `(v-loading|:(?:loading|disabled|busy|fetching|pending))\\s*=\\s*(?:"([^"]*\\b${escaped}\\b[^"]*)"|'([^']*\\b${escaped}\\b[^']*)')`,
            'g',
          )
          for (const match of tpl.matchAll(tplAttrRe)) {
            const attrName = match[1] ?? ''
            const expr = match[2] ?? match[3] ?? ''
            if (hasPendingActivationGuard(expr, id, { allowNegatedOr: attrName === ':disabled' })) {
              continue
            }
            const line = lineNumberAt(tpl, match.index, templateSection.startLine)
            if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
            if (hasExemptionComment(allLines, line - 1, 'query-pending-ok:')) continue
            findings.push({
              rule: 'vue-query-raw-is-pending',
              file,
              line,
              detail: `模板中禁止直接绑定 TanStack Query 的 ${id}（enabled=false 时仍为 true，会导致无租户态无限骨架屏/按钮永久禁用）；请叠加租户或 enabled 守卫（确需例外请加 <!-- query-pending-ok: 原因 -->）`,
            })
          }
        }

        // 22b. 脚本中直接使用 <id>.value 而未叠加租户/enabled 守卫
        const scriptUseRe = new RegExp(`\\b${escaped}\\.value\\b`, 'g')
        for (const match of strippedScript.matchAll(scriptUseRe)) {
          const expr = extractEnclosingExpression(strippedScript, match.index)
          if (hasPendingActivationGuard(expr, id)) continue
          const line = lineNumberAt(strippedScript, match.index, scriptSection.startLine)
          if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
          if (hasExemptionComment(allLines, line - 1, 'query-pending-ok:')) continue
          findings.push({
            rule: 'vue-query-raw-is-pending',
            file,
            line,
            detail: `脚本中禁止直接使用 TanStack Query 的 ${id}.value 而不叠加租户/enabled 守卫（enabled=false 时仍为 true，会引发无租户态无限骨架屏）；请使用 hasTenant && ${id}.value 或 useConsoleQuery（确需例外请加 /* query-pending-ok: 原因 */）`,
          })
        }
      }
    }
  }

  // 28 & 29. 全量：桌面浮层（弹窗/抽屉）底栏按钮尺寸统一与禁止正文内套 .form-panel 双层卡片框
  const isDesktopOverlayFile =
    (file.startsWith('src/views/') || file.startsWith('src/components/')) &&
    !file.startsWith('src/views-mobile/') &&
    file.endsWith('.vue')
  if (isDesktopOverlayFile && templateSection) {
    const tpl = stripHtmlCommentsPreserveLines(templateSection.content)

    // 28. overlay-footer-small-button: 浮层 #footer 内禁止按钮混用 size="small"
    for (const footerMatch of tpl.matchAll(/<template\b[^>]*#footer\b[^>]*>([\s\S]*?)<\/template>/g)) {
      const footerBody = footerMatch[1] ?? ''
      const bodyOffset = footerMatch.index + footerMatch[0].indexOf(footerBody)
      for (const btnMatch of footerBody.matchAll(/<el-button\b[^>]*\bsize\s*=\s*["']small["'][^>]*>/g)) {
        const line = lineNumberAt(tpl, bodyOffset + btnMatch.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'overlay-footer-size-ok:')) continue
        findings.push({
          rule: 'overlay-footer-small-button',
          file,
          line,
          detail:
            '浮层（弹窗/抽屉）#footer 底栏按钮必须使用默认高度（--control-height-md），禁止混用 size="small"（确需例外请加 <!-- overlay-footer-size-ok: 原因 -->）',
        })
      }
    }

    // 29. overlay-body-form-panel: FormDialog / FormDrawer / DetailDrawer 正文内禁止再套 .form-panel 灰卡片框
    for (const overlayMatch of tpl.matchAll(
      /<(FormDialog|FormDrawer|DetailDrawer)\b[^>]*>([\s\S]*?)<\/\1>/g,
    )) {
      const overlayBody = overlayMatch[2] ?? ''
      const bodyOffset = overlayMatch.index + overlayMatch[0].indexOf(overlayBody)
      for (const panelMatch of overlayBody.matchAll(/\bclass\s*=\s*["'][^"']*\bform-panel\b[^"']*["']/g)) {
        const line = lineNumberAt(tpl, bodyOffset + panelMatch.index, templateSection.startLine)
        if (changedLineRanges && !isLineInRanges(line, changedLineRanges)) continue
        if (hasExemptionComment(allLines, line - 1, 'overlay-form-panel-ok:')) continue
        findings.push({
          rule: 'overlay-body-form-panel',
          file,
          line,
          detail:
            '禁止在 FormDialog / FormDrawer / DetailDrawer 正文内再套 .form-panel 卡片框（会产生双层边框与额外留白；确需例外请加 <!-- overlay-form-panel-ok: 原因 -->）',
        })
      }
    }
  }

  return findings
}
