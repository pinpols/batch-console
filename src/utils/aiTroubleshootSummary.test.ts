import { describe, expect, it } from 'vitest'
import { formatAiTroubleshootSummary } from './aiTroubleshootSummary'

const t = (key: string) => key

describe('formatAiTroubleshootSummary', () => {
  it('整合关联对象、后端结构化诊断、截断正文与站内核实路径为值班摘要', () => {
    const longContent = `排查结论：工作流运行 #1024 阻塞于 node_a，涉及作业实例 #2048。${'补充说明'.repeat(200)}`
    const summary = formatAiTroubleshootSummary(
      {
        id: 'm1',
        role: 'assistant',
        content: longContent,
        diagnosis: {
          category: 'CROSS_DAY_DEPENDENCY',
          objectType: 'WORKFLOW_RUN',
          objectId: '1024',
          status: 'RUNNING',
          impactedCount: 2,
          confirmedReason: '跨日依赖未满足',
          bizDate: '2026-12-11',
          blockedNodes: ['node_a'],
          collectedAt: '2026-12-11T05:10:00Z',
          evidences: [
            {
              kind: 'WORKFLOW_RUN',
              targetId: '1024',
              label: '工作流运行 #1024',
              collectedAt: '2026-12-11T05:10:00Z',
            },
          ],
          suggestedActions: [],
        },
      },
      { contextLabel: '工作流运行 #1024', mobile: true, t },
    )

    expect(summary).toContain('### aiChat.summaryHeading')
    expect(summary).toContain('工作流运行 #1024')
    expect(summary).toContain('跨日依赖未满足')
    expect(summary).toContain('node_a')
    expect(summary).toContain('…')
    expect(summary).toContain('/m/workflow/run/1024')
    expect(summary).toContain('/m/jobs/2048')
  })
})
