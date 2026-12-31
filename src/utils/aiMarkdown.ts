import { ROUTE_PATHS } from '@/constants/routes'
import MarkdownIt from 'markdown-it'
import { highlightAiCode } from '@/utils/aiCodeHighlight'

const INTERNAL_ROUTE_PREFIXES = [
  '/monitor/',
  '/observability/',
  '/ops/',
  '/scheduler/',
  '/files/',
  '/jobs/',
  '/workflow/',
  '/workers/',
  '/config/',
  '/approvals',
  '/governance/',
  '/system/',
  '/m/',
] as const

const INLINE_ENTITY_RE =
  /(?:(?:workflowRunId\s*[=:]\s*|工作流运行\s*#|workflow\s+run\s*#)(\d{1,12})\b)|(?:(?:jobInstanceId\s*[=:]\s*|作业实例\s*#|job\s+instance\s*#)(\d{1,12})\b)|(?:(?:deadLetterId\s*[=:]\s*|死信(?:任务)?\s*#|dead[- ]letter\s*#)(\d{1,12})\b)|(?:(?:traceId|trace_id|链路\s*ID)\s*[=:：]\s*([A-Za-z0-9._-]{8,64})\b)/gi

/** 判断链接是否属于允许在控制台 SPA 内直接跳转的白名单站内路径。 */
export function isAllowedInternalAiRoute(href: string | null | undefined): boolean {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return false
  return INTERNAL_ROUTE_PREFIXES.some((prefix) => href.startsWith(prefix))
}

/** 在移动端视图下将桌面端工作流/作业/链路直链平滑映射为对应 `/m/*` 路由。 */
export function adaptAiInternalRouteForDevice(href: string, mobile = false): string {
  if (!mobile || href.startsWith('/m/')) return href
  const wfMatch = /^\/monitor\/workflow-runs\/(\d+)(?:\?.*)?$/.exec(href)
  if (wfMatch) return `/m/workflow/run/${wfMatch[1]}`
  if (href.startsWith('/monitor/workflow-runs')) return '/m/workflow-runs'
  const jobMatch = /^\/monitor\/job-instances\/(\d+)(?:\?.*)?$/.exec(href)
  if (jobMatch) return `/m/jobs/${jobMatch[1]}`
  if (href.startsWith(ROUTE_PATHS.jobInstances)) return '/m/jobs'
  const traceMatch = /^\/observability\/trace\?(.+)$/.exec(href)
  if (traceMatch) return `/m/logs?${traceMatch[1]}`
  if (href.startsWith('/observability/queries') && href.includes('deadLetters')) return '/m/outbox'
  if (href.startsWith('/observability/queries')) return '/m/logs'
  if (href.startsWith('/observability/alerts')) return '/m/alerts'
  if (href.startsWith('/observability/outbox')) return '/m/outbox'
  if (href.startsWith(ROUTE_PATHS.opsSummary)) return '/m/ops/summary'
  if (href.startsWith('/workers/')) return '/m/workers'
  return href
}

const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true })
markdown.disable('image')

interface RenderEnv {
  copyLabel: string
  mobile?: boolean
}

function resolveEntityRoute(match: RegExpExecArray, mobile: boolean): string | null {
  if (match[1] && Number(match[1]) > 0) {
    return mobile ? `/m/workflow/run/${match[1]}` : `/monitor/workflow-runs/${match[1]}`
  }
  if (match[2] && Number(match[2]) > 0) {
    return mobile ? `/m/jobs/${match[2]}` : `/monitor/job-instances/${match[2]}`
  }
  if (match[3] && Number(match[3]) > 0) {
    return mobile ? '/m/outbox' : `/observability/queries?tab=deadLetters&deadLetterId=${match[3]}`
  }
  if (match[4]) {
    const encoded = encodeURIComponent(match[4])
    return mobile ? `/m/logs?traceId=${encoded}` : `/observability/trace?traceId=${encoded}`
  }
  return null
}

function isMobileRenderEnv(env: unknown): boolean {
  return typeof env === 'object' && env !== null && 'mobile' in env && Boolean(env.mobile)
}

// 仅在普通文本 Token 中自动为系统白名单实体（运行实例/作业实例/死信/Trace ID）补齐站内直链，
// 绝不改写代码块、行内代码或已有 Markdown 链接。
markdown.core.ruler.after('inline', 'ai_entity_autolink', (state) => {
  const mobile = isMobileRenderEnv(state.env)
  for (const blockToken of state.tokens) {
    if (blockToken.type !== 'inline' || !blockToken.children?.length) continue
    const nextChildren = []
    let linkDepth = 0
    for (const child of blockToken.children) {
      if (child.type === 'link_open') {
        linkDepth += 1
        nextChildren.push(child)
        continue
      }
      if (child.type === 'link_close') {
        linkDepth = Math.max(0, linkDepth - 1)
        nextChildren.push(child)
        continue
      }
      if (child.type !== 'text' || linkDepth > 0 || !child.content) {
        nextChildren.push(child)
        continue
      }
      const text = child.content
      INLINE_ENTITY_RE.lastIndex = 0
      let lastIndex = 0
      let match: RegExpExecArray | null
      let matched = false
      while ((match = INLINE_ENTITY_RE.exec(text)) !== null) {
        const route = resolveEntityRoute(match, mobile)
        if (!route) continue
        matched = true
        if (match.index > lastIndex) {
          const before = new state.Token('text', '', 0)
          before.content = text.slice(lastIndex, match.index)
          nextChildren.push(before)
        }
        const open = new state.Token('link_open', 'a', 1)
        open.attrSet('href', route)
        open.attrSet('class', 'ai-inline-link ai-inline-link--entity')
        open.attrSet('data-ai-internal-link', '1')
        const label = new state.Token('text', '', 0)
        label.content = match[0]
        const close = new state.Token('link_close', 'a', -1)
        nextChildren.push(open, label, close)
        lastIndex = match.index + match[0].length
      }
      if (!matched) {
        nextChildren.push(child)
      } else if (lastIndex < text.length) {
        const after = new state.Token('text', '', 0)
        after.content = text.slice(lastIndex)
        nextChildren.push(after)
      }
    }
    blockToken.children = nextChildren
  }
})

markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const rawHref = token.attrGet('href')
  const mobile = isMobileRenderEnv(env)
  if (typeof rawHref === 'string' && isAllowedInternalAiRoute(rawHref)) {
    const adaptedHref = adaptAiInternalRouteForDevice(rawHref, mobile)
    token.attrSet('href', adaptedHref)
    token.attrSet('data-ai-internal-link', '1')
    const existingClass = token.attrGet('class')
    if (!existingClass) {
      token.attrSet('class', 'ai-inline-link')
    }
  }
  token.attrSet('target', '_blank')
  token.attrSet('rel', 'noopener noreferrer nofollow')
  return renderer.renderToken(tokens, index, options)
}

const HTML_ENTITY_MAP: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&apos;': "'",
}

/**
 * 还原服务端 `ConsoleTextSanitizer.safeDisplay` 对最终回答做的 HTML 实体转义（如 `--&gt;` -> `-->`），
 * 供代码块、行内代码、Diff 与 Mermaid 流程图在单一安全渲染边界（escapeHtml / Mermaid strict + DOMPurify）前恢复原文。
 */
export function decodeSafeDisplayEntities(raw: string): string {
  if (!raw || !raw.includes('&')) return raw
  return raw
    .replace(
      /&(?:lt|gt|quot|#39|#x27|apos);/gi,
      (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity,
    )
    .replace(/&amp;/gi, '&')
}

/** 清理 Mermaid 源码中的服务端实体转义与首尾空白。 */
export function normalizeMermaidSource(raw: string): string {
  return decodeSafeDisplayEntities(raw).trim()
}

const MERMAID_SENSITIVE_LABEL_RE = /[/:()（）?？;,，、→<>|&]/

/**
 * 仅在 Mermaid 首次解析失败时调用的容错补全：
 * 为包含 `/ : ( ) ?` 等特殊符号的未加引号矩形 `[label]` / 菱形 `{label}` 节点文案补双引号，
 * 避免模型直接输出中文标注导致语法降级为源码。
 */
function escapeMermaidLabel(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * Mermaid 默认 `{...}` 菱形按外接矩形 45° 放大，中文标签稍长就会膨胀成巨型呆板菱形；
 * 渲染前自动升级为扁平六边形 `{{...}}`（保留“条件判断”语义，尺寸紧凑且比例协调），
 * 同时跳过双引号字符串内部内容，避免篡改 `A["foo{bar}"]` 等节点文案。
 */
export function softenMermaidFlowchartDiamonds(source: string): string {
  if (!/^\s*(?:flowchart|graph)\b/i.test(source)) return source
  return source
    .split('\n')
    .map((line) => {
      if (/^\s*(?:%%|classDef\b|style\b|linkStyle\b|subgraph\b)/i.test(line)) return line
      return line.replace(
        /"(?:\\.|[^"\\])*"|(\b[A-Za-z_][\w-]*)\{(?!\{)([^{}\n]+?)\}(?!\})/g,
        (match, id: string | undefined, label: string | undefined) => {
          if (!id || label === undefined) return match
          return `${id}{{${label}}}`
        },
      )
    })
    .join('\n')
}

export function quoteMermaidNodeLabels(source: string): string {
  return source
    .replace(/(\b[A-Za-z0-9_]+)\[([^[\]\n"]+)\]/g, (full, id: string, label: string) => {
      const trimmed = label.trim()
      if (!trimmed || /^[[(\\/]/.test(trimmed) || !MERMAID_SENSITIVE_LABEL_RE.test(trimmed)) {
        return full
      }
      return `${id}["${escapeMermaidLabel(trimmed)}"]`
    })
    .replace(/(\b[A-Za-z0-9_]+)\{\{([^{}\n"]+)\}\}/g, (full, id: string, label: string) => {
      const trimmed = label.trim()
      if (!trimmed || !MERMAID_SENSITIVE_LABEL_RE.test(trimmed)) {
        return full
      }
      return `${id}{{"${escapeMermaidLabel(trimmed)}"}}`
    })
    .replace(/(\b[A-Za-z0-9_]+)\{(?!\{)([^{}\n"]+)\}(?!\})/g, (full, id: string, label: string) => {
      const trimmed = label.trim()
      if (!trimmed || !MERMAID_SENSITIVE_LABEL_RE.test(trimmed)) {
        return full
      }
      return `${id}{"${escapeMermaidLabel(trimmed)}"}`
    })
}

function codeBlock(code: string, language: string, copyLabel: string): string {
  const normalizedCode = decodeSafeDisplayEntities(code)
  const highlightedCode = highlightAiCode(normalizedCode, language)
  const escapedLanguage = markdown.utils.escapeHtml(language || 'text')
  const escapedLabel = markdown.utils.escapeHtml(copyLabel)
  return `<div class="ai-markdown__code"><div class="ai-markdown__code-head"><span class="ai-markdown__code-lang">${escapedLanguage}</span><button type="button" data-ai-copy-code aria-label="${escapedLabel}" title="${escapedLabel}">${escapedLabel}</button></div><pre><code>${highlightedCode}</code></pre></div>`
}

function isRenderEnvWithCopyLabel(env: unknown): env is RenderEnv {
  return (
    typeof env === 'object' &&
    env !== null &&
    'copyLabel' in env &&
    typeof env.copyLabel === 'string'
  )
}

function copyLabelFromRenderEnv(env: unknown): string {
  if (!isRenderEnvWithCopyLabel(env)) {
    throw new TypeError('Markdown render environment must include a string copyLabel')
  }
  return env.copyLabel
}

markdown.renderer.rules.fence = (tokens, index, _options, env) => {
  const token = tokens[index]
  const trimmedInfo = token.info.trim()
  const infoSegments = trimmedInfo.split(/\s+/, 1)
  const language = infoSegments[0] ?? ''
  const code = token.content
  const copyLabel = copyLabelFromRenderEnv(env)
  return codeBlock(code, language, copyLabel)
}

markdown.renderer.rules.code_block = (tokens, index, _options, env) => {
  const code = tokens[index].content
  const copyLabel = copyLabelFromRenderEnv(env)
  return codeBlock(code, '', copyLabel)
}

markdown.renderer.rules.code_inline = (tokens, index, _options, _env, self) => {
  const token = tokens[index]
  return `<code${self.renderAttrs(token)}>${markdown.utils.escapeHtml(decodeSafeDisplayEntities(token.content))}</code>`
}

export type AiMarkdownSegment =
  | { type: 'markdown'; content: string }
  | { type: 'mermaid'; code: string }
  | { type: 'mermaid-pending'; code: string }
  | { type: 'diff'; code: string }

const SPECIAL_FENCE_RE = /^```(mermaid|diff)[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gim
const UNCLOSED_SPECIAL_FENCE_RE = /(?:^|\r?\n)```(mermaid|diff)[ \t]*(?:\r?\n([\s\S]*))?$/i

/**
 * 将回复内容拆分为普通 Markdown 段、Mermaid 流程图段与 Diff 变更差异段：
 * - mermaid 走既有 `loadMermaid + DOMPurify` 安全矢量渲染链路；
 * - diff 走结构化增删差异视图，适配配置变更前后对比与参数差异解读；
 * - 流式输出期间若末尾存在尚未闭合的 `mermaid` 代码块，转为 `mermaid-pending` 避免语法不完整报错闪烁。
 */
/**
 * 当流式回答因 token 上限在未闭合的 ```mermaid 围栏处截断时，尝试对末尾残缺行做最小闭合修复，
 * 以便流程图仍能安全渲染为 SVG，而不是退化为原始源码块。
 */
export function repairTruncatedMermaid(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line, idx, arr) => !(idx === arr.length - 1 && !line.trim()))
  if (lines.length < 2) return raw.trim()
  const last = lines[lines.length - 1]
  // 若末尾行停在悬挂箭头或未成对连接符上，直接舍弃该残缺行保留前面完整节点
  if (/(?:--?>|==?>|-\.-?>?|--|\|\s*)$/.test(last)) {
    return lines.slice(0, -1).join('\n').trim()
  }
  let fixed = last
  const quoteCount = (fixed.match(/"/g) ?? []).length
  if (quoteCount % 2 === 1) fixed += '"'
  const openBraces = (fixed.match(/\{/g) ?? []).length - (fixed.match(/\}/g) ?? []).length
  if (openBraces > 0) fixed += '}'.repeat(openBraces)
  const openBrackets = (fixed.match(/\[/g) ?? []).length - (fixed.match(/\]/g) ?? []).length
  if (openBrackets > 0) fixed += ']'.repeat(openBrackets)
  const openParens = (fixed.match(/\(/g) ?? []).length - (fixed.match(/\)/g) ?? []).length
  if (openParens > 0) fixed += ')'.repeat(openParens)
  lines[lines.length - 1] = fixed
  return lines.join('\n').trim()
}

export function splitAiMarkdownSegments(
  content: string,
  options: { streaming?: boolean } = {},
): AiMarkdownSegment[] {
  const hasSpecialFence =
    /```(?:mermaid|diff)\b/i.test(content) ||
    Boolean(options.streaming && /```(?:mermaid|diff)[ \t]*$/i.test(content))
  if (!hasSpecialFence) {
    return [{ type: 'markdown', content }]
  }
  const segments: AiMarkdownSegment[] = []
  let lastIndex = 0
  SPECIAL_FENCE_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = SPECIAL_FENCE_RE.exec(content)) !== null) {
    const before = content.slice(lastIndex, match.index)
    if (before.trim()) {
      segments.push({ type: 'markdown', content: before })
    }
    const kind = match[1].toLowerCase() === 'diff' ? 'diff' : 'mermaid'
    const code = decodeSafeDisplayEntities(match[2].trimEnd())
    if (code.trim()) {
      segments.push({ type: kind, code })
    }
    lastIndex = match.index + match[0].length
  }
  const rest = content.slice(lastIndex)
  if (rest) {
    const pendingMatch = UNCLOSED_SPECIAL_FENCE_RE.exec(rest)
    if (pendingMatch) {
      const beforePending = rest.slice(0, pendingMatch.index)
      if (beforePending.trim()) {
        segments.push({ type: 'markdown', content: beforePending })
      }
      const pendingKind = pendingMatch[1].toLowerCase()
      const pendingCode = decodeSafeDisplayEntities((pendingMatch[2] ?? '').trimEnd())
      if (pendingKind === 'diff') {
        if (pendingCode.trim()) {
          segments.push({ type: 'diff', code: pendingCode })
        }
      } else if (options.streaming) {
        segments.push({ type: 'mermaid-pending', code: pendingCode })
      } else {
        const repaired = repairTruncatedMermaid(pendingCode)
        if (repaired) {
          segments.push({ type: 'mermaid', code: repaired })
        }
      }
      return segments.length ? segments : [{ type: 'markdown', content: '' }]
    }
  }
  if (rest.trim() || segments.length === 0) {
    segments.push({ type: 'markdown', content: rest })
  }
  return segments
}

/**
 * 将普通 Markdown 文本按顶级逻辑块（空行分隔的段落、标题、列表、表格、围栏代码块）拆分：
 * - 围栏代码块（``` / ~~~）内部的空行不会错误切分代码块；
 * - 供流式渲染对已定稿块做 `v-memo` 冻结与 HTML 缓存，避免每帧全量重建整段 DOM 引发闪烁。
 */
export function splitMarkdownBlocks(content: string): string[] {
  if (!content) return []
  const lines = content.split(/\r?\n/)
  const blocks: string[] = []
  let current: string[] = []
  let activeFence: { char: string; len: number } | null = null

  const flush = () => {
    const joined = current.join('\n')
    if (joined.trim()) {
      blocks.push(joined)
    }
    current = []
  }

  for (const line of lines) {
    const fenceMatch = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line)
    if (activeFence) {
      current.push(line)
      if (
        fenceMatch &&
        fenceMatch[1][0] === activeFence.char &&
        fenceMatch[1].length >= activeFence.len &&
        /^[ \t]*$/.test(line.slice(fenceMatch[0].length))
      ) {
        activeFence = null
      }
      continue
    }

    if (fenceMatch) {
      if (current.length) flush()
      activeFence = { char: fenceMatch[1][0], len: fenceMatch[1].length }
      current.push(line)
      continue
    }

    if (!line.trim()) {
      if (current.length) flush()
      continue
    }

    current.push(line)
  }

  if (current.length) flush()
  return blocks
}

/**
 * 仅用于流式输出末尾活跃块的无副作用语法预补全（类似 Vercel remend）：
 * 防止半截未闭合的围栏代码块、行内代码、加粗或链接先暴露原始符号再突变重排。
 */
export function healStreamingMarkdown(raw: string): string {
  if (!raw) return raw
  const lines = raw.split(/\r?\n/)
  let activeFence: { char: string; len: number } | null = null
  for (const line of lines) {
    const fenceMatch = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line)
    if (!fenceMatch) continue
    if (!activeFence) {
      activeFence = { char: fenceMatch[1][0], len: fenceMatch[1].length }
    } else if (
      fenceMatch[1][0] === activeFence.char &&
      fenceMatch[1].length >= activeFence.len &&
      /^[ \t]*$/.test(line.slice(fenceMatch[0].length))
    ) {
      activeFence = null
    }
  }
  // 1) 未闭合围栏代码块：补齐对应围栏，流式期间立即以代码块高亮呈现
  if (activeFence) {
    return `${raw}\n${activeFence.char.repeat(activeFence.len)}`
  }

  // 2) 未闭合 Markdown 表格预补全：避免先渲染成纯文本 `| a | b |` 再突变为 `<table>` 闪烁
  if (lines.length >= 2 && /^\s*\|.+\|\s*$/.test(lines[0])) {
    const headerCells = lines[0].trim().replace(/^\|/, '').replace(/\|$/, '').split('|')
    const colCount = headerCells.length
    if (colCount >= 2) {
      const sepLine = lines[1].trim()
      const isPartialSep = /^\|?[\s:|-]+$/.test(sepLine) && sepLine.includes('-')
      const isCompleteSep = /^\|(?:\s*:?-{3,}:?\s*\|)+$/.test(sepLine)
      if (lines.length === 2 && isPartialSep && !isCompleteSep) {
        lines[1] = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`
        return lines.join('\n')
      }
      if (isCompleteSep && lines.length >= 3) {
        const tailIdx = lines.length - 1
        const tailRow = lines[tailIdx].trim()
        if (tailRow.startsWith('|') && !tailRow.endsWith('|')) {
          lines[tailIdx] = `${lines[tailIdx]} |`
        }
      }
    }
  }

  // 3) 仅对最后一行补齐或隐藏未闭合的行内语法，避免原始符号（### / ** / ` / [）闪现一帧
  const lastIdx = lines.length - 1
  let lastLine = lines[lastIdx]

  // 行首孤立标题井号（如 `###` 尚未输出空格与正文）暂不暴露原始 `#`
  if (/^[ \t]{0,3}#{1,6}$/.test(lastLine)) {
    lines[lastIdx] = ''
    return lines.join('\n')
  }

  // 行尾孤立起始标记（如末尾刚吐出 `**`、`~~`、`` ` `` 或 `[`）暂缓渲染
  lastLine = lastLine.replace(/(?:^|\s)(?:\*\*|~~|`|\[)$/, (match) =>
    match.startsWith(' ') || match.startsWith('\t') ? match[0] : '',
  )

  // 未闭合 Markdown 链接 `[标签](https://...` 暂以纯文本标签显示，避免 URL 半截闪烁
  lastLine = lastLine.replace(/\[([^\]\n]+)\]\([^)\n]*$/, '$1')

  // 未闭合行内代码 `` `code ``
  const singleBackticks = lastLine.match(/(?<!`)`(?!`)/g)
  if (singleBackticks && singleBackticks.length % 2 === 1) {
    lastLine += '`'
  } else {
    // 排除行内代码后检查未闭合加粗 `**` 与删除线 `~~`
    // 若末尾已出现半个闭合符（如 `**根因*`），仅补 1 个 `*` 避免拼出 `***` 引发斜体闪烁
    const outsideCode = lastLine.replace(/`[^`]*`/g, '')
    const boldTokens = outsideCode.match(/\*\*/g)
    if (boldTokens && boldTokens.length % 2 === 1 && !/\*\*\s*$/.test(lastLine)) {
      lastLine += /[^*]\*$/.test(lastLine) ? '*' : '**'
    }
    const strikeTokens = outsideCode.match(/~~/g)
    if (strikeTokens && strikeTokens.length % 2 === 1 && !/~~\s*$/.test(lastLine)) {
      lastLine += /[^~]~$/.test(lastLine) ? '~' : '~~'
    }
  }

  lines[lastIdx] = lastLine
  return lines.join('\n')
}

export function renderAiMarkdown(
  content: string,
  copyLabel: string,
  options: { mobile?: boolean } = {},
): string {
  return markdown.render(content, { copyLabel, mobile: Boolean(options.mobile) })
}
