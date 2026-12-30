import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { jobApi, type JobDefinitionListParams } from '@/api/job'
import { useTenantStore } from '@/stores/tenant'

/**
 * 服务端分页版 Job 定义查询。
 * 分页与全部筛选维度（作业编码、作业名称、Worker 组、队列、启用状态、调度类型、触发模式、上游依赖）
 * 统一直传后端 `GET /api/console/queries/job-definitions`，消除前端全量拉取与 4,000 行截断；
 * 切租户自动失效（tenantId 进 queryKey）。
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
      const jobName = args.jobName?.value?.trim()
      const workerGroup = args.workerGroup?.value?.trim()
      const queueCode = args.queueCode?.value?.trim()

      const params: JobDefinitionListParams = {
        tenantId: effectiveTenantId.value,
        pageNo,
        pageSize,
      }
      if (code) params.jobCode = code
      if (jobName) params.jobName = jobName
      if (workerGroup) params.workerGroup = workerGroup
      if (queueCode) params.queueCode = queueCode
      if (args.enabled?.value != null) params.enabled = args.enabled.value
      if (args.scheduleType?.value) params.scheduleType = args.scheduleType.value
      if (args.triggerMode?.value) params.triggerMode = args.triggerMode.value
      if (args.hasUpstreamDependency?.value != null) {
        params.hasUpstreamDependency = args.hasUpstreamDependency.value
      }

      return jobApi.listDefinitionsPaged(params)
    },
    // 翻页/改筛选允许保留上一页减少闪烁；切租户时立即丢弃旧租户行。
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === effectiveTenantId.value ? previousData : undefined,
  })
}
