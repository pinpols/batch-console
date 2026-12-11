import { computed, ref, watch, type Ref } from 'vue'
import { getOpsSummary } from '@/api/ops'
import { getDashboardBundle, type DashboardBundle } from '@/api/dashboard'
import { getSchedulerSnapshot } from '@/api/scheduler'
import { instanceApi } from '@/api/instance'
import type {
  ConsoleOpsSummaryResponse,
  ConsoleSchedulerSnapshotResponse,
  ConsoleWorkflowRunResponse,
} from '@/types/console-api'
import {
  buildOpsCapacityDiagnosis,
  type OpsCapacityDiagnosis,
} from '@/utils/aiOpsCapacityDiagnosis'

/**
 * 为今日运行 / 工作流列表等无单实例 ID 的总览页拉取已授权的运维概览、7 日趋势、
 * 队列容量快照与近期工作流运行列表（用于按需选择具体运行实例下钻诊断）。
 */
export function useAiOpsCapacityDiagnosis(
  tenantId: Ref<string>,
  enabled: Ref<boolean>,
  mobile: Ref<boolean>,
) {
  const loading = ref(false)
  const summary = ref<ConsoleOpsSummaryResponse | null>(null)
  const bundle = ref<DashboardBundle | null>(null)
  const snapshot = ref<ConsoleSchedulerSnapshotResponse | null>(null)
  const recentRuns = ref<ConsoleWorkflowRunResponse[]>([])
  const collectedAt = ref('')
  let seq = 0

  function reset() {
    ++seq
    loading.value = false
    summary.value = null
    bundle.value = null
    snapshot.value = null
    recentRuns.value = []
    collectedAt.value = ''
  }

  async function load() {
    const tenant = tenantId.value
    if (!enabled.value || !tenant) {
      reset()
      return
    }
    const current = ++seq
    loading.value = true
    try {
      const [summaryRes, bundleRes, snapRes, runsRes] = await Promise.allSettled([
        getOpsSummary(tenant),
        getDashboardBundle(tenant, 7),
        getSchedulerSnapshot(tenant, true),
        instanceApi.workflowRuns({ tenantId: tenant, page: 1, pageSize: 6 }),
      ])
      if (current !== seq) return
      summary.value = summaryRes.status === 'fulfilled' ? (summaryRes.value ?? null) : null
      bundle.value = bundleRes.status === 'fulfilled' ? (bundleRes.value ?? null) : null
      snapshot.value = snapRes.status === 'fulfilled' ? (snapRes.value ?? null) : null
      recentRuns.value = runsRes.status === 'fulfilled' ? (runsRes.value?.records ?? []) : []
      collectedAt.value = new Date().toISOString()
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch(
    () => [tenantId.value, enabled.value] as const,
    ([tenant, active]) => {
      if (!active || !tenant) {
        reset()
        return
      }
      void load()
    },
    { immediate: true },
  )

  const diagnosis = computed<OpsCapacityDiagnosis | null>(() => {
    if (!summary.value && !bundle.value && !snapshot.value && !recentRuns.value.length) return null
    return buildOpsCapacityDiagnosis(
      summary.value,
      bundle.value,
      snapshot.value,
      recentRuns.value,
      { mobile: mobile.value, collectedAt: collectedAt.value },
    )
  })

  return { loading, diagnosis, refresh: load, reset }
}
