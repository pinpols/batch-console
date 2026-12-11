import { describe, expect, it } from 'vitest'
import { extractAiMessageEntityLinks } from './aiMessageLinks'

describe('extractAiMessageEntityLinks', () => {
  it('提取工作流运行、作业实例、死信与 Trace 站内直达路由并去重', () => {
    const content =
      '工作流运行 #1024 卡在节点 calc，对应作业实例 #2048 失败，死信任务 #88 记录了异常，链路 ID: trace-abc-998877；再次提到 workflowRunId=1024。'
    const desktop = extractAiMessageEntityLinks(content)
    expect(desktop.map((item) => item.to)).toEqual([
      '/monitor/workflow-runs/1024',
      '/monitor/job-instances/2048',
      '/observability/queries?tab=deadLetters&deadLetterId=88',
      '/observability/trace?traceId=trace-abc-998877',
    ])
  })

  it('移动端自动映射为 /m/* 路由并限制最多 3 个直达胶囊', () => {
    const content = '工作流运行 #1024 对应作业实例 #2048，死信 #88，traceId=trace-mobile-12345。'
    const mobile = extractAiMessageEntityLinks(content, { mobile: true })
    expect(mobile.map((item) => item.to)).toEqual([
      '/m/workflow/run/1024',
      '/m/jobs/2048',
      '/m/outbox',
    ])
  })
})
