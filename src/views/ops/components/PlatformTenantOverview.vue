<template>
  <div class="platform-overview" data-testid="platform-tenant-overview">
    <DataState
      :loading="loading && !overview"
      :error="errorMessage"
      :has-data="Boolean(overview)"
      :empty-text="t('platformOverview.emptyDesc')"
      @retry="load"
    >
      <template v-if="overview">
        <!-- 顶部 4 张全平台汇总 KPI 卡（与今日运行卡片保持同一克制视觉语言） -->
        <div class="po-kpis">
          <button
            type="button"
            class="po-kpi"
            :class="{ 'is-active': healthFilter === 'CRITICAL' }"
            @click="toggleHealthFilter(overview.criticalTenants > 0 ? 'CRITICAL' : 'ALL')"
          >
            <div class="po-kpi__head">
              <span class="po-kpi__label">{{ t('platformOverview.kpiTenants') }}</span>
              <Building2 :size="15" class="po-kpi__icon" aria-hidden="true" />
            </div>
            <div class="po-kpi__value">
              {{ overview.activeTenants }}
              <span class="po-kpi__unit">/ {{ overview.totalTenants }}</span>
            </div>
            <div class="po-kpi__sub">
              <span :class="{ 'is-danger-text': overview.criticalTenants > 0 }">
                {{ t('platformOverview.kpiCriticalCount', { n: overview.criticalTenants }) }}
              </span>
              ·
              <span :class="{ 'is-warning-text': overview.warningTenants > 0 }">
                {{ t('platformOverview.kpiWarningCount', { n: overview.warningTenants }) }}
              </span>
              ·
              <span>{{
                t('platformOverview.kpiHealthyCount', { n: overview.healthyTenants })
              }}</span>
            </div>
          </button>

          <button
            type="button"
            class="po-kpi"
            @click="toggleHealthFilter(overview.failedJobs > 0 ? 'CRITICAL' : 'ALL')"
          >
            <div class="po-kpi__head">
              <span class="po-kpi__label">{{ t('platformOverview.kpiTodayJobs') }}</span>
              <Activity :size="15" class="po-kpi__icon" aria-hidden="true" />
            </div>
            <div class="po-kpi__value">
              {{ overallCompletionRate }}%
              <span class="po-kpi__unit">
                ({{ overview.completedJobsToday }}/{{ overview.totalJobsToday }})
              </span>
            </div>
            <div class="po-kpi__sub">
              <span>{{ t('platformOverview.kpiRunning', { n: overview.runningJobs }) }}</span>
              ·
              <span :class="{ 'is-danger-text': overview.failedJobs > 0 }">
                {{ t('platformOverview.kpiFailed', { n: overview.failedJobs }) }}
              </span>
            </div>
          </button>

          <button
            type="button"
            class="po-kpi"
            :class="{ 'is-active': healthFilter === 'WARNING' }"
            @click="
              toggleHealthFilter(
                overview.criticalAlerts > 0 || overview.slaBreaches > 0 ? 'CRITICAL' : 'WARNING',
              )
            "
          >
            <div class="po-kpi__head">
              <span class="po-kpi__label">{{ t('platformOverview.kpiAlertsSla') }}</span>
              <BellRing :size="15" class="po-kpi__icon" aria-hidden="true" />
            </div>
            <div class="po-kpi__value">
              {{ overview.openAlerts }}
              <span v-if="overview.slaBreaches > 0" class="po-kpi__unit is-danger-text">
                · {{ t('platformOverview.kpiSlaShort', { n: overview.slaBreaches }) }}
              </span>
            </div>
            <div class="po-kpi__sub">
              <span :class="{ 'is-danger-text': overview.criticalAlerts > 0 }">
                {{ t('platformOverview.kpiCriticalAlerts', { n: overview.criticalAlerts }) }}
              </span>
              ·
              <span>{{ t('platformOverview.kpiSlaBreaches', { n: overview.slaBreaches }) }}</span>
            </div>
          </button>

          <button type="button" class="po-kpi" @click="goWorkers">
            <div class="po-kpi__head">
              <span class="po-kpi__label">{{ t('platformOverview.kpiApprovalsWorkers') }}</span>
              <Server :size="15" class="po-kpi__icon" aria-hidden="true" />
            </div>
            <div class="po-kpi__value">
              {{ overview.pendingApprovals }}
              <span class="po-kpi__unit">{{ t('platformOverview.kpiPendingUnit') }}</span>
            </div>
            <div class="po-kpi__sub">
              <span>{{
                t('platformOverview.kpiOnlineWorkers', { n: overview.onlineWorkers })
              }}</span>
              <template v-if="overview.offlineWorkers > 0">
                ·
                <span class="is-danger-text">
                  {{ t('platformOverview.kpiOfflineWorkers', { n: overview.offlineWorkers }) }}
                </span>
              </template>
            </div>
          </button>
        </div>

        <!-- 双列 ECharts 交互图表区：左健康分布环图联动筛选，右各租户作业进度横条图支持按色段直达 -->
        <div v-if="overview.tenants.length > 0" class="po-charts">
          <section class="po-chart-card">
            <header class="po-chart-card__head">
              <div>
                <h3 class="po-chart-card__title">{{ t('platformOverview.chartHealthTitle') }}</h3>
                <p class="po-chart-card__hint">{{ t('platformOverview.chartHealthHint') }}</p>
              </div>
              <el-tag
                v-if="healthFilter !== 'ALL'"
                size="small"
                closable
                @close="healthFilter = 'ALL'"
              >
                {{ healthLevelLabel(healthFilter) }}
              </el-tag>
            </header>
            <div class="po-chart-card__canvas">
              <VChart
                :option="donutOption"
                :theme="chartTheme"
                autoresize
                class="po-chart-canvas"
                @click="onDonutClick"
              />
            </div>
          </section>

          <section class="po-chart-card">
            <header class="po-chart-card__head">
              <div>
                <h3 class="po-chart-card__title">{{ t('platformOverview.chartJobsTitle') }}</h3>
                <p class="po-chart-card__hint">{{ t('platformOverview.chartJobsHint') }}</p>
              </div>
            </header>
            <div class="po-chart-card__canvas">
              <VChart
                :option="barChartData.option"
                :theme="chartTheme"
                autoresize
                class="po-chart-canvas"
                @click="onJobsBarClick"
              />
            </div>
          </section>
        </div>

        <!-- 全租户健康度排行表：克制标题 + 按需筛选胶囊 + 柔和搜索框 + 管理租户链接（去嵌套 Tab 噪音） -->
        <section class="po-table-card">
          <div class="po-table-card__bar">
            <div class="po-table-card__left">
              <h3 class="po-table-card__title">{{ t('platformOverview.tableTitle') }}</h3>
              <span class="po-table-card__count">
                {{ filteredTenants.length }} / {{ overview.totalTenants }}
              </span>
              <el-tag
                v-if="healthFilter !== 'ALL'"
                size="small"
                closable
                round
                @close="healthFilter = 'ALL'"
              >
                {{ healthLevelLabel(healthFilter) }}
              </el-tag>
            </div>
            <div class="po-table-card__tools">
              <el-input
                v-model="keyword"
                clearable
                size="small"
                class="po-search"
                :prefix-icon="Search"
                :placeholder="t('platformOverview.searchPlaceholder')"
              />
              <JumpLinkChip v-if="canManageTenants" to="/system/tenants">
                {{ t('platformOverview.btnManageTenants') }}
              </JumpLinkChip>
            </div>
          </div>

          <EmptyState
            v-if="overview.tenants.length === 0"
            :title="t('platformOverview.emptyTitle')"
            :description="t('platformOverview.emptyDesc')"
          >
            <el-button
              v-if="canManageTenants"
              type="primary"
              :icon="Plus"
              @click="goTenantManagement"
            >
              {{ t('platformOverview.btnCreateFirstTenant') }}
            </el-button>
          </EmptyState>

          <el-table
            v-else
            :data="pagedTableRows"
            class="console-table po-table"
            size="small"
            :row-class-name="rowClassName"
            :empty-text="t('platformOverview.emptyFiltered')"
            @row-click="onRowClick"
          >
            <el-table-column :label="t('platformOverview.colTenant')" min-width="220">
              <template #default="{ row }">
                <div v-if="!row.__placeholder" class="po-tenant-cell">
                  <span class="po-tenant-cell__name">{{ row.tenantName }}</span>
                  <span class="po-tenant-cell__code">{{ row.tenantId }}</span>
                  <span v-if="row.tenantId === tenant.tenantId" class="po-current-dot">
                    {{ t('platformOverview.currentBadge') }}
                  </span>
                </div>
                <span v-else class="po-placeholder-cell" aria-hidden="true">&nbsp;</span>
              </template>
            </el-table-column>

            <el-table-column :label="t('platformOverview.colHealth')" width="116">
              <template #default="{ row }">
                <span
                  v-if="!row.__placeholder"
                  class="po-health-badge"
                  :class="`is-${row.healthLevel.toLowerCase()}`"
                >
                  <i class="po-health-badge__dot" aria-hidden="true" />
                  <span>{{ healthLevelLabel(row.healthLevel) }}</span>
                </span>
              </template>
            </el-table-column>

            <el-table-column
              v-if="!isCompact"
              :label="t('platformOverview.colBizDate')"
              width="120"
            >
              <template #default="{ row }">
                <span v-if="!row.__placeholder" class="po-mono po-muted">
                  {{ row.activeBizDate || '—' }}
                </span>
              </template>
            </el-table-column>

            <el-table-column :label="t('platformOverview.colProgress')" min-width="170">
              <template #default="{ row }">
                <template v-if="!row.__placeholder">
                  <div
                    v-if="row.status === 'ACTIVE' && row.bizDateTotalJobs > 0"
                    class="po-progress-cell"
                  >
                    <div class="po-progress-track" aria-hidden="true">
                      <div
                        class="po-progress-fill"
                        :class="`is-${row.healthLevel.toLowerCase()}`"
                        :style="{ width: `${row.completionRate}%` }"
                      />
                    </div>
                    <span class="po-mono po-progress-text">
                      {{ row.completedJobs }}/{{ row.bizDateTotalJobs }}
                    </span>
                  </div>
                  <span
                    v-else-if="
                      row.status === 'ACTIVE' &&
                      (row.failedJobs > 0 || row.runningJobs > 0 || row.completedJobs > 0)
                    "
                    class="po-mono po-muted"
                  >
                    {{
                      t('platformOverview.adhocSummary', {
                        running: row.runningJobs ?? 0,
                        failed: row.failedJobs ?? 0,
                      })
                    }}
                  </span>
                  <span v-else-if="row.status === 'ACTIVE'" class="cell-empty">
                    {{ t('platformOverview.noJobsToday') }}
                  </span>
                  <span v-else class="cell-empty">—</span>
                </template>
              </template>
            </el-table-column>

            <el-table-column :label="t('platformOverview.colFailedSla')" width="144" align="right">
              <template #default="{ row }">
                <template v-if="!row.__placeholder">
                  <div v-if="row.failedJobs > 0 || row.slaBreaches > 0" class="po-metric-pair">
                    <button
                      v-if="row.failedJobs > 0"
                      type="button"
                      class="po-metric-pill is-danger"
                      :disabled="switchingTenantId === row.tenantId"
                      @click.stop="
                        drillIntoTenant(
                          row.tenantId,
                          row.tenantName,
                          '/monitor/job-instances?statuses=FAILED,PARTIAL_FAILED&range=all',
                        )
                      "
                    >
                      {{ row.failedJobs }}
                    </button>
                    <button
                      v-if="row.slaBreaches > 0"
                      type="button"
                      class="po-metric-pill is-warning"
                      :disabled="switchingTenantId === row.tenantId"
                      @click.stop="
                        drillIntoTenant(
                          row.tenantId,
                          row.tenantName,
                          '/monitor/job-instances?slaBreached=1&range=all',
                        )
                      "
                    >
                      SLA {{ row.slaBreaches }}
                    </button>
                  </div>
                  <span v-else class="po-zero-val">0</span>
                </template>
              </template>
            </el-table-column>

            <el-table-column :label="t('platformOverview.colAlerts')" width="108" align="right">
              <template #default="{ row }">
                <template v-if="!row.__placeholder">
                  <button
                    v-if="row.openAlerts > 0"
                    type="button"
                    class="po-metric-pill"
                    :class="row.criticalAlerts > 0 ? 'is-danger' : 'is-warning'"
                    :disabled="switchingTenantId === row.tenantId"
                    @click.stop="
                      drillIntoTenant(
                        row.tenantId,
                        row.tenantName,
                        '/observability/alerts?status=OPEN',
                      )
                    "
                  >
                    {{ row.openAlerts }}
                  </button>
                  <span v-else class="po-zero-val">0</span>
                </template>
              </template>
            </el-table-column>

            <el-table-column :label="t('platformOverview.colApprovals')" width="116" align="right">
              <template #default="{ row }">
                <div v-if="!row.__placeholder" class="po-approvals-cell">
                  <button
                    v-if="row.pendingApprovals > 0"
                    type="button"
                    class="po-metric-pill is-primary"
                    :disabled="switchingTenantId === row.tenantId"
                    @click.stop="
                      drillIntoTenant(row.tenantId, row.tenantName, '/approvals?status=PENDING')
                    "
                  >
                    {{ row.pendingApprovals }}
                  </button>
                  <span v-else class="po-zero-val">0</span>
                  <ChevronRight
                    v-if="row.status === 'ACTIVE'"
                    :size="14"
                    class="po-row-chevron"
                    aria-hidden="true"
                  />
                </div>
              </template>
            </el-table-column>
          </el-table>
          <div v-if="overview.tenants.length > 0" class="po-table-pager">
            <TablePagerBar
              v-model:page="pageNo"
              v-model:page-size="pageSize"
              :total="filteredTenants.length"
              @update:page-size="pageNo = 1"
            />
          </div>
        </section>
      </template>
    </DataState>
  </div>
</template>

<script setup lang="ts">
  import '@/charts/echarts'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import VChart from 'vue-echarts'
  import { Activity, BellRing, Building2, ChevronRight, Plus, Search, Server } from '@lucide/vue'
  import {
    getPlatformOverview,
    type ConsolePlatformOverviewResponse,
    type ConsolePlatformOverviewTenantItem,
  } from '@/api/ops'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { useChartTheme } from '@/composables/useChartTheme'
  import { useResponsive } from '@/composables/useResponsive'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import {
    buildPlatformHealthDonutOption,
    buildPlatformTenantJobsBarOption,
    type PlatformChartColors,
  } from './platformTenantOverviewCharts'

  type HealthFilter = 'ALL' | 'CRITICAL' | 'WARNING' | 'HEALTHY'
  type PlatformTableRow =
    | (ConsolePlatformOverviewTenantItem & { __placeholder?: false })
    | { tenantId: string; __placeholder: true }

  const emit = defineEmits<{
    enterTenantDaily: [tenantId: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { switchTenant } = useTenantSwitch()
  const { chartTheme, chartPalette, isDark } = useChartTheme()
  const { isCompact } = useResponsive()

  const loading = ref(false)
  const errorMessage = ref('')
  const overview = ref<ConsolePlatformOverviewResponse | null>(null)
  const healthFilter = ref<HealthFilter>('ALL')
  const keyword = ref('')
  const pageNo = ref(1)
  const pageSize = ref(15)
  const switchingTenantId = ref<string | null>(null)

  const canManageTenants = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))

  const overallCompletionRate = computed(() => {
    const o = overview.value
    if (!o || o.totalJobsToday <= 0) return 100
    return Math.min(100, Math.round((o.completedJobsToday * 100) / o.totalJobsToday))
  })

  const chartColors = computed<PlatformChartColors>(() => ({
    primary: chartPalette.value.primary,
    success: chartPalette.value.success,
    warning: chartPalette.value.warning,
    danger: chartPalette.value.danger,
    muted: chartPalette.value.neutral,
    textPrimary: isDark.value ? '#e6edf7' : '#1f2937',
    textSecondary: isDark.value ? '#a7b5c7' : '#64748b',
    border: isDark.value ? '#2f3d50' : '#e2e8f0',
  }))

  const donutOption = computed(() =>
    overview.value ? buildPlatformHealthDonutOption(overview.value, chartColors.value, t) : {},
  )

  const barChartData = computed(() =>
    buildPlatformTenantJobsBarOption(overview.value?.tenants ?? [], chartColors.value, t),
  )

  const filteredTenants = computed(() => {
    const list = overview.value?.tenants ?? []
    const q = keyword.value.trim().toLowerCase()
    return list.filter((item) => {
      if (healthFilter.value !== 'ALL' && item.healthLevel !== healthFilter.value) return false
      if (!q) return true
      return item.tenantId.toLowerCase().includes(q) || item.tenantName.toLowerCase().includes(q)
    })
  })

  watch([healthFilter, keyword], () => {
    pageNo.value = 1
  })

  const pagedTableRows = computed<PlatformTableRow[]>(() => {
    const start = (pageNo.value - 1) * pageSize.value
    return filteredTenants.value.slice(start, start + pageSize.value)
  })

  function healthLevelLabel(level: string): string {
    if (level === 'CRITICAL') return t('platformOverview.healthCritical')
    if (level === 'WARNING') return t('platformOverview.healthWarning')
    if (level === 'HEALTHY') return t('platformOverview.healthHealthy')
    return t('platformOverview.statusInactive')
  }

  function rowClassName({ row }: { row: PlatformTableRow }): string {
    if (row.__placeholder) return 'po-table__row--placeholder'
    return row.status === 'ACTIVE' ? 'po-table__row--clickable' : ''
  }

  function onRowClick(row: PlatformTableRow) {
    if (row.__placeholder || row.status !== 'ACTIVE' || !row.tenantId) return
    void drillIntoTenant(row.tenantId, row.tenantName ?? row.tenantId, '/ops/summary?tab=daily')
  }

  function toggleHealthFilter(next: HealthFilter) {
    healthFilter.value = healthFilter.value === next ? 'ALL' : next
  }

  function onDonutClick(params: unknown) {
    const data = (params as { data?: { healthLevel?: string } | null } | null)?.data
    const level = data?.healthLevel
    if (level === 'CRITICAL' || level === 'WARNING' || level === 'HEALTHY') {
      toggleHealthFilter(level)
    }
  }

  function onJobsBarClick(params: unknown) {
    const ev = params as { dataIndex?: number; seriesId?: string } | null
    const idx = ev?.dataIndex
    if (typeof idx !== 'number') return
    const target = barChartData.value.plottedTenants[idx]
    if (!target) return
    if (ev?.seriesId === 'failed' && target.failedJobs > 0) {
      void drillIntoTenant(
        target.tenantId,
        target.tenantName,
        '/monitor/job-instances?statuses=FAILED,PARTIAL_FAILED&range=all',
      )
      return
    }
    if (ev?.seriesId === 'running' && target.runningJobs > 0) {
      void drillIntoTenant(
        target.tenantId,
        target.tenantName,
        '/monitor/job-instances?status=RUNNING&range=all',
      )
      return
    }
    void drillIntoTenant(target.tenantId, target.tenantName, '/ops/summary?tab=daily')
  }

  async function drillIntoTenant(tenantId: string, _tenantName: string, targetPath: string) {
    if (switchingTenantId.value) return
    switchingTenantId.value = tenantId
    try {
      if (tenant.tenantId !== tenantId) {
        const ok = await switchTenant(tenantId, { skipRouteAdjust: true })
        if (!ok) return
      }
      if (targetPath === '/ops/summary?tab=daily') {
        emit('enterTenantDaily', tenantId)
        return
      }
      await router.push(targetPath)
    } finally {
      switchingTenantId.value = null
    }
  }

  function goWorkers() {
    void router.push('/workers/management')
  }

  function goTenantManagement() {
    void router.push('/system/tenants')
  }

  async function load() {
    loading.value = true
    errorMessage.value = ''
    try {
      overview.value = await getPlatformOverview()
    } catch (err: unknown) {
      errorMessage.value = userErrorMessage(err)
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  defineExpose({ load, loading })
</script>

<style scoped src="./PlatformTenantOverview.css"></style>
