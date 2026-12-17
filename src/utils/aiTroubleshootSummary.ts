import type { AiChatMessage } from '@/composables/useAiChatSession'
import { resolveAiDiagnosisTargetRoute } from '@/utils/aiDiagnosisRoute'
import { extractAiMessageEntityLinks } from '@/utils/aiMessageLinks'

export interface AiTroubleshootSummaryOptions {
  contextLabel?: string
  mobile?: boolean
  t: (key: string, params?: Record<string, unknown>) => string
}

/**
 * 将 AI 助手单条排障回复整理为适合直接粘贴到值班群/工单系统的精简 Markdown 排障摘要：
 * 包含关联对象、后端结构化结论/卡点、核心回答与站内直达证据路径。
 */
export function formatAiTroubleshootSummary(
  message: AiChatMessage,
  options: AiTroubleshootSummaryOptions,
): string {
  const { t, contextLabel, mobile = false } = options
  const lines: string[] = [`### ${t('aiChat.summaryHeading')}`]

  if (contextLabel?.trim()) {
    lines.push(`- **${t('aiChat.summaryContext')}**: ${contextLabel.trim()}`)
  }

  const diag = message.diagnosis
  if (diag) {
    if (diag.bizDate) {
      lines.push(`- **${t('aiDiag.bizDate')}**: ${diag.bizDate}`)
    }
    if (diag.confirmedReason) {
      lines.push(`- **${t('aiChat.summaryConclusion')}**: ${diag.confirmedReason}`)
    }
    if (diag.blockedNodes?.length) {
      lines.push(`- **${t('aiDiag.blockedNodes')}**: ${diag.blockedNodes.join(', ')}`)
    }
    if (diag.collectedAt) {
      lines.push(`- **${t('aiChat.summaryCollectedAt')}**: ${diag.collectedAt}`)
    }
  }

  const trimmedBody = message.content.trim()
  if (trimmedBody) {
    const excerpt = trimmedBody.length > 600 ? `${trimmedBody.slice(0, 600)}…` : trimmedBody
    lines.push('', excerpt)
  }

  const routes = new Set<string>()
  for (const ev of diag?.evidences ?? []) {
    const route = resolveAiDiagnosisTargetRoute(ev.kind, ev.targetId, mobile)
    if (route) routes.add(`${ev.label || ev.kind}: \`${route}\``)
  }
  for (const link of extractAiMessageEntityLinks(trimmedBody, { mobile, maxItems: 4 })) {
    routes.add(`${link.kind} #${link.id}: \`${link.to}\``)
  }
  if (routes.size > 0) {
    lines.push('', `**${t('aiChat.summaryEvidences')}**:`)
    for (const entry of routes) {
      lines.push(`- ${entry}`)
    }
  }

  return lines.join('\n')
}
