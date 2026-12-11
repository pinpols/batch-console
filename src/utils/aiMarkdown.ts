import MarkdownIt from 'markdown-it'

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
  '/approvals/',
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
  if (href.startsWith('/monitor/job-instances')) return '/m/jobs'
  const traceMatch = /^\/observability\/trace\?(.+)$/.exec(href)
  if (traceMatch) return `/m/logs?${traceMatch[1]}`
  if (href.startsWith('/observability/queries') && href.includes('deadLetters')) return '/m/outbox'
  if (href.startsWith('/observability/queries')) return '/m/logs'
  if (href.startsWith('/observability/alerts')) return '/m/alerts'
  if (href.startsWith('/observability/outbox')) return '/m/outbox'
  if (href.startsWith('/ops/summary')) return '/m/ops/summary'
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

function codeBlock(code: string, language: string, copyLabel: string): string {
  const escapedCode = markdown.utils.escapeHtml(code)
  const escapedLanguage = markdown.utils.escapeHtml(language)
  const escapedLabel = markdown.utils.escapeHtml(copyLabel)
  return `<div class="ai-markdown__code"><div class="ai-markdown__code-head"><span>${escapedLanguage}</span><button type="button" data-ai-copy-code aria-label="${escapedLabel}" title="${escapedLabel}">${escapedLabel}</button></div><pre><code>${escapedCode}</code></pre></div>`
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

export type AiMarkdownSegment =
  | { type: 'markdown'; content: string }
  | { type: 'mermaid'; code: string }
  | { type: 'diff'; code: string }

const SPECIAL_FENCE_RE = /^```(mermaid|diff)[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gim

/**
 * 将回复内容拆分为普通 Markdown 段、Mermaid 流程图段与 Diff 变更差异段：
 * - mermaid 走既有 `loadMermaid + DOMPurify` 安全矢量渲染链路；
 * - diff 走结构化增删差异视图，适配配置变更前后对比与参数差异解读。
 */
export function splitAiMarkdownSegments(content: string): AiMarkdownSegment[] {
  if (!content.includes('```mermaid') && !content.includes('```diff')) {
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
    const code = match[2].trimEnd()
    if (code.trim()) {
      segments.push({ type: kind, code })
    }
    lastIndex = match.index + match[0].length
  }
  const rest = content.slice(lastIndex)
  if (rest.trim() || segments.length === 0) {
    segments.push({ type: 'markdown', content: rest })
  }
  return segments
}

export function renderAiMarkdown(
  content: string,
  copyLabel: string,
  options: { mobile?: boolean } = {},
): string {
  return markdown.render(content, { copyLabel, mobile: Boolean(options.mobile) })
}
