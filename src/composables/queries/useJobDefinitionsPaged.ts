import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchAllPageItems } from '@/api/adapters'
import { jobApi, type JobDefinitionListParams } from '@/api/job'
import { useTenantStore } from '@/stores/tenant'
import type { ConsoleJobDefinitionResponse } from '@/types/console-api'

/**
 * 服务端分页版 Job 定义查询。分页、作业编码、启用、调度、触发模式和依赖条件变化时自动重取，
 * 切租户也会自动失效（tenantId 进 queryKey）。当启用后端尚未支持的次要条件（名称、Worker 组、队列）
 * 时，先跨全部分页拉取并过滤，再计算真实总数与当前页切片，避免“第一页无命中就搜不到”的漏查。
 */
export function useJobDefinitionsPaged(args: {
  page: Ref<number>
  pageSize: Ref<number>
  jobCode?: Ref<string | undefined>
  jobName?: Ref<string | undefined>
  workerGroup?: Ref<string | undefined>
  queueCode?: Ref<string | undefined>
  enabled?: Ref<boolean | undefined>
  scheduleType?: Ref<JobDefinitionListParams['scheduleType'] | undefined>
  triggerMode?: Ref<JobDefinitionListParams['triggerMode'] | undefined>
  hasUpstreamDependency?: Ref<boolean | undefined>
}) {
  const tenant = useTenantStore()
  const effectiveTenantId = computed(() => tenant.tenantId)

  return useQuery({
    enabled: computed(
      () =>
        Boolean(effectiveTenantId.value) && !tenant.tenantSwitching && !tenant.tenantSwitchError,
    ),
    queryKey: computed(() => [
      'job-definitions-paged',
      effectiveTenantId.value,
      args.page.value,
      args.pageSize.value,
      args.jobCode?.value ?? null,
      args.jobName?.value ?? null,
      args.workerGroup?.value ?? null,
      args.queueCode?.value ?? null,
      args.enabled?.value ?? null,
      args.scheduleType?.value ?? null,
      args.triggerMode?.value ?? null,
      args.hasUpstreamDependency?.value ?? null,
    ]),
    queryFn: async () => {
      const pageNo = args.page.value
      const pageSize = args.pageSize.value
      const code = args.jobCode?.value?.trim()
      const jobName = args.jobName?.value?.trim().toLowerCase() ?? ''
      const workerGroup = args.workerGroup?.value?.trim().toLowerCase() ?? ''
      const queueCode = args.queueCode?.value?.trim().toLowerCase() ?? ''

      const params: JobDefinitionListParams = {
        tenantId: effectiveTenantId.value,
        pageNo,
        pageSize,
      }
      if (code) params.jobCode = code
      if (args.enabled?.value != null) params.enabled = args.enabled.value
      if (args.scheduleType?.value) params.scheduleType = args.scheduleType.value
      if (args.triggerMode?.value) params.triggerMode = args.triggerMode.value
      if (args.hasUpstreamDependency?.value != null) {
        params.hasUpstreamDependency = args.hasUpstreamDependency.value
      }

      if (!jobName && !workerGroup && !queueCode) {
        return jobApi.listDefinitionsPaged(params)
      }

      // 后端 queryJobDefinitions 暂未暴露 jobName/workerGroup/queueCode 时，
      // 先带上服务端支持的筛选拉全量，再跨页过滤并重新计数分页，确保总数与页码真实一致。
      const allRows = await fetchAllPageItems<ConsoleJobDefinitionResponse>(
        '/api/console/queries/job-definitions',
        {
          tenantId: params.tenantId,
          ...(params.jobCode ? { jobCode: params.jobCode } : {}),
          ...(params.enabled != null ? { enabled: params.enabled } : {}),
          ...(params.scheduleType ? { scheduleType: params.scheduleType } : {}),
          ...(params.triggerMode ? { triggerMode: params.triggerMode } : {}),
          ...(params.hasUpstreamDependency != null
            ? { hasUpstreamDependency: params.hasUpstreamDependency }
            : {}),
        },
      )
      const matched = allRows.filter((row) => {
        if (
          jobName &&
          !String(row.jobName ?? '')
            .toLowerCase()
            .includes(jobName)
        )
          return false
        if (
          workerGroup &&
          !String(row.workerGroup ?? '')
            .toLowerCase()
            .includes(workerGroup)
        ) {
          return false
        }
        if (
          queueCode &&
          !String(row.queueCode ?? '')
            .toLowerCase()
            .includes(queueCode)
        ) {
          return false
        }
        return true
      })
      const start = Math.max(0, (pageNo - 1) * pageSize)
      return {
        records: matched.slice(start, start + pageSize),
        total: matched.length,
        page: pageNo,
        pageSize,
      }
    },
    // 翻页/改筛选允许保留上一页减少闪烁；切租户时立即丢弃旧租户行。
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === effectiveTenantId.value ? previousData : undefined,
  })
}
