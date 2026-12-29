import type { AxiosRequestConfig } from 'axios'
import { get, post } from '@/api/client'
import { fetchAllPageItems } from '@/api/adapters'
import { queryJobInstances, type InstanceQueryParams } from '@/api/queries/instances'
import type {
  ConsoleJobInstanceResponse,
  ConsoleJobStepInstanceResponse,
  ConsoleWorkflowRunResponse,
} from '@/types/console-api'
import type { components } from '@/types/api.generated'
import type { PageResponse, PageResult } from '@/types'

export type InstanceActionResponse = components['schemas']['InstanceActionResponse']
export type ConsoleCompensationCommandStatusResponse =
  components['schemas']['ConsoleCompensationCommandStatusResponse']

export type InstanceQuery = InstanceQueryParams

export interface WorkflowRunQuery {
  tenantId?: string
  /** 按定义 ID 精确匹配 */
  workflowDefinitionId?: number
  /** 按工作流编码精确匹配所有版本 */
  workflowCode?: string
  /** 精确匹配 */
  runStatus?: string
  /** 模糊匹配 */
  traceId?: string
  page: number
  pageSize: number
}

export const instanceApi = {
  pause: (instanceId: number, tenantId: string) =>
    post<InstanceActionResponse>(`/api/console/instances/${instanceId}/pause`, undefined, {
      params: { tenantId },
    }),

  resume: (instanceId: number, tenantId: string) =>
    post<InstanceActionResponse>(`/api/console/instances/${instanceId}/resume`, undefined, {
      params: { tenantId },
    }),

  list: (query: InstanceQuery) => queryJobInstances(query),

  detail: (instanceId: number | string, tenantId: string) =>
    get<ConsoleJobInstanceResponse>(`/api/console/queries/instances/${instanceId}`, { tenantId }),

  retry: (instanceNo: string, tenantId: string, jobCode: string, bizDate: string) =>
    post<string>('/api/console/jobs/rerun', {
      tenantId,
      targetInstanceNo: instanceNo,
      jobCode,
      bizDate,
      reason: 'console rerun',
    }),

  /** GET /api/console/jobs/compensations/{commandNo} */
  getCompensationCommandStatus: (commandNo: string, tenantId?: string, silent = false) =>
    get<ConsoleCompensationCommandStatusResponse>(
      `/api/console/jobs/compensations/${encodeURIComponent(commandNo)}`,
      tenantId ? { tenantId } : undefined,
      silent ? ({ _silent: true } as AxiosRequestConfig) : undefined,
    ),

  cancel: (instanceId: number, tenantId: string) =>
    post<InstanceActionResponse>(`/api/console/instances/${instanceId}/cancel`, undefined, {
      params: { tenantId },
    }),

  partitions: async (instanceId: number, tenantId: string) => {
    // 后端 JobStepInstanceMapper 已按 jobInstanceId 过滤，拉全量分页拼接即可
    return fetchAllPageItems<ConsoleJobStepInstanceResponse>(
      '/api/console/queries/job-step-instances',
      { tenantId, jobInstanceId: instanceId },
    )
  },

  workflowRuns: async (query: WorkflowRunQuery) => {
    const workflowCode = query.workflowCode?.trim()
    const runStatus = query.runStatus?.trim()
    const traceId = query.traceId?.trim()
    const pr = await get<PageResponse<ConsoleWorkflowRunResponse>>(
      '/api/console/queries/workflow-runs',
      {
        tenantId: query.tenantId,
        pageNo: query.page,
        pageSize: query.pageSize,
        ...(query.workflowDefinitionId != null
          ? { workflowDefinitionId: query.workflowDefinitionId }
          : {}),
        ...(workflowCode ? { workflowCode } : {}),
        ...(runStatus ? { runStatus } : {}),
        ...(traceId ? { traceId } : {}),
      },
    )
    return {
      records: (pr.items ?? []) as ConsoleWorkflowRunResponse[],
      total: pr.total ?? 0,
      page: query.page,
      pageSize: query.pageSize,
    } satisfies PageResult<ConsoleWorkflowRunResponse>
  },

  workflowRunDetail: (runId: number | string, tenantId: string) =>
    get<ConsoleWorkflowRunResponse>(`/api/console/queries/workflow-runs/${runId}`, { tenantId }),

  /** POST /api/console/instances/{id}/terminate */
  terminate: (instanceId: number, tenantId: string) =>
    post<string>(`/api/console/instances/${instanceId}/terminate`, undefined, {
      params: { tenantId },
    }),

  /** POST /api/console/instances/{id}/partitions/retry-failed */
  retryFailedPartitions: (instanceId: number, tenantId: string) =>
    post<Record<string, unknown>>(
      `/api/console/instances/${instanceId}/partitions/retry-failed`,
      undefined,
      {
        params: { tenantId },
      },
    ),

  /** GET /api/console/queries/instances/batch-status */
  batchStatus: (tenantId: string, instanceNos: string[]) =>
    get<unknown>('/api/console/queries/instances/batch-status', { tenantId, instanceNos }),

  /** POST /api/console/instances/partitions/{id}/cancel */
  cancelPartition: (partitionId: number, tenantId: string) =>
    post<string>(`/api/console/instances/partitions/${partitionId}/cancel`, undefined, {
      params: { tenantId },
    }),

  /** POST /api/console/instances/partitions/{id}/retry */
  retryPartition: (partitionId: number, tenantId: string) =>
    post<string>(`/api/console/instances/partitions/${partitionId}/retry`, undefined, {
      params: { tenantId },
    }),
}
