import { describe, expect, it } from 'vitest'
import {
  aiMessageBody,
  displayAiConversationTitle,
  formatAiConversationTime,
  formatAiModelBadge,
  formatAiRelativeAge,
  inferAiConversationPageGroup,
  resolveAiLauncherHandoffReference,
} from './aiMessagePresentation'
import type { AiChatMessage } from '@/composables/useAiChatSession'

const translate = (key: string, params?: Record<string, unknown>) =>
  params ? `translated:${key}:${JSON.stringify(params)}` : `translated:${key}`
const assistant = (overrides: Partial<AiChatMessage>): AiChatMessage => ({
  id: '1',
  role: 'assistant',
  content: 'persisted answer',
  ...overrides,
})

describe('aiMessageBody', () => {
  it('keeps approved answer content', () => {
    expect(aiMessageBody(assistant({ decision: 'APPROVED' }), translate)).toBe('persisted answer')
  })

  it('localizes persisted rejections without exposing their stored answer', () => {
    expect(aiMessageBody(assistant({ decision: 'REJECTED_SAFETY' }), translate)).toBe(
      'translated:aiChat.rejection.safety',
    )
  })

  it('localizes failed and pending responses', () => {
    expect(aiMessageBody(assistant({ decision: 'FAILED', status: 'FAILED' }), translate)).toBe(
      'translated:aiChat.turnFailed',
    )
    expect(aiMessageBody(assistant({ content: '', status: 'IN_PROGRESS' }), translate)).toBe(
      'translated:aiChat.turnPending',
    )
  })
})

describe('aiMessagePresentation helpers', () => {
  it('formats model badge and conversation titles', () => {
    expect(formatAiModelBadge('openai:gpt-5-20261201')).toBe('gpt-5')
    expect(formatAiModelBadge('openai:gpt-5-economy')).toBe('gpt-5')
    expect(formatAiModelBadge('deepseek-chat')).toBe('deepseek-chat')
    expect(displayAiConversationTitle('  ', translate)).toBe('translated:aiChat.tabChat')
    expect(displayAiConversationTitle('AI conversation', translate)).toBe(
      'translated:aiChat.tabChat',
    )
    expect(displayAiConversationTitle('  工作流排障  ', translate)).toBe('工作流排障')
  })

  it('infers conversation page group from title keywords', () => {
    expect(inferAiConversationPageGroup('工作流卡住', translate)).toBe(
      'translated:aiChat.historyPageWorkflow',
    )
    expect(inferAiConversationPageGroup('CRITICAL alert 告警', translate)).toBe(
      'translated:aiChat.historyPageAlerts',
    )
    expect(inferAiConversationPageGroup('文件导入模板异常', translate)).toBe(
      'translated:aiChat.historyPageFiles',
    )
    expect(inferAiConversationPageGroup('作业分片队列排查', translate)).toBe(
      'translated:aiChat.historyPageJobs',
    )
    expect(inferAiConversationPageGroup('控制面板今日汇总', translate)).toBe(
      'translated:aiChat.historyPageOps',
    )
    expect(inferAiConversationPageGroup('其他咨询', translate)).toBe(
      'translated:aiChat.historyPageGeneral',
    )
  })

  it('formats relative age and conversation timestamps', () => {
    expect(formatAiRelativeAge(null, translate)).toBe('')
    expect(formatAiRelativeAge('invalid-date', translate)).toBe('')
    expect(formatAiRelativeAge(new Date(Date.now() - 10_000).toISOString(), translate)).toBe(
      'translated:aiChat.historyTimeJustNow',
    )
    expect(formatAiRelativeAge(new Date(Date.now() - 15 * 60_000).toISOString(), translate)).toBe(
      '15m',
    )
    expect(formatAiRelativeAge(new Date(Date.now() - 3 * 3600_000).toISOString(), translate)).toBe(
      '3h',
    )
    expect(formatAiRelativeAge(new Date(Date.now() - 48 * 3600_000).toISOString(), translate)).toBe(
      '2d',
    )

    expect(formatAiConversationTime(null)).toBe('')
    expect(formatAiConversationTime('invalid')).toBe('')
    expect(formatAiConversationTime(new Date().toISOString())).toMatch(/^\d{2}:\d{2}$/)
    expect(formatAiConversationTime('2025-01-05T08:09:00Z')).toMatch(/^\d{2}-\d{2}$/)
  })

  it('resolves launcher handoff reference across page modes', () => {
    const existing = { pageType: 'alerts', label: 'Alert #1' }
    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: existing,
        mode: 'page',
        capturedPageLabel: 'Ops',
        translate,
      }),
    ).toBe(existing)

    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: null,
        mode: 'system',
        effectiveRunId: 42,
        capturedPageLabel: 'Ops',
        translate,
      }),
    ).toBeNull()

    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: null,
        mode: 'page',
        effectiveRunId: 42,
        capturedPageLabel: 'Workflow',
        translate,
      }),
    ).toMatchObject({ pageType: 'workflow-run', objectType: 'WORKFLOW_RUN', objectId: '42' })

    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: null,
        mode: 'page',
        effectiveJobId: 99,
        capturedPageLabel: 'Job',
        translate,
      }),
    ).toMatchObject({ pageType: 'job-instance', objectType: 'JOB_INSTANCE', objectId: '99' })

    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: null,
        mode: 'page',
        capturedPageType: 'ops-summary',
        capturedPageLabel: 'Ops Summary',
        translate,
      }),
    ).toEqual({ pageType: 'ops-summary', label: 'Ops Summary' })

    expect(
      resolveAiLauncherHandoffReference({
        referencedObject: null,
        mode: 'page',
        capturedPageType: 'files',
        capturedPageLabel: 'Files',
        translate,
      }),
    ).toBeNull()
  })
})
