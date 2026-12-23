import { computed, type Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { jobApi, type JobDefinitionListParams } from '@/api/job'
import { useTenantStore } from '@/stores/tenant'

/**
 * 服务端分页版 Job 定义查询。分页、作业编码、启用、调度、触发模式和依赖条件变化时自动重取，
 * 切租户也会自动失效（tenantId 进 queryKey）。保留上一页数据减少翻页时的闪烁。
 *
 * @example
 *   const page = ref(1), pageSize = ref(15)
 *   const jobCode = ref('')
 *   const { data, isPending, refetch } = useJobDefinitionsPaged({
 *     page, pageSize, jobCode,
 *   })
 *   const rows = computed(() => data.value?.records ?? [])
 *   const total = computed(() => data.value?.total ?? 0)
 */
export function useJobDefinitionsPaged(args: {
  page: Ref<number>
  pageSize: Ref<number>
  jobCode?: Ref<string | undefined>
  enabled?: Ref<boolean | undefined>
  scheduleType?: Ref<JobDefinitionListParams['scheduleType'] | undefined>
  triggerMode?: Ref<JobDefinitionListParams['triggerMode'] | undefined>
  hasUpstreamDependency?: Ref<boolean | undefined>
}) {
  const tenant = useTenantStore()
  const effectiveTenantId = computed(() => tenant.tenantId)

  return useQuery({
    queryKey: computed(() => [
      'job-definitions-paged',
      effectiveTenantId.value,
      args.page.value,
      args.pageSize.value,
      args.jobCode?.value ?? null,
      args.enabled?.value ?? null,
      args.scheduleType?.value ?? null,
      args.triggerMode?.value ?? null,
      args.hasUpstreamDependency?.value ?? null,
    ]),
    queryFn: () => {
      const params: JobDefinitionListParams = {
        tenantId: effectiveTenantId.value,
        pageNo: args.page.value,
        pageSize: args.pageSize.value,
      }
      const code = args.jobCode?.value?.trim()
      if (code) params.jobCode = code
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
