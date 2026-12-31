<template>
  <PageContainer>
    <!-- 照设计 #alerts:三分组 tab + 告警卡片流(proto dump: docs/redesign/proto-alerts.html) -->
    <!-- 页头只留动作钮;日期范围下移到筛选行(用户反馈:右上一排挤压溢出) -->
    <!-- 告警路由页为预留配置、当前不生效，不再从告警页提供入口（路由保留，供审计查看历史记录） -->
    <PageHeader :title="t('alertList.pageTitle')" :description="t('alertList.pageDescription')" />

    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div class="hub-tabs-shell__actions">
            <OpsListToolbar
              :status="live.status.value"
              :last-refreshed-at="live.lastRefreshedAt.value"
            />
            <SavedFiltersMenu
              class="al-saved"
              :sets="savedFilters.sets.value"
              :on-save="savedFilters.save"
              :on-apply="savedFilters.applySet"
              :on-remove="savedFilters.remove"
              :on-rename="savedFilters.rename"
              :on-export="savedFilters.exportSets"
              :on-import="savedFilters.importSets"
            />
            <ExportCenterLink
              report="alerts"
              :start-date="timeRange?.[0]"
              :end-date="timeRange?.[1]"
            />
          </div>
          <el-tabs v-model="groupSegmentValue" class="pill-tabs pill-tabs--nav-only">
            <el-tab-pane
              v-for="item in groupTabs"
              :key="item.key || 'ALL'"
              :name="item.key || 'ALL'"
            >
              <template #label>
                <span class="pill-tab-label">
                  <span>{{ item.label }}</span>
                  <span v-if="item.count !== null" class="pill-tab-count">{{ item.count }}</span>
                </span>
              </template>
            </el-tab-pane>
          </el-tabs>
        </div>

        <div class="workspace-card__panel">
          <ListPageQueryBar
            :filter-busy="queryActionBusy"
            :refresh-busy="loading"
            :disabled="loading"
            @search="search"
            @reset="reset"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('alertList.timeRangeLabel')">
              <DateRangePresetPicker
                v-model="timeRange"
                type="daterange"
                @update:model-value="onTimeChange"
              />
            </el-form-item>
            <el-form-item :label="t('alertList.severityLabel')">
              <MetaSelect
                class="query-w-140"
                v-model="filters.severity"
                :options="severityOptions"
                clearable
                enum-key="severity"
                :placeholder="t('alertList.severityPlaceholder')"
                @change="search"
              />
            </el-form-item>
            <el-form-item :label="t('alertList.typeLabel')">
              <MetaSelect
                class="query-w-160"
                v-model="filters.alertType"
                :options="alertTypeOptions.map((v) => ({ value: v, label: v }))"
                clearable
                filterable
                :placeholder="t('alertList.typePlaceholder')"
                @change="search"
              />
            </el-form-item>
            <el-form-item :label="t('alertList.traceLabel')">
              <TraceIdInput
                class="query-w-200"
                v-model="filters.traceId"
                :go-to="false"
                :placeholder="t('alertList.tracePlaceholder')"
              />
            </el-form-item>
          </ListPageQueryBar>

          <el-alert
            v-if="loadError"
            class="al-load-error"
            :title="t('alertList.loadFailed')"
            type="error"
            :closable="false"
            show-icon
          />
          <div class="workspace-stage alert-stage">
            <div v-loading="tableBlocking" class="al-list">
              <!-- 同页内同类告警合并：叠层展示最新一条，展开后同组其余卡片直接并入网格并顺延后续卡片 -->
              <template v-for="group in alertGroups" :key="group.key">
                <article
                  v-for="(row, rowIdx) in expandedGroups.has(group.key)
                    ? group.rows
                    : group.rows.slice(0, 1)"
                  :key="row.id"
                  class="al-card"
                  :class="{
                    'al-card--stacked':
                      rowIdx === 0 && group.rows.length > 1 && !expandedGroups.has(group.key),
                    'al-card--group-head':
                      rowIdx === 0 && group.rows.length > 1 && expandedGroups.has(group.key),
                    'al-card--grouped': rowIdx > 0,
                  }"
                  :style="{ '--al-sev-color': sevMeta(row.severity).color }"
                >
                  <div class="al-card__head">
                    <div class="al-card__title" :title="row.title">
                      {{ row.title }}
                    </div>
                    <div class="al-card__head-right">
                      <button
                        v-if="rowIdx === 0 && group.rows.length > 1"
                        type="button"
                        class="al-group-toggle"
                        :class="{ 'is-open': expandedGroups.has(group.key) }"
                        :aria-expanded="expandedGroups.has(group.key)"
                        @click="toggleGroup(group.key)"
                      >
                        <span>
                          {{
                            expandedGroups.has(group.key)
                              ? t('alertList.groupCollapse')
                              : t('alertList.groupMore', { count: group.rows.length - 1 })
                          }}
                        </span>
                        <ChevronDown
                          :size="13"
                          class="al-group-toggle__chev"
                          :class="{ 'is-open': expandedGroups.has(group.key) }"
                          aria-hidden="true"
                        />
                      </button>
                      <span v-else-if="rowIdx > 0" class="al-group-index">
                        {{ rowIdx + 1 }}/{{ group.rows.length }}
                      </span>
                      <span
                        class="al-card__sev"
                        :style="{
                          background: sevMeta(row.severity).soft,
                          color: sevMeta(row.severity).color,
                        }"
                      >
                        {{ sevLabel(row.severity) }}
                      </span>
                    </div>
                  </div>

                  <div class="al-card__sub">
                    {{ row.serviceName
                    }}<template v-if="row.alertType"> · {{ row.alertType }}</template>
                  </div>

                  <div class="al-card__facts">
                    <span class="al-card__fact">
                      <span class="al-card__fact-key">{{ t('common.status') }}</span>
                      <span class="al-card__fact-val">{{ statusLabel(row.status) }}</span>
                    </span>
                    <span class="al-card__fact-sep" aria-hidden="true" />
                    <span class="al-card__fact">
                      <span class="al-card__fact-key">{{ t('mobile.alerts.occurrences') }}</span>
                      <span class="al-card__fact-val">{{ row.occurrenceCount ?? 1 }}</span>
                    </span>
                    <span class="al-card__fact-sep" aria-hidden="true" />
                    <span class="al-card__fact">
                      <span class="al-card__fact-key">{{ t('mobile.alerts.lastSeen') }}</span>
                      <span class="al-card__fact-val">{{
                        fmtTodayOrDatetime(row.lastSeenAt)
                      }}</span>
                    </span>
                  </div>

                  <div
                    v-if="
                      alertResourceTargets.get(row.id) ||
                      row.traceId ||
                      row.status === 'OPEN' ||
                      row.status === 'ACKED'
                    "
                    class="al-card__foot"
                  >
                    <div class="al-card__links">
                      <router-link
                        v-if="alertResourceTargets.get(row.id)"
                        class="al-card__pill-link"
                        :to="alertResourceTargets.get(row.id)?.path ?? ''"
                      >
                        {{
                          alertResourceTargets.get(row.id)?.type === 'workflowRun'
                            ? t('alertList.viewWorkflowRun')
                            : t('alertList.viewJobRun')
                        }}
                      </router-link>
                      <router-link
                        v-if="row.traceId"
                        class="al-card__pill-link al-card__pill-link--mono"
                        :to="`/observability/trace?traceId=${row.traceId}`"
                      >
                        {{ row.traceId.slice(0, 12) }}…
                      </router-link>
                      <AiTroubleshootButton
                        v-if="row.status === 'OPEN' || row.status === 'ACKED'"
                        variant="icon"
                        size="small"
                        :page-type="row.traceId ? 'trace' : undefined"
                        :label="row.alertType || row.serviceName || `#${row.id}`"
                        :prompt="
                          t('aiPanel.promptAlert', {
                            type: row.alertType || row.serviceName || `#${row.id}`,
                            trace: row.traceId || '—',
                          })
                        "
                        :target-route="
                          alertResourceTargets.get(row.id)?.path ||
                          (row.traceId
                            ? `/observability/trace?traceId=${encodeURIComponent(row.traceId)}`
                            : undefined)
                        "
                      />
                    </div>

                    <div
                      v-if="row.status === 'OPEN' || row.status === 'ACKED'"
                      class="al-card__actions"
                    >
                      <template v-if="row.status === 'OPEN'">
                        <el-tooltip
                          :content="t('alertList.actionClose')"
                          placement="top"
                          :show-after="150"
                          :trigger-keys="[]"
                        >
                          <button
                            type="button"
                            class="al-op al-op--icon al-op--danger"
                            :aria-label="t('alertList.actionClose')"
                            :disabled="!canMutateConfig || writesFrozen || actingId === row.id"
                            @click="doClose(row)"
                          >
                            <CircleX :size="14" aria-hidden="true" />
                            <span class="sr-only">{{ t('alertList.actionClose') }}</span>
                          </button>
                        </el-tooltip>
                        <el-tooltip
                          :content="t('alertList.actionSilence24')"
                          placement="top"
                          :show-after="150"
                          :trigger-keys="[]"
                        >
                          <button
                            type="button"
                            class="al-op al-op--icon al-op--silence"
                            :aria-label="t('alertList.actionSilence24')"
                            :disabled="!canMutateConfig || writesFrozen || actingId === row.id"
                            @click="doSilence(row)"
                          >
                            <BellOff :size="14" aria-hidden="true" />
                            <span class="sr-only">{{ t('alertList.actionSilence24') }}</span>
                          </button>
                        </el-tooltip>
                        <el-tooltip
                          :content="t('alertList.actionAck')"
                          placement="top"
                          :show-after="150"
                          :trigger-keys="[]"
                        >
                          <button
                            type="button"
                            class="al-op al-op--icon al-op--ack"
                            :aria-label="t('alertList.actionAck')"
                            :disabled="!canMutateConfig || writesFrozen || actingId === row.id"
                            @click="doAck(row)"
                          >
                            <CircleCheck :size="14" aria-hidden="true" />
                            <span class="sr-only">{{ t('alertList.actionAck') }}</span>
                          </button>
                        </el-tooltip>
                      </template>
                      <template v-else-if="row.status === 'ACKED'">
                        <span class="al-acked">&#10003; {{ t('alertList.ackedBadge') }}</span>
                        <el-tooltip
                          :content="t('alertList.actionClose')"
                          placement="top"
                          :show-after="150"
                          :trigger-keys="[]"
                        >
                          <button
                            type="button"
                            class="al-op al-op--icon al-op--danger"
                            :aria-label="t('alertList.actionClose')"
                            :disabled="!canMutateConfig || writesFrozen || actingId === row.id"
                            @click="doClose(row)"
                          >
                            <CircleX :size="14" aria-hidden="true" />
                            <span class="sr-only">{{ t('alertList.actionClose') }}</span>
                          </button>
                        </el-tooltip>
                      </template>
                    </div>
                  </div>
                </article>
              </template>

              <EmptyState
                v-if="!tableBlocking && !loadError && rows.length === 0"
                :variant="hasAlertFilters ? 'filter-empty' : 'empty'"
                :title="hasAlertFilters ? t('empty.filterTitle') : t('alertList.emptyGroup')"
                :description="alertEmptyDescription"
              >
                <template v-if="hasAlertFilters" #action>
                  <el-button plain :icon="RotateCcw" @click="reset">{{
                    t('common.reset')
                  }}</el-button>
                </template>
              </EmptyState>
            </div>

            <TablePagerBar
              class="workspace-stage__pager alert-stage__pager"
              :page="page"
              :page-size="pageSize"
              :total="total"
              @update:page="
                (p) => {
                  page = p
                  void load()
                }
              "
              @update:page-size="
                (s) => {
                  pageSize = s
                  page = 1
                  void load()
                }
              "
            />
          </div>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { groupSimilarAlerts } from '@/utils/alertGrouping'
  import { computed, onActivated, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'

  const { t } = useI18n({ useScope: 'global' })
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { queryAlertsPage } from '@/api/alertsQuery'
  import { acknowledgeAlert, closeAlert, silenceAlert } from '@/api/alertsCommands'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePagedList } from '@/composables/usePagedList'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import AiTroubleshootButton from '@/components/ai/AiTroubleshootButton.vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import { alertSeverityMeta as sevMeta } from './alertSeverity'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SavedFiltersMenu from '@/components/table/SavedFiltersMenu.vue'
  import { useSavedFilters } from '@/composables/useSavedFilters'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import OpsListToolbar from '@/components/table/OpsListToolbar.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { BellOff, ChevronDown, CircleCheck, CircleX, RotateCcw } from '@lucide/vue'
  import { fmtTodayOrDatetime } from '@/utils/datetime'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import type { ConsoleAlertEventResponse } from '@/types/console-api'
  import { getAlertResourceTarget } from './alertResourceTarget'
  import { trimmedText } from '@/utils/trimmedText'

  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const countScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  // VIEWER 角色看不到/点不动破坏性按钮:ack/silence/close 都属于"会改告警状态"的 mutation,
  // 旧版只是 v-if 隐藏顶部 Create 类按钮,行内 ack/silence/close 没 gate,VIEWER 点了才弹 403,
  // bad surprise。这里复用 canMutateConfig 灰显 + tooltip。
  const { canMutateConfig } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  interface AlertQuery {
    tenantId: string
    severity: string
    alertType: string
    status: string
    traceId: string
    startTime: string
    endTime: string
  }
  const {
    loading,
    error: loadError,
    rows,
    total,
    pageNo: page,
    pageSize,
    setQuery,
    resetPage,
    load: loadPaged,
  } = usePagedList<ConsoleAlertEventResponse, AlertQuery>({
    initialQuery: {
      tenantId: tenant.tenantId,
      severity: '',
      alertType: '',
      status: 'OPEN',
      traceId: '',
      startTime: '',
      endTime: '',
    },
  })
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  // 所有已加载页的 union,用来派生 alertType select 候选;限制最大 5 页避免膨胀
  // (alertType 后端无枚举字典,只能从已加载数据归纳候选)
  const allRows = ref<ConsoleAlertEventResponse[]>([])
  const alertGroups = computed(() => groupSimilarAlerts(rows.value))
  const expandedGroups = ref(new Set<string>())
  function toggleGroup(key: string) {
    const next = new Set(expandedGroups.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    expandedGroups.value = next
  }
  const alertResourceTargets = computed(() => {
    const resourceTargetEntries = rows.value.map(
      (row) => [row.id, getAlertResourceTarget(row.detailJson)] as const,
    )
    return new Map(resourceTargetEntries)
  })
  const actingId = ref<number | null>(null)
  const timeRange = ref<[string, string] | null>(null)
  const filters = reactive<AlertQuery>({
    tenantId: tenant.tenantId,
    severity: '',
    alertType: '',
    // 设计 #alerts 默认分组=「未处理」;深链 ?status= 预填仍会覆盖(见下方 route.query 块)
    status: 'OPEN',
    traceId: '',
    startTime: '',
    endTime: '',
  })

  const savedFilters = useSavedFilters({
    pageKey: 'alerts',
    userId: () => auth.userInfo?.userId,
    tenantId: () => tenant.tenantId,
    getCurrent: () => ({
      severity: filters.severity,
      alertType: filters.alertType,
      status: filters.status,
      traceId: filters.traceId,
      startTime: filters.startTime,
      endTime: filters.endTime,
    }),
    apply: (f) => {
      filters.severity = String(f.severity ?? '')
      filters.alertType = String(f.alertType ?? '')
      filters.status = String(f.status ?? '')
      filters.traceId = String(f.traceId ?? '')
      filters.startTime = String(f.startTime ?? '')
      filters.endTime = String(f.endTime ?? '')
      resetPage()
      void load()
    },
  })

  // severity / alertStatus 走后端 enum 字典(完整候选);进页面就有数据,不依赖列表先加载
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const severityOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'severity'))
  const statusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'alertStatus'))
  // alertType 后端没枚举字典(各租户业务自定),保持从已加载数据 unique 派生
  const alertTypeOptions = computed(() => {
    const alertTypes = allRows.value.map((row) => row.alertType)
    const availableAlertTypes = alertTypes.filter((item): item is string => !!item)
    const uniqueAlertTypes = new Set(availableAlertTypes)
    return Array.from(uniqueAlertTypes)
  })

  const hasAlertFilters = computed(() => {
    const hasExplicitFilter = Boolean(
      trimmedText(filters.severity) ||
      trimmedText(filters.alertType) ||
      filters.traceId.trim() ||
      filters.startTime ||
      filters.endTime,
    )
    if (hasExplicitFilter) return true
    // 默认停在「未处理」分组时，若全部分组本身也为 0 条，属于租户暂无告警而非「筛选无结果」
    return Boolean(trimmedText(filters.status)) && (groupCounts[''] ?? 0) > 0
  })

  const alertFilteredEmptyText = computed(() =>
    filters.traceId.trim() ? t('alertList.emptyTrace') : t('alertList.emptyFiltered'),
  )

  const alertEmptyDescription = computed(() =>
    hasAlertFilters.value ? alertFilteredEmptyText.value : t('alertList.emptyDescription'),
  )

  function captureAlertAction(row: ConsoleAlertEventResponse) {
    // 按单条告警 ID 独立作用域，避免跨卡片点击互相作废导致在途按钮永久锁死
    const scope = actionScope.begin(String(row.id))
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentTarget = () =>
      actionScope.isCurrent(scope) &&
      (auth.userInfo?.username ?? auth.userInfo?.userId) === operator
    return {
      tenantId: scope.tenantId,
      operator,
      isCurrentTarget,
      isCurrent: () =>
        isCurrentTarget() && canMutateConfig.value && rows.value.some((item) => item.id === row.id),
    }
  }

  function actionBody(reason: string | undefined, context: ReturnType<typeof captureAlertAction>) {
    return { tenantId: context.tenantId, operatorId: context.operator, reason }
  }

  // ── 设计 #alerts:三分组 tab(未处理/已确认/全部)+ 真实计数 ──────────────
  const GROUP_TABS = [
    // 设计原型:「未处理」分组 pill 用琥珀(warning)点/描边,非 danger 红
    { key: '', tone: 'neutral', labelKey: 'alertList.tabAll' },
    { key: 'OPEN', tone: 'warning', labelKey: 'alertList.tabOpen' },
    { key: 'ACKED', tone: 'success', labelKey: 'alertList.tabAcked' },
  ] as const

  const groupCounts = reactive<Record<string, number | null>>({ OPEN: null, ACKED: null, '': null })
  let lastCountSig = ''
  async function loadGroupCounts(force = false) {
    const sig = JSON.stringify([
      tenant.tenantId,
      filters.severity,
      filters.alertType,
      filters.traceId,
      filters.startTime,
      filters.endTime,
    ])
    // 筛选未变时跳过计数；处理告警后与实时刷新需强制重算
    if (sig === lastCountSig && !force) return
    lastCountSig = sig
    const scope = countScope.begin()
    const query = { ...filters, tenantId: scope.tenantId }
    let failed = false
    await Promise.all(
      GROUP_TABS.map(async (g) => {
        try {
          const resp = await queryAlertsPage(query.tenantId, 1, 1, {
            severity: (query.severity ?? '').trim() || undefined,
            status: g.key || undefined,
            alertType: (query.alertType ?? '').trim() || undefined,
            traceId: (query.traceId ?? '').trim() || undefined,
            startDate: query.startTime || undefined,
            endDate: query.endTime || undefined,
          })
          if (countScope.isCurrent(scope)) groupCounts[g.key] = Number(resp.total ?? 0)
        } catch {
          if (countScope.isCurrent(scope)) {
            groupCounts[g.key] = null
            failed = true
          }
        }
      }),
    )
    if (failed && countScope.isCurrent(scope)) lastCountSig = ''
  }

  const groupTabs = computed(() =>
    GROUP_TABS.map((g) => ({
      key: g.key,
      tone: g.tone,
      label: t(g.labelKey),
      count: groupCounts[g.key],
      active: g.key ? filters.status === g.key : !filters.status,
    })),
  )

  // el-tabs 的 name 传空串会被 Element Plus 视为未命名，统一用 'ALL' 映射空状态
  const groupSegmentValue = computed({
    get: () => filters.status || 'ALL',
    set: (value: string) => pickGroup(value === 'ALL' ? '' : value),
  })

  function pickGroup(key: string) {
    filters.status = key
    resetPage()
    void load()
  }

  /** 严重度 → 设计卡片配色(左条/图标块/pill) */
  /** severity pill 文案:复用 enum.severity.* 字典(严重/警告/错误/提示),缺字典回退原值 */
  function sevLabel(sev: string | null | undefined): string {
    const severityText = String(sev ?? '')
    const s = severityText.toUpperCase()
    if (!s) return ''
    const key = `enum.severity.${s}`
    const v = t(key)
    return v && v !== key ? v : s
  }

  function statusLabel(status: string | null | undefined): string {
    const s = String(status ?? '').toUpperCase()
    if (!s) return '—'
    const key = `enum.alertStatus.${s}`
    const v = t(key)
    return v && v !== key ? v : s
  }

  function onTimeChange(val: [string, string] | null) {
    filters.startTime = val?.[0] ?? ''
    filters.endTime = val?.[1] ?? ''
    resetPage()
    void load()
  }

  // 服务端分页 + 服务端筛选:severity/status/alertType/traceId/时间范围全部传后端
  // (BE 2026-06-21 契约对齐,status 传真值 OPEN/ACKED/SUPPRESSED/CLOSED,时间走 last_seen_at),
  // 不再做 acknowledged 映射与"当前页局部过滤"。
  async function load(refreshCounts = false): Promise<boolean> {
    setQuery({ ...filters })
    return loadPaged(
      (ctx) =>
        queryAlertsPage(ctx.tenantId, ctx.pageNo, ctx.pageSize, {
          severity: (ctx.query.severity ?? '').trim() || undefined,
          status: (ctx.query.status ?? '').trim() || undefined,
          alertType: (ctx.query.alertType ?? '').trim() || undefined,
          traceId: (ctx.query.traceId ?? '').trim() || undefined,
          startDate: ctx.query.startTime || undefined,
          endDate: ctx.query.endTime || undefined,
        }),
      (resp) => {
        rows.value = (resp.items ?? []) as ConsoleAlertEventResponse[]
        total.value = Number(resp.total ?? rows.value.length)
        // 维护 union 供 alertType 候选,限制最近 5 页 ≈ 1000 行避免膨胀
        const cap = pageSize.value * 5
        allRows.value = [...allRows.value, ...rows.value].slice(-cap)
        void loadGroupCounts(refreshCounts)
        live.markRefreshed()
      },
    )
  }

  // 翻页 / 改 pageSize 由 TablePagerBar 的 @update:page / @update:page-size 显式触发 load()，
  // 不再叠加 watch([page, pageSize]) 避免单次翻页双发请求。

  function search() {
    return runSearch(async () => {
      // traceId 是全局唯一键,搜它时清掉时间范围(默认 today preset),否则别的业务日的告警搜不到。
      if (filters.traceId?.trim()) {
        timeRange.value = null
        filters.startTime = ''
        filters.endTime = ''
      }
      resetPage()
      await load()
    })
  }

  function reset() {
    return runReset(async () => {
      filters.tenantId = tenant.tenantId
      filters.severity = ''
      filters.alertType = ''
      filters.status = ''
      filters.traceId = ''
      filters.startTime = ''
      filters.endTime = ''
      timeRange.value = null
      resetPage()
      await load()
    })
  }

  async function doAck(row: ConsoleAlertEventResponse) {
    const context = captureAlertAction(row)
    const canAct = () =>
      context.isCurrent() &&
      ['OPEN'].includes(rows.value.find((item) => item.id === row.id)?.status ?? '')
    if (!canAct()) return
    try {
      // 确认与可选审计说明放在同一个框里
      const reason = await confirmDanger({
        verb: t('alertList.ackConfirmVerb'),
        target: t('alertList.confirmTarget', { title: row.title }),
        consequence: t('alertList.ackConfirmConsequence'),
        confirmButtonText: t('alertList.ackConfirmButton'),
        note: { placeholder: t('alertList.reasonPlaceholder') },
      })
      if (!canAct()) return
      actingId.value = row.id
      await acknowledgeAlert(row.id, actionBody(reason, context))
      if (!context.isCurrent()) return
      ElMessage.success(t('alertList.ackedToast'))
      await load(true)
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') {
        /* handled */
      }
    } finally {
      if (context.isCurrentTarget() && actingId.value === row.id) actingId.value = null
    }
  }

  async function doSilence(row: ConsoleAlertEventResponse) {
    const context = captureAlertAction(row)
    const canAct = () =>
      context.isCurrent() &&
      ['OPEN'].includes(rows.value.find((item) => item.id === row.id)?.status ?? '')
    if (!canAct()) return
    try {
      // 确认与可选审计说明放在同一个框里
      const reason = await confirmDanger({
        verb: t('alertList.silenceConfirmVerb'),
        target: t('alertList.confirmTarget', { title: row.title }),
        consequence: t('alertList.silenceConfirmConsequence'),
        confirmButtonText: t('alertList.silenceConfirmButton'),
        note: { placeholder: t('alertList.reasonPlaceholder') },
      })
      if (!canAct()) return
      actingId.value = row.id
      await silenceAlert(row.id, actionBody(reason, context))
      if (!context.isCurrent()) return
      ElMessage.success(t('alertList.silencedToast'))
      await load(true)
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') {
        /* handled */
      }
    } finally {
      if (context.isCurrentTarget() && actingId.value === row.id) actingId.value = null
    }
  }

  async function doClose(row: ConsoleAlertEventResponse) {
    const context = captureAlertAction(row)
    const canAct = () =>
      context.isCurrent() &&
      ['OPEN', 'ACKED'].includes(rows.value.find((item) => item.id === row.id)?.status ?? '')
    if (!canAct()) return
    try {
      // 确认与可选审计说明放在同一个框里
      const reason = await confirmDanger({
        verb: t('alertList.closeConfirmVerb'),
        target: t('alertList.confirmTarget', { title: row.title }),
        consequence: t('alertList.closeConfirmConsequence'),
        irreversible: true,
        confirmButtonText: t('alertList.closeConfirmButton'),
        note: { placeholder: t('alertList.reasonPlaceholder') },
      })
      if (!canAct()) return
      actingId.value = row.id
      await closeAlert(row.id, actionBody(reason, context))
      if (!context.isCurrent()) return
      ElMessage.success(t('alertList.closedToast'))
      await load(true)
    } catch (e) {
      if (e !== 'cancel' && e !== 'close') {
        /* handled */
      }
    } finally {
      if (context.isCurrentTarget() && actingId.value === row.id) actingId.value = null
    }
  }

  watch(timeRange, (value) => {
    filters.startTime = value?.[0] ?? ''
    filters.endTime = value?.[1] ?? ''
  })

  const live = useSseAutoReload({
    domain: 'alerts',
    reload: () => load(true),
    scope: () => tenant.tenantId,
  })

  {
    const q = route.query
    if (q.severity) filters.severity = String(q.severity)
    if (q.status) filters.status = String(q.status)
    else if (q.traceId) filters.status = ''
    if (q.traceId) filters.traceId = String(q.traceId)
    if (q.alertType) filters.alertType = String(q.alertType)
    if (q.page) {
      const p = Number(q.page)
      if (Number.isFinite(p) && p > 0) page.value = p
    }
    if (q.pageSize) {
      const ps = Number(q.pageSize)
      if (Number.isFinite(ps) && ps > 0) pageSize.value = ps
    }
  }

  // URL state:筛选 + 分页 round-trip
  function syncFiltersToUrl() {
    if (route.path && route.path !== '/observability/alerts') return
    const params: Record<string, string> = {}
    if (filters.severity) params.severity = filters.severity
    if (filters.status) params.status = filters.status
    if (filters.traceId) params.traceId = filters.traceId
    if (filters.alertType) params.alertType = filters.alertType
    if (page.value > 1) params.page = String(page.value)
    if (pageSize.value !== 15) params.pageSize = String(pageSize.value)
    if (typeof route.query.fromTrace === 'string' && route.query.fromTrace.trim()) {
      params.fromTrace = route.query.fromTrace.trim()
    }
    void router.replace({ query: params })
  }
  function syncTraceFromRoute() {
    if (route.path && route.path !== '/observability/alerts') return
    const nextTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    if (!nextTrace || nextTrace === filters.traceId) return
    filters.traceId = nextTrace
    if (!route.query.status) filters.status = ''
    resetPage()
    void load()
  }
  onActivated(syncTraceFromRoute)
  watch(() => [route.path, route.query.traceId], syncTraceFromRoute)
  watch(
    () => [
      filters.severity,
      filters.status,
      filters.traceId,
      filters.alertType,
      page.value,
      pageSize.value,
    ],
    syncFiltersToUrl,
  )

  watch(
    () => tenant.tenantId,
    () => {
      filters.tenantId = tenant.tenantId
      resetPage()
      rows.value = []
      allRows.value = []
      total.value = 0
      actingId.value = null
      loading.value = false
      loadError.value = null
      lastCountSig = ''
      for (const key of Object.keys(groupCounts)) groupCounts[key] = null
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
</script>

<style scoped src="./AlertList.css"></style>
