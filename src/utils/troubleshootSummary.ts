/**
 * 运维排障摘要格式化（纯函数，无副作用）。
 * 用于工作流运行详情 / 作业实例详情顶栏「复制排障摘要」，方便值班拉群或提工单时一次带齐关键上下文。
 * 仅输出运维定位所需的非敏感标识字段，绝不拼入业务载荷、凭据或原始参数正文。
 */
export interface WorkflowRunSummaryInput {
  tenantId?: string | null
  runId?: number | string | null
  runNo?: string | null
  workflowCode?: string | null
  status?: string | null
  bizDate?: string | null
  traceId?: string | null
  failedNodes?: ReadonlyArray<{
    nodeCode: string
    status?: string | null
    errorCode?: string | null
  }>
  url?: string | null
}

export interface JobInstanceSummaryInput {
  tenantId?: string | null
  instanceId?: number | string | null
  instanceNo?: string | null
  jobCode?: string | null
  status?: string | null
  bizDate?: string | null
  traceId?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  url?: string | null
}

function pushIfPresent(lines: string[], label: string, value?: string | number | null): void {
  if (value == null) return
  const text = String(value).trim()
  if (!text) return
  lines.push(`- ${label}: ${text}`)
}

export function formatWorkflowRunTroubleshootSummary(input: WorkflowRunSummaryInput): string {
  const lines: string[] = ['[Workflow Run Troubleshoot Summary]']
  pushIfPresent(lines, 'Tenant', input.tenantId)
  pushIfPresent(lines, 'Run ID', input.runId)
  pushIfPresent(lines, 'Run No', input.runNo)
  pushIfPresent(lines, 'Workflow', input.workflowCode)
  pushIfPresent(lines, 'Status', input.status)
  pushIfPresent(lines, 'Biz Date', input.bizDate)
  pushIfPresent(lines, 'Trace ID', input.traceId)
  if (input.failedNodes && input.failedNodes.length > 0) {
    const failedText = input.failedNodes
      .slice(0, 6)
      .map((node) => {
        const parts = [node.nodeCode]
        if (node.status) parts.push(node.status)
        if (node.errorCode) parts.push(node.errorCode)
        return parts.join(' / ')
      })
      .join('; ')
    pushIfPresent(lines, 'Failed Nodes', failedText)
  }
  pushIfPresent(lines, 'Link', input.url)
  return lines.join('\n')
}

export function formatJobInstanceTroubleshootSummary(input: JobInstanceSummaryInput): string {
  const lines: string[] = ['[Job Instance Troubleshoot Summary]']
  pushIfPresent(lines, 'Tenant', input.tenantId)
  pushIfPresent(lines, 'Instance ID', input.instanceId)
  pushIfPresent(lines, 'Instance No', input.instanceNo)
  pushIfPresent(lines, 'Job Code', input.jobCode)
  pushIfPresent(lines, 'Status', input.status)
  pushIfPresent(lines, 'Biz Date', input.bizDate)
  pushIfPresent(lines, 'Trace ID', input.traceId)
  pushIfPresent(lines, 'Error Code', input.errorCode)
  if (input.errorMessage?.trim()) {
    const brief = input.errorMessage.trim().replace(/\s+/g, ' ').slice(0, 160)
    pushIfPresent(lines, 'Error', brief)
  }
  pushIfPresent(lines, 'Link', input.url)
  return lines.join('\n')
}
