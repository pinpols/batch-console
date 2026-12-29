/**
 * 移动端 tab bar 徽章计数统一来源。MobileLayout 挂载时开始 30s 轮询，
 * 各 tab 从 store 读数即可。页面隐藏时轮询暂停（由 useAutoRefresh 负责）。
 */
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { getOpsSummary } from '@/api/ops'
import { useTenantStore } from '@/stores/tenant'
import type { ConsoleOpsSummaryResponse } from '@/types/console-api'

export const useMobileBadgesStore = defineStore('mobile-badges', () => {
  const summary = ref<ConsoleOpsSummaryResponse | null>(null)
  const summaryUpdatedAt = ref(0)
  const pendingApprovals = ref(0)
  const openAlerts = ref(0)
  const criticalAlerts = ref(0)
  const failedJobs = ref(0)
  const slaBreaches = ref(0)
  const tenant = useTenantStore()
  let requestGeneration = 0
  let fetchingTenantId: string | null = null

  function applySummary(s: ConsoleOpsSummaryResponse) {
    summary.value = s
    summaryUpdatedAt.value = Date.now()
    pendingApprovals.value = s.pendingApprovals ?? 0
    openAlerts.value = s.openAlerts ?? 0
    criticalAlerts.value = s.criticalAlerts ?? 0
    failedJobs.value = s.failedJobs ?? 0
    slaBreaches.value = s.slaBreaches ?? 0
  }

  watch(
    () => tenant.tenantId,
    () => {
      requestGeneration += 1
      fetchingTenantId = null
      summary.value = null
      summaryUpdatedAt.value = 0
      pendingApprovals.value = 0
      openAlerts.value = 0
      criticalAlerts.value = 0
      failedJobs.value = 0
      slaBreaches.value = 0
    },
    { flush: 'sync' },
  )

  async function refresh(): Promise<void> {
    const tenantId = tenant.tenantId
    if (!tenantId || fetchingTenantId === tenantId) return
    fetchingTenantId = tenantId
    const generation = ++requestGeneration
    try {
      const s = await getOpsSummary(tenantId)
      if (generation !== requestGeneration || tenantId !== tenant.tenantId) return
      applySummary(s)
    } catch {
      /* 保留上次值 */
    } finally {
      if (generation === requestGeneration) fetchingTenantId = null
    }
  }

  const approvalsBadge = computed(() => pendingApprovals.value)
  const alertsBadge = computed(() => openAlerts.value)
  // 任务角标只标出已超时且仍处于活动状态的作业。
  const jobsBadge = computed(() => slaBreaches.value)
  const summaryBadge = computed(
    () => failedJobs.value + openAlerts.value + pendingApprovals.value + slaBreaches.value,
  )

  return {
    summary,
    summaryUpdatedAt,
    pendingApprovals,
    openAlerts,
    criticalAlerts,
    failedJobs,
    slaBreaches,
    approvalsBadge,
    alertsBadge,
    jobsBadge,
    summaryBadge,
    applySummary,
    refresh,
  }
})
