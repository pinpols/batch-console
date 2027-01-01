<template>
  <div>
    <div class="data-panel quota-data-panel" v-loading="loadingQuota">
      <div class="section-toolbar">
        <div>
          <h3 class="section-title u-mb-0">{{ t('selfServiceQuotaTab.sectionQuota') }}</h3>
          <div v-if="quotaLoadedAt" class="refresh-meta">
            {{ t('selfServiceQuotaTab.lastUpdated', { time: quotaLoadedAt }) }}
          </div>
        </div>
        <span class="u-flex-1" />
        <el-button
          :icon="Refresh"
          :loading="loadingQuota || refreshQuotaAction.loading.value"
          :disabled="loadingQuota || refreshQuotaAction.loading.value"
          @click="refreshQuotaAction.run(refreshQuota)"
        >
          {{ t('selfServiceQuotaTab.btnRefresh') }}
        </el-button>
      </div>
      <template v-if="hasQuotaData">
        <StructuredSummaryList :data="quota" :label-map="quotaLabelMap" layout="cards" />
        <RawJsonDisclosure :data="quota" compact />
      </template>
      <EmptyState
        v-else-if="!loadingQuota"
        :description="t('selfServiceQuotaTab.emptyQuota')"
        :image-size="72"
      />
    </div>

    <div class="data-panel quota-data-panel" v-loading="loadingUsage">
      <div class="section-toolbar">
        <div>
          <h3 class="section-title u-mb-0">{{ t('selfServiceQuotaTab.sectionUsage') }}</h3>
          <div v-if="usageLoadedAt" class="refresh-meta">
            {{ t('selfServiceQuotaTab.lastUpdated', { time: usageLoadedAt }) }}
          </div>
        </div>
        <span class="u-flex-1" />
        <el-button
          :icon="Refresh"
          :loading="loadingUsage || refreshUsageAction.loading.value"
          :disabled="loadingUsage || refreshUsageAction.loading.value"
          @click="refreshUsageAction.run(refreshUsage)"
        >
          {{ t('selfServiceQuotaTab.btnRefresh') }}
        </el-button>
      </div>
      <template v-if="hasUsageData">
        <StructuredSummaryList :data="usage" :label-map="usageLabelMap" layout="cards" />
        <RawJsonDisclosure :data="usage" compact />
      </template>
      <EmptyState
        v-else-if="!loadingUsage"
        :description="t('selfServiceQuotaTab.emptyUsage')"
        :image-size="72"
      />
    </div>

    <!-- admin / operator 角色才看得到「去配额策略」入口,tenant 用户看不到避免误导 -->
    <div v-if="canManagePolicy && !hideFooterHint" class="quota-admin-hint">
      <span class="quota-admin-hint__text">{{ t('selfServiceQuotaTab.adminHint') }}</span>
      <el-button type="primary" plain size="small" :icon="TopRight" @click="goPolicy">
        {{ t('selfServiceQuotaTab.adminLink') }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'
  import { RefreshCw as Refresh, ArrowUpRight as TopRight } from '@lucide/vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'

  const refreshQuotaAction = useRefreshAction()
  const refreshUsageAction = useRefreshAction()
  import { useAuthStore } from '@/stores/auth'
  import { getTenantQuota, getTenantUsage } from '@/api/tenantSelfService'

  defineProps<{
    hideFooterHint?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import StructuredSummaryList from '@/components/common/StructuredSummaryList.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { fmtClockTime } from '@/utils/datetime'

  const quotaLabelMap = computed<Record<string, string>>(() => ({
    policyCode: t('quotaPanel.fieldPolicyCode'),
    tenantId: t('quotaPanel.tenantId'),
    maxRunningJobsPerTenant: t('quotaPanel.fieldMaxRunningJobsPerTenant'),
    maxPartitionsPerTenant: t('quotaPanel.fieldMaxPartitionsPerTenant'),
    maxQpsPerTenant: t('quotaPanel.fieldMaxQpsPerTenant'),
    fairShareWeight: t('quotaPanel.fieldFairShareWeight'),
    enabled: t('quotaPanel.fieldEnabled'),
    description: t('quotaPanel.descriptionLabel'),
    createdAt: t('common.createdAt'),
    updatedAt: t('quotaPanel.descUpdatedAt'),
  }))

  const usageLabelMap = computed<Record<string, string>>(() => ({
    runningJobs: t('selfServiceQuotaTab.fieldRunningJobs'),
    dailyTriggers: t('selfServiceQuotaTab.fieldDailyTriggers'),
    fileCount: t('selfServiceQuotaTab.fieldFileCount'),
  }))

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const router = useRouter()

  // 配额策略接口仅平台管理员可用，其他角色不显示「去配额策略」入口，避免进去后 403
  const canManagePolicy = computed(() => auth.canAccess('ADMIN'))

  function goPolicy() {
    void router.push({ path: '/governance/quota' })
  }

  const loadingQuota = ref(Boolean(tenant.tenantId))
  const loadingUsage = ref(Boolean(tenant.tenantId))
  const quota = ref<unknown>(null)
  const usage = ref<unknown>(null)
  const quotaLoadedAt = ref('')
  const usageLoadedAt = ref('')

  const hasQuotaData = computed(() => !isEmptyPayload(quota.value))
  const hasUsageData = computed(() => !isEmptyPayload(usage.value))

  function formatNow() {
    const currentTime = new Date()
    return fmtClockTime(currentTime)
  }

  function isEmptyPayload(payload: unknown) {
    if (payload == null) return true
    if (Array.isArray(payload)) return payload.length === 0
    if (typeof payload !== 'object') return false
    const obj = payload as Record<string, unknown>
    if (Array.isArray(obj.items)) return obj.items.length === 0
    return Object.keys(obj).length === 0
  }

  const quotaScope = useTenantRequestScope()
  async function loadQuota(showToast = false) {
    const request = quotaScope.begin()
    if (!request.tenantId) return
    loadingQuota.value = true
    try {
      const data = await getTenantQuota(request.tenantId)
      if (!quotaScope.isCurrent(request)) return
      quota.value = data
      quotaLoadedAt.value = formatNow()
      if (showToast) ElMessage.success(t('selfServiceQuotaTab.refreshSuccess'))
    } catch {
      if (!quotaScope.isCurrent(request)) return
      quota.value = null
      if (showToast) ElMessage.error(t('selfServiceQuotaTab.refreshFailed'))
    } finally {
      if (quotaScope.isCurrent(request)) loadingQuota.value = false
    }
  }

  const usageScope = useTenantRequestScope()
  async function loadUsage(showToast = false) {
    const request = usageScope.begin()
    if (!request.tenantId) return
    loadingUsage.value = true
    try {
      const data = await getTenantUsage(request.tenantId)
      if (!usageScope.isCurrent(request)) return
      usage.value = data
      usageLoadedAt.value = formatNow()
      if (showToast) ElMessage.success(t('selfServiceQuotaTab.refreshSuccess'))
    } catch {
      if (!usageScope.isCurrent(request)) return
      usage.value = null
      if (showToast) ElMessage.error(t('selfServiceQuotaTab.refreshFailed'))
    } finally {
      if (usageScope.isCurrent(request)) loadingUsage.value = false
    }
  }

  function refreshQuota() {
    void loadQuota(true)
  }

  function refreshUsage() {
    void loadUsage(true)
  }

  watch(
    () => tenant.tenantId,
    (tenantId) => {
      quota.value = null
      usage.value = null
      quotaLoadedAt.value = ''
      usageLoadedAt.value = ''
      loadingQuota.value = Boolean(tenantId)
      loadingUsage.value = Boolean(tenantId)
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    void loadQuota()
    void loadUsage()
  })
</script>

<style scoped>
  .quota-summary {
    margin-top: var(--page-block-gap);
  }

  .quota-data-panel {
    min-height: 150px;
  }

  .quota-data-panel + .quota-data-panel {
    margin-top: var(--page-block-gap);
  }

  .quota-admin-hint {
    margin-top: var(--page-block-gap);
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card) 95%);
    border: 1px dashed color-mix(in srgb, var(--color-primary) 32%, var(--color-border) 68%);
    border-radius: var(--radius-content);
  }

  .quota-admin-hint__text {
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  .refresh-meta {
    margin-top: 4px;
    font-size: 12px;
    line-height: 1.4;
    color: var(--color-text-tertiary);
  }
</style>
