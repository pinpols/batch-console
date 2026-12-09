<template>
  <SectionCard class="extra-panel-card">
    <div class="extra-panels">
      <section class="extra-block extra-block--gauge">
        <h4 class="extra-title">{{ t('opsExtraPanel.slaGaugeTitle') }}</h4>
        <div class="extra-chart-stage">
          <VChart
            class="chart chart--gauge"
            :option="slaGaugeOption"
            :theme="chartTheme"
            autoresize
          />
        </div>
      </section>

      <section class="extra-block">
        <h4 class="extra-title">{{ t('opsExtraPanel.slaReport') }}</h4>
        <p class="extra-subtitle">{{ t('opsExtraPanel.slaReportSummary', { days: slaPeriod }) }}</p>
        <div class="extra-chart-stage">
          <VChart
            v-if="attainmentRows.length"
            class="chart"
            :option="slaReportOption"
            :theme="chartTheme"
            autoresize
          />
          <div v-else-if="extraLoading" class="chart-loading" role="status">
            {{ t('common.loading') }}
          </div>
          <EmptyState
            v-else-if="props.slaReportError"
            variant="error"
            :description="t('opsSummary.extraLoadFailedMessage')"
          >
            <template #action>
              <el-button type="primary" :loading="extraLoading" @click="emit('loadExtra')">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else :description="t('opsExtraPanel.emptyData')" />
        </div>
      </section>

      <section class="extra-block">
        <div class="recent-run-toolbar">
          <div>
            <h4 class="extra-title">{{ t('opsExtraPanel.execProgress') }}</h4>
            <p class="extra-subtitle">
              {{ t('opsExtraPanel.recentRunsSummary', { count: recentRunLimit }) }}
            </p>
          </div>
          <el-select
            v-model="recentRunLimit"
            size="small"
            class="recent-run-limit"
            :aria-label="t('opsExtraPanel.recentRunsLimit')"
          >
            <el-option
              v-for="count in recentRunLimits"
              :key="count"
              :label="String(count)"
              :value="count"
            />
          </el-select>
        </div>
        <div class="extra-chart-stage">
          <VChart
            v-if="recentRunRows.length && !recentRunsLoading"
            class="chart"
            :option="recentRunsOption"
            :theme="chartTheme"
            autoresize
          />
          <EmptyState
            v-else-if="recentRunsFailed && !recentRunsLoading"
            variant="error"
            :description="recentRunsMessage"
          >
            <template #action>
              <el-button type="primary" :loading="recentRunsLoading" @click="loadRecentInstances">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else-if="!recentRunsLoading" :description="recentRunsMessage" />
          <div v-else class="chart-loading" role="status">{{ t('common.loading') }}</div>
        </div>
        <div class="recent-run-footer">
          <el-button link type="primary" @click="goToInstances">
            {{ t('opsExtraPanel.linkJobInstances') }}
          </el-button>
        </div>
      </section>

      <section class="extra-block">
        <h4 class="extra-title">{{ t('opsExtraPanel.tenantUsage') }}</h4>
        <p class="extra-subtitle">
          {{ t('opsExtraPanel.tenantUsageSummary', { days: usagePeriod }) }}
        </p>
        <div class="extra-chart-stage">
          <VChart
            v-if="usageValues.some((item) => item.value > 0)"
            class="chart"
            :option="tenantUsageOption"
            :theme="chartTheme"
            autoresize
          />
          <div v-else-if="extraLoading" class="chart-loading" role="status">
            {{ t('common.loading') }}
          </div>
          <EmptyState
            v-else-if="props.tenantUsageError"
            variant="error"
            :description="t('opsSummary.extraLoadFailedMessage')"
          >
            <template #action>
              <el-button type="primary" :loading="extraLoading" @click="emit('loadExtra')">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>
          <EmptyState v-else :description="t('opsExtraPanel.emptyData')" />
        </div>
      </section>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import VChart from 'vue-echarts'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { jobApi } from '@/api/job'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import { useTenantStore } from '@/stores/tenant'
  import { buildGroupedBarOption, OPS_CHART_COLORS } from '../composables/useChartOptions'
  import { slaAttainmentRows } from './slaAttainment'
  import { ElMessage } from 'element-plus'

  type SlaJob = {
    jobCode?: string
    jobName?: string | null
    totalInstances?: number
    successCount?: number
    failedCount?: number
    slaBreached?: number
    slaOnTime?: number
    slaTotalWithSla?: number
  }
  const props = defineProps<{
    extraLoading: boolean
    slaReport: unknown
    tenantUsage: unknown
    slaReportError: unknown
    tenantUsageError: unknown
    slaGaugeOption: Record<string, unknown>
    chartTheme: string | undefined
  }>()
  const emit = defineEmits<{ loadExtra: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const router = useRouter()
  const recentRunLimits = [10, 20, 50]
  const recentRunLimit = ref(10)
  const recentInstances = ref<ConsoleJobInstanceResponse[]>([])
  const recentRunsLoading = ref(false)
  const recentRunsFailed = ref(false)
  let recentRunsRequestId = 0

  const slaData = computed(() => asRecord(props.slaReport))
  const slaRows = computed<SlaJob[]>(() => asArray<SlaJob>(slaData.value.jobs))
  const attainmentRows = computed(() => slaAttainmentRows(slaRows.value))
  const slaPeriod = computed(() => Number(slaData.value.periodDays) || 7)
  const usageData = computed(() => asRecord(props.tenantUsage))
  const usagePeriod = computed(() => Number(usageData.value.periodDays) || 7)

  const slaReportOption = computed(() => {
    const lowestAttainmentRows = [...attainmentRows.value]
      .sort((a, b) => a.value - b.value)
      .slice(0, 8)
    const jobNames = lowestAttainmentRows.map((row) => row.name)
    const seriesName = t('opsExtraPanel.attainment')
    const attainmentValues = lowestAttainmentRows.map((row) => row.value)
    return buildGroupedBarOption({
      x: jobNames,
      series: [
        {
          name: seriesName,
          data: attainmentValues,
          color: OPS_CHART_COLORS.success,
        },
      ],
      yAxisName: '%',
    })
  })

  const usageValues = computed(() => [
    { name: t('opsExtraPanel.jobDefinitions'), value: Number(usageData.value.jobDefinitions) || 0 },
    {
      name: t('opsExtraPanel.workflowDefinitions'),
      value: Number(usageData.value.workflowDefinitions) || 0,
    },
    { name: t('opsExtraPanel.fileChannels'), value: Number(usageData.value.fileChannels) || 0 },
    { name: t('opsExtraPanel.fileTemplates'), value: Number(usageData.value.fileTemplates) || 0 },
    {
      name: t('opsExtraPanel.recentJobInstances'),
      value: Number(usageData.value.recentJobInstances) || 0,
    },
    { name: t('opsExtraPanel.recentFiles'), value: Number(usageData.value.recentFiles) || 0 },
  ])
  const tenantUsageOption = computed(() =>
    buildGroupedBarOption({
      x: usageValues.value.map((item) => item.name),
      series: [
        {
          name: t('opsExtraPanel.usageCount'),
          data: usageValues.value.map((item) => item.value),
          color: OPS_CHART_COLORS.primary,
        },
      ],
    }),
  )

  const recentRunRows = computed(() => {
    const counts = new Map<string, number>()
    for (const instance of recentInstances.value) {
      const status = instance.instanceStatus || 'UNKNOWN'
      const currentCount = counts.get(status) ?? 0
      const nextCount = currentCount + 1
      counts.set(status, nextCount)
    }
    return [...counts.entries()].map(([status, count]) => ({
      name: t(`enum.instanceStatus.${status}`, status),
      value: count,
    }))
  })
  const recentRunsMessage = computed(() =>
    recentRunsFailed.value ? t('opsExtraPanel.recentRunsLoadFailed') : t('opsExtraPanel.emptyData'),
  )
  const recentRunsOption = computed(() =>
    buildGroupedBarOption({
      x: recentRunRows.value.map((row) => row.name),
      series: [
        {
          name: t('opsExtraPanel.recentRunsCount'),
          data: recentRunRows.value.map((row) => row.value),
          color: OPS_CHART_COLORS.primary,
        },
      ],
    }),
  )

  async function loadRecentInstances() {
    const requestId = ++recentRunsRequestId
    const tenantId = tenant.tenantId
    recentRunsLoading.value = true
    recentRunsFailed.value = false
    recentInstances.value = []
    try {
      const result = await jobApi.listInstances({
        tenantId,
        page: 1,
        pageSize: recentRunLimit.value,
      })
      if (requestId !== recentRunsRequestId || tenantId !== tenant.tenantId) return
      recentInstances.value = result.records
    } catch {
      if (requestId !== recentRunsRequestId || tenantId !== tenant.tenantId) return
      recentInstances.value = []
      recentRunsFailed.value = true
      ElMessage.error(t('opsExtraPanel.recentRunsLoadFailed'))
    } finally {
      if (requestId === recentRunsRequestId) recentRunsLoading.value = false
    }
  }

  function goToInstances() {
    void router.push('/monitor/job-instances')
  }

  function asRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  }
  function asArray<T>(value: unknown): T[] {
    return Array.isArray(value) ? (value as T[]) : []
  }

  watch([() => tenant.tenantId, recentRunLimit], () => void loadRecentInstances(), {
    immediate: true,
  })

  onMounted(() => {
    if (!props.slaReport && !props.tenantUsage) emit('loadExtra')
  })
</script>

<style scoped>
  .extra-panel-card {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
  }

  .extra-panel-card :deep(.el-card__body) {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    padding: 0;
  }

  .extra-panels {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    /* 行高严格绑定视口高度，彻底切断 ECharts autoresize 引起的高度正反馈无限增长 */
    grid-auto-rows: clamp(270px, calc(45dvh - 86px), 420px);
    gap: clamp(12px, 1.5dvh, 18px);
  }
  .extra-block {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    padding: clamp(12px, 1.6dvh, 18px) clamp(14px, 1.35vw, 22px);
  }
  .extra-title {
    flex: 0 0 auto;
    margin: 0;
    font-size: var(--ui-font-base);
    font-weight: 650;
    color: var(--color-text-primary);
  }
  .extra-subtitle {
    flex: 0 0 auto;
    margin: 2px 0 0;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }
  /* 图表舞台脱离文档流承载 canvas，防止 ECharts ResizeObserver 反向撑高父容器 */
  .extra-chart-stage {
    position: relative;
    flex: 1 1 0%;
    min-height: 0;
    width: 100%;
    margin-top: 6px;
    overflow: hidden;
  }
  .extra-chart-stage > .chart,
  .extra-chart-stage > .chart--gauge {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .extra-chart-stage :deep(.empty-state) {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .recent-run-toolbar {
    flex: 0 0 auto;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-sm);
  }
  .recent-run-footer {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    padding-top: 6px;
  }
  .recent-run-limit {
    width: 80px;
    flex: 0 0 auto;
  }
  .chart-loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm);
  }
  @media (max-width: 900px) {
    .extra-panels {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: 270px;
    }
  }
  @media (max-width: 560px) {
    .recent-run-toolbar {
      align-items: flex-start;
    }
  }
</style>
