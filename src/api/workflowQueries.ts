import { get } from '@/api/client'
import { fetchAllPageItems } from '@/api/adapters'
import type {
  ConsoleWorkflowDefinitionResponse,
  ConsoleWorkflowNodeRunResponse,
} from '@/types/console-api'
import type { PageResponse, PageResult } from '@/types'

/** OpenAPI data 为 PageResponse，此处聚合全量供 DAG / 筛选使用 */
export function queryWorkflowDefinitions(
  tenantId: string,
  options?: { excludeSystemShell?: boolean },
) {
  return fetchAllPageItems<ConsoleWorkflowDefinitionResponse>(
    '/api/console/queries/workflow-definitions',
    {
      tenantId,
      ...(options?.excludeSystemShell !== undefined
        ? { excludeSystemShell: options.excludeSystemShell }
        : {}),
    },
  )
}

export function queryWorkflowNodeRuns(tenantId: string, workflowRunId?: number) {
  return fetchAllPageItems<ConsoleWorkflowNodeRunResponse>(
    '/api/console/queries/workflow-node-runs',
    {
      tenantId,
      ...(workflowRunId != null ? { workflowRunId } : {}),
    },
  )
}

export async function queryWorkflowNodeRunsPaged(query: {
  tenantId: string
  page: number
  pageSize: number
  workflowRunId?: number
  nodeCode?: string
  nodeStatus?: string
}): Promise<PageResult<ConsoleWorkflowNodeRunResponse>> {
  const pr = await get<PageResponse<ConsoleWorkflowNodeRunResponse>>(
    '/api/console/queries/workflow-node-runs',
    {
      tenantId: query.tenantId,
      pageNo: query.page,
      pageSize: query.pageSize,
      ...(query.workflowRunId != null ? { workflowRunId: query.workflowRunId } : {}),
      ...(query.nodeCode?.trim() ? { nodeCode: query.nodeCode.trim() } : {}),
      ...(query.nodeStatus?.trim() ? { nodeStatus: query.nodeStatus.trim() } : {}),
    },
  )
  return {
    records: (pr.items ?? []) as ConsoleWorkflowNodeRunResponse[],
    total: pr.total ?? 0,
    page: query.page,
    pageSize: query.pageSize,
  }
}
