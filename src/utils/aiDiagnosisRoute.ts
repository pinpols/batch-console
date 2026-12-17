import { ROUTE_PATHS } from '@/constants/routes'

/** 将后端 AiDiagnosisSummaryResponse 的证据/动作目标类型解析为站内白名单路由（自动适配桌面与移动端）。 */
export function resolveAiDiagnosisTargetRoute(
  targetKind: string | null | undefined,
  targetId: string | null | undefined,
  mobile = false,
): string | undefined {
  const kind = targetKind?.trim().toUpperCase()
  const id = targetId?.trim()
  switch (kind) {
    case 'WORKFLOW_RUN':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/workflow-runs' : '/monitor/workflow-runs'
      return mobile ? `/m/workflow/run/${id}` : `/monitor/workflow-runs/${id}`
    case 'JOB_INSTANCE':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/jobs' : ROUTE_PATHS.jobInstances
      return mobile ? `/m/jobs/${id}` : `/monitor/job-instances/${id}`
    case 'DEAD_LETTER':
      if (mobile) return '/m/outbox'
      return id && /^\d+$/.test(id)
        ? `/observability/queries?tab=deadLetters&deadLetterId=${id}`
        : '/observability/queries?tab=deadLetters'
    case 'TRACE':
      if (!id) return mobile ? '/m/logs' : '/observability/trace'
      return mobile
        ? `/m/logs?traceId=${encodeURIComponent(id)}`
        : `/observability/trace?traceId=${encodeURIComponent(id)}`
    case 'WORKFLOW_DAG':
      if (!id || !/^\d+$/.test(id)) return mobile ? '/m/workflow-runs' : '/workflow/definitions'
      return mobile ? `/m/workflow/${id}` : `/workflow/viewer/${id}`
    case 'DEPENDENCY_WAIT':
      return mobile ? '/m/workflow-runs' : ROUTE_PATHS.schedulerSnapshot
    case 'OUTBOX':
      return mobile ? '/m/outbox' : '/observability/outbox'
    case 'FILES':
      return mobile ? '/m/files' : '/files/list'
    default:
      return undefined
  }
}
