import type { AiChatMessage } from '@/composables/useAiChatSession'

const FLOWCHART_DIR_RE = /^(\s*(?:flowchart|graph)\s+)(TD|TB|LR|RL)(\b)/im

export type MermaidDirection = 'LR' | 'TD'

/** 检测 Mermaid 流程图当前方向；非 flowchart/graph 返回 null。 */
export function detectMermaidDirection(source: string): MermaidDirection | null {
  const match = source.match(FLOWCHART_DIR_RE)
  if (!match) return null
  const dir = match[2].toUpperCase()
  return dir === 'LR' || dir === 'RL' ? 'LR' : 'TD'
}

/** 切换 Mermaid 流程图方向（TD/TB ↔ LR/RL），保留其余内容不变。 */
export function setMermaidDirection(source: string, target: MermaidDirection): string {
  if (!FLOWCHART_DIR_RE.test(source)) return source
  return source.replace(FLOWCHART_DIR_RE, `$1${target}$3`)
}

/** 构造单条 AI 回答的 Markdown 导出正文。 */
export function buildAnswerMarkdown(options: {
  question?: string
  answer: string
  modelName?: string
  sources?: Array<{ title?: string; source?: string }>
}): string {
  const sections: string[] = []
  const question = options.question?.trim()
  if (question) {
    sections.push(`# ${question.replace(/\s+/g, ' ').slice(0, 80)}`)
  } else {
    sections.push('# AI 助手排障记录')
  }
  const meta: string[] = []
  meta.push(`导出时间：${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`)
  if (options.modelName) meta.push(`模型：${options.modelName}`)
  sections.push(`> ${meta.join(' · ')}`)
  sections.push(options.answer.trim())
  const sourceList = (options.sources ?? [])
    .map((item) => item.title || item.source || '')
    .filter(Boolean)
  if (sourceList.length) {
    sections.push(`## 参考来源\n\n${sourceList.map((s) => `- ${s}`).join('\n')}`)
  }
  return `${sections.join('\n\n')}\n`
}

/** 构造整段对话的 Markdown 导出正文。 */
export function buildConversationMarkdown(options: {
  title: string
  messages: readonly AiChatMessage[]
}): string {
  const title = options.title.trim() || 'AI 会话记录'
  const lines: string[] = [
    `# ${title}`,
    `> 导出时间：${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`,
  ]
  for (const msg of options.messages) {
    const body = msg.content.trim()
    if (!body) continue
    lines.push(msg.role === 'user' ? `## 提问\n\n${body}` : `## 回答\n\n${body}`)
  }
  return `${lines.join('\n\n')}\n`
}

/** 生成安全文件名并触发浏览器本地下载。 */
export function downloadTextFile(filename: string, content: string, mimeType: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  const safeName = filename.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 96) || 'export.txt'
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
