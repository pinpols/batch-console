import MarkdownIt from 'markdown-it'

const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true })
markdown.disable('image')

markdown.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  const token = tokens[index]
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

function isRenderEnvWithCopyLabel(env: unknown): env is { copyLabel: string } {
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

export function renderAiMarkdown(content: string, copyLabel: string): string {
  return markdown.render(content, { copyLabel })
}
