<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <label class="wfb-auto-switch">
          <span class="wfb-auto-switch__label">
            {{
              autoRefreshOn
                ? t('workerFingerprintBoard.autoRefreshOn')
                : t('workerFingerprintBoard.autoRefreshOff')
            }}
          </span>
          <el-switch v-model="autoRefreshOn" size="small" />
        </label>
        <el-button :icon="Refresh" :loading="loading" @click="load">
          {{ t('common.refresh') }}
        </el-button>
      </template>
    </PageHeader>
    <Teleport v-else-if="hubActionsTarget" :to="hubActionsTarget">
      <el-tooltip
        :content="t('workerFingerprintBoard.fingerprintTermTip')"
        placement="top"
        :trigger-keys="[]"
      >
        <button
          type="button"
          class="wfb-info-btn"
          :aria-label="t('workerFingerprintBoard.fingerprintTermTip')"
        >
          <Info :size="14" aria-hidden="true" />
        </button>
      </el-tooltip>
      <label class="wfb-auto-switch">
        <span class="wfb-auto-switch__label">
          {{
            autoRefreshOn
              ? t('workerFingerprintBoard.autoRefreshOn')
              : t('workerFingerprintBoard.autoRefreshOff')
          }}
        </span>
        <el-switch v-model="autoRefreshOn" size="small" />
      </label>
      <el-button size="small" :icon="Refresh" :loading="loading" @click="load">
        {{ t('common.refresh') }}
      </el-button>
    </Teleport>
    <div v-else class="embedded-tab-actions">
      <label class="wfb-auto-switch">
        <span class="wfb-auto-switch__label">
          {{
            autoRefreshOn
              ? t('workerFingerprintBoard.autoRefreshOn')
              : t('workerFingerprintBoard.autoRefreshOff')
          }}
        </span>
        <el-switch v-model="autoRefreshOn" size="small" />
      </label>
      <el-button size="small" :icon="Refresh" :loading="loading" @click="load">
        {{ t('common.refresh') }}
      </el-button>
    </div>

    <SectionCard
      class="wfb-summary-card"
      :class="{
        'wfb-summary-card--embedded': embedded,
        'wfb-summary-card--fill': !(loading || loadError || rows.length > 0 || !!activeFilter),
      }"
    >
      <template v-if="!embedded" #header>
        <div class="wfb__header">
          <HelpLabel :tip="t('workerFingerprintBoard.fingerprintTermTip')">
            {{ t('workerFingerprintBoard.summaryTitle') }}
          </HelpLabel>
          <el-tag size="small" type="info" effect="plain">
            {{ t('workerFingerprintBoard.summaryTotalOnline', { n: totalOnline }) }}
          </el-tag>
        </div>
      </template>

      <!-- 去掉常驻大说明条(密度):同样信息已在标题 HelpLabel 的悬浮提示里 -->
      <el-alert
        v-if="summaryError"
        type="error"
        :closable="false"
        show-icon
        class="wfb__intro"
        :title="t('workerFingerprintBoard.summaryLoadError')"
      />

      <div v-if="!summaryError" class="wfb__metrics">
        <MetricCard
          :label="t('workerFingerprintBoard.metricDominantBuild')"
          :value="fingerprintStats.dominantBuild"
          :description="
            t('workerFingerprintBoard.metricDominantBuildDesc', {
              sdk: fingerprintStats.dominantSdk,
            })
          "
          tone="info"
        />
        <MetricCard
          :label="t('workerFingerprintBoard.metricDrifted')"
          :value="fingerprintStats.drifted"
          :description="t('workerFingerprintBoard.metricDriftedDesc')"
          :tone="fingerprintStats.drifted > 0 ? 'warning' : 'success'"
          :clickable="fingerprintStats.drifted > 0"
          :active="activeFilter?.mode === 'drifted'"
          @click="fingerprintStats.drifted > 0 && toggleDriftedFilter()"
        />
        <MetricCard
          :label="t('workerFingerprintBoard.metricAvailability')"
          :value="`${fingerprintStats.online} / ${fingerprintStats.draining}`"
          :description="t('workerFingerprintBoard.metricAvailabilityDesc')"
          tone="success"
        />
        <MetricCard
          :label="t('workerFingerprintBoard.metricVersions')"
          :value="fingerprintStats.versions"
          :description="t('workerFingerprintBoard.metricVersionsDesc')"
          tone="neutral"
        />
      </div>

      <div
        v-if="!summaryError && !loading && summary.length === 0"
        class="workspace-stage workspace-stage--center wfb__empty-stage"
      >
        <EmptyState :description="t('workerFingerprintBoard.summaryEmpty')" :image-size="60" />
      </div>

      <div v-else-if="!summaryError && summary.length > 0" class="wfb__cards">
        <button
          v-for="item in summary"
          :key="`${item.buildId}__${item.sdkVersion}`"
          type="button"
          class="wfb__card"
          :class="{
            'wfb__card--dominant': isDominantCard(item),
            'wfb__card--drifted': !isDominantCard(item),
            'wfb__card--selected': isCardSelected(item),
          }"
          :aria-pressed="isCardSelected(item)"
          :title="t('workerFingerprintBoard.cardFilterTip')"
          @click="toggleVersionFilter(item)"
        >
          <div class="wfb__card-head">
            <el-tag size="small" effect="plain" type="primary">{{ item.buildId }}</el-tag>
            <el-tag size="small" effect="plain">SDK {{ item.sdkVersion }}</el-tag>
            <el-tag v-if="isDominantCard(item)" size="small" effect="plain" type="success">
              {{ t('workerFingerprintBoard.dominantTag') }}
            </el-tag>
            <el-tag v-else size="small" effect="plain" type="warning">
              {{ t('workerFingerprintBoard.driftedTag') }}
            </el-tag>
          </div>
          <div class="wfb__card-count">{{ item.count }}</div>
          <div class="wfb__card-meta">
            <span>{{ t('workerFingerprintBoard.cardWorkers') }}</span>
            <span class="wfb__card-pct">{{ percentOf(item.count) }}</span>
          </div>
          <el-progress
            :percentage="rawPercentOf(item.count)"
            :show-text="false"
            :stroke-width="6"
          />
        </button>
      </div>
    </SectionCard>

    <!-- 无活跃 Worker 且未加载失败时，上方已展示统一空态，不再叠加第二块空表格空态 -->
    <SectionCard v-if="loading || loadError || rows.length > 0 || !!activeFilter">
      <template #header>
        <div class="wfb__header">
          <span>{{ t('workerFingerprintBoard.listTitle') }}</span>
          <el-tag size="small" type="info" effect="plain">
            {{ t('workerFingerprintBoard.listTotal', { n: filteredRows.length }) }}
          </el-tag>
          <template v-if="activeFilter">
            <el-tag size="small" type="warning" effect="plain" closable @close="clearFilter">
              {{ activeFilterLabel }}
            </el-tag>
            <el-button link type="primary" size="small" @click="clearFilter">
              {{ t('workerFingerprintBoard.clearFilter') }}
            </el-button>
          </template>
        </div>
      </template>

      <ProTable
        :data="pagedRows"
        :loading="loading"
        :total="filteredRows.length"
        v-model:page="page"
        v-model:page-size="pageSize"
        :has-active-filters="!!activeFilter"
        :error="loadError"
        :on-retry="load"
        @reset="clearFilter"
      >
        <template #empty>
          <EmptyState :description="t('workerFingerprintBoard.listEmpty')" :image-size="80" />
        </template>

        <el-table-column
          prop="workerCode"
          :label="t('workerFingerprintBoard.colWorkerCode')"
          min-width="200"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.workerCode" :text="row.workerCode" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('workerFingerprintBoard.colStatus')" width="120">
          <template #default="{ row }">
            <el-tag size="small" :type="statusTagType(row.status)" effect="plain">
              {{
                te(`enum.workerStatus.${row.status}`)
                  ? t(`enum.workerStatus.${row.status}`)
                  : row.status
              }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="buildId" min-width="160">
          <template #header>
            <HelpLabel :tip="t('workerFingerprintBoard.colBuildIdTip')">
              {{ t('workerFingerprintBoard.colBuildId') }}
            </HelpLabel>
          </template>
          <template #default="{ row }">
            <CopyableText v-if="row.buildId" :text="row.buildId" />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="sdkVersion"
          :label="t('workerFingerprintBoard.colSdkVersion')"
          width="140"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.sdkVersion" :text="row.sdkVersion" />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="processId" :label="t('workerFingerprintBoard.colPid')" width="120">
          <template #default="{ row }">
            <CopyableText v-if="row.processId" :text="row.processId" />
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('workerFingerprintBoard.colHeartbeatAt')" width="180">
          <template #default="{ row }">{{ fmtDatetime(row.heartbeatAt) }}</template>
        </el-table-column>
      </ProTable>
    </SectionCard>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { ref, computed, inject } from 'vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  import { useI18n } from 'vue-i18n'
  import { Info, RefreshCw as Refresh } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import MetricCard from '@/components/common/MetricCard.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import {
    listWorkerFingerprints,
    getWorkerFingerprintSummary,
    type WorkerFingerprint,
    type WorkerFingerprintSummary,
  } from '@/api/workerFingerprint'
  import { toPageResult } from '@/api/adapters'
  import {
    filterWorkerFingerprints,
    findDominantFingerprint,
    isDriftedFingerprint,
    summarizeWorkerFingerprints,
    type FingerprintDrillFilter,
  } from './workerFingerprintPresentation'

  const { t, te } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  const rows = ref<WorkerFingerprint[]>([])
  const summary = ref<WorkerFingerprintSummary[]>([])
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const summaryError = ref<unknown>(null)
  const page = ref(1)
  const pageSize = ref(15)
  const autoRefreshOn = ref(false)
  const activeFilter = ref<FingerprintDrillFilter>(null)

  const totalOnline = computed(() =>
    summary.value.reduce((sum, item) => sum + (item.count ?? 0), 0),
  )
  const dominantFingerprint = computed(() => findDominantFingerprint(summary.value))
  const fingerprintStats = computed(() => summarizeWorkerFingerprints(rows.value, summary.value))
  const filteredRows = computed(() =>
    filterWorkerFingerprints(rows.value, activeFilter.value, dominantFingerprint.value),
  )
  const pagedRows = computed(
    () => toPageResult(filteredRows.value, page.value, pageSize.value).records,
  )
  const activeFilterLabel = computed(() => {
    if (!activeFilter.value) return ''
    if (activeFilter.value.mode === 'drifted') {
      return t('workerFingerprintBoard.filterDriftedActive')
    }
    return t('workerFingerprintBoard.filterVersionActive', {
      build: activeFilter.value.buildId,
      sdk: activeFilter.value.sdkVersion,
    })
  })

  function isDominantCard(item: WorkerFingerprintSummary): boolean {
    return !isDriftedFingerprint(item, dominantFingerprint.value)
  }

  function isCardSelected(item: WorkerFingerprintSummary): boolean {
    return (
      activeFilter.value?.mode === 'version' &&
      activeFilter.value.buildId === item.buildId &&
      activeFilter.value.sdkVersion === item.sdkVersion
    )
  }

  function toggleVersionFilter(item: WorkerFingerprintSummary) {
    if (isCardSelected(item)) {
      activeFilter.value = null
    } else {
      activeFilter.value = {
        mode: 'version',
        buildId: item.buildId,
        sdkVersion: item.sdkVersion,
      }
    }
    page.value = 1
  }

  function toggleDriftedFilter() {
    activeFilter.value = activeFilter.value?.mode === 'drifted' ? null : { mode: 'drifted' }
    page.value = 1
  }

  function clearFilter() {
    activeFilter.value = null
    page.value = 1
  }

  function rawPercentOf(count: number): number {
    const total = totalOnline.value
    if (total <= 0) return 0
    const roundedPercent = Math.round((count / total) * 100)
    const percentAtMost100 = Math.min(100, roundedPercent)
    return Math.max(0, percentAtMost100)
  }

  function percentOf(count: number): string {
    return `${rawPercentOf(count)}%`
  }

  function statusTagType(status: string): 'success' | 'warning' | 'info' | 'danger' {
    switch (status) {
      case 'ONLINE':
        return 'success'
      case 'DRAINING':
        return 'warning'
      case 'OFFLINE':
        return 'info'
      case 'DECOMMISSIONED':
        return 'danger'
      default:
        return 'info'
    }
  }

  async function load() {
    loading.value = true
    loadError.value = null
    summaryError.value = null
    // 这两个端点 tenantId 是 @RequestParam(query 必填),必须显式带,否则 BE 400「租户参数缺失」
    const [listRes, summaryRes] = await Promise.allSettled([
      listWorkerFingerprints(tenant.tenantId),
      getWorkerFingerprintSummary(tenant.tenantId),
    ])
    if (listRes.status === 'fulfilled') {
      rows.value = Array.isArray(listRes.value) ? listRes.value : []
    } else {
      loadError.value = listRes.reason
      rows.value = []
      ElMessage.error(t('workerFingerprintBoard.loadError'))
    }
    if (summaryRes.status === 'fulfilled') {
      summary.value = Array.isArray(summaryRes.value) ? summaryRes.value : []
    } else {
      summaryError.value = summaryRes.reason
      summary.value = []
    }
    loading.value = false
  }

  useTenantReload(load)

  // 10s 周期性刷新,通过 autoRefreshOn 开关本地 gating;
  // useAutoRefresh 自带页面隐藏自动暂停,无需手动管理 visibility。
  useAutoRefresh(() => {
    if (!autoRefreshOn.value) return
    // 与 useTenantReload 同样的空租户守卫:admin 尚未选租户时 tenant.tenantId 为空,
    // 直接 load() 会向 BE 发不带 tenantId 的请求被拒为 400「租户参数缺失」。
    // useAutoRefresh 不经 useTenantReload,需在此自行 gating。
    if (!tenant.tenantId) return
    void load()
  }, 10_000)
</script>

<style scoped>
  .wfb-auto-switch {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1;
    cursor: pointer;
    user-select: none;
  }

  .wfb-auto-switch__label {
    white-space: nowrap;
  }

  .wfb-info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .wfb-info-btn:hover {
    color: var(--color-text-secondary);
    background: var(--color-bg-hover);
  }

  .wfb-info-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  /* 嵌入 Hub 工作区白卡时仅剥离外层 SectionCard 的边框与内边距，绝不影响内嵌 MetricCard */
  .wfb-summary-card {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    max-width: 100%;
  }

  .wfb-summary-card--embedded {
    border: none;
    box-shadow: none;
    background: transparent;
  }

  .wfb-summary-card--embedded :deep(> .el-card__body) {
    padding: 0;
  }

  .wfb-summary-card--fill {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }

  .wfb-summary-card--fill :deep(> .el-card__body) {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .wfb__empty-stage {
    min-height: 260px;
  }

  .wfb__header {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .wfb__intro {
    margin-bottom: var(--space-md, 16px);
  }

  .wfb__cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: var(--space-md, 16px);
  }

  .wfb__metrics {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-md);
    margin-bottom: var(--space-md);
  }

  .wfb__metrics > * {
    min-width: 0;
    max-width: 100%;
  }

  .wfb__card {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    padding: var(--ops-card-py) var(--ops-card-px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle, var(--el-fill-color-light));
    width: 100%;
    text-align: left;
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .wfb__card:hover {
    border-color: var(--color-primary);
  }

  .wfb__card:focus-visible {
    border-color: var(--color-primary);
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .wfb__card--dominant {
    border-color: var(--el-color-success-light-5);
    background: var(--el-color-success-light-9);
  }

  .wfb__card--drifted {
    border-color: var(--el-color-warning-light-5);
  }

  .wfb__card--selected {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 2px var(--el-color-primary-light-7);
  }

  .wfb__metric--active {
    box-shadow: 0 0 0 2px var(--el-color-warning-light-5);
    border-radius: var(--radius-content, 8px);
  }

  .wfb__card-head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs, 6px);
  }

  .wfb__card-head :deep(.el-tag) {
    max-width: 100%;
    height: auto;
    white-space: normal;
  }

  .wfb__card-head :deep(.el-tag__content) {
    overflow-wrap: anywhere;
  }

  .wfb__card-count {
    font-size: var(--font-size-xxl, 24px);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .wfb__card-meta {
    display: flex;
    justify-content: space-between;
    font-size: var(--font-size-sm, 12px);
    color: var(--color-text-secondary);
  }

  .wfb__card-pct {
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .muted {
    color: var(--color-text-tertiary);
  }

  @media (max-width: 1120px) {
    .wfb__metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .wfb__header {
      align-items: flex-start;
      flex-wrap: wrap;
    }

    .wfb__metrics {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .wfb__card {
      transition: none;
    }
  }
</style>
