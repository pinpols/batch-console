<template>
  <PageContainer>
    <!-- 照设计 #alerts:三分组 tab + 告警卡片流(proto dump: docs/redesign/proto-alerts.html) -->
    <!-- 页头只留动作钮;日期范围下移到筛选行(用户反馈:右上一排挤压溢出) -->
    <!-- 告警路由页为预留配置、当前不生效，不再从告警页提供入口（路由保留，供审计查看历史记录） -->
    <PageHeader :title="t('alertList.pageTitle')" :description="t('alertList.pageDescription')" />

    <div class="workspace-card">
      <div class="workspace-card__body">
        <TraceReturnBar />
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
            :title="t('alertList.loadFailed')"
            type="error"
            :closable="false"
            show-icon
          />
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
                    <span class="al-card__fact-val">{{ fmtTodayOrDatetime(row.lastSeenAt) }}</span>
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
                  </div>

                  <div
                    v-if="row.status === 'OPEN' || row.status === 'ACKED'"
                    class="al-card__actions"
                  >
                    <template v-if="row.status === 'OPEN'">
                      <button
                        type="button"
                        class="al-op al-op--danger"
                        :disabled="!canMutateConfig || actingId === row.id"
                        @click="doClose(row)"
                      >
                        <CircleX :size="13" aria-hidden="true" />
                        {{ t('alertList.actionClose') }}
                      </button>
                      <button
                        type="button"
                        class="al-op al-op--silence"
                        :disabled="!canMutateConfig || actingId === row.id"
                        @click="doSilence(row)"
                      >
                        <BellOff :size="13" aria-hidden="true" />
                        {{ t('alertList.actionSilence24') }}
                      </button>
                      <button
                        type="button"
                        class="al-op al-op--ack"
                        :disabled="!canMutateConfig || actingId === row.id"
                        @click="doAck(row)"
                      >
                        <CircleCheck :size="13" aria-hidden="true" />
                        {{ t('alertList.actionAck') }}
                      </button>
                    </template>
                    <template v-else-if="row.status === 'ACKED'">
                      <span class="al-acked">&#10003; {{ t('alertList.ackedBadge') }}</span>
                      <button
                        type="button"
                        class="al-op al-op--danger"
                        :disabled="!canMutateConfig || actingId === row.id"
                        @click="doClose(row)"
                      >
                        <CircleX :size="13" aria-hidden="true" />
                        {{ t('alertList.actionClose') }}
                      </button>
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
                <el-button plain @click="reset">{{ t('common.reset') }}</el-button>
              </template>
            </EmptyState>
          </div>

          <TablePagerBar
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
  import { usePermission } from '@/composables/usePermission'
  import PageContainer from '@/components/common/PageContainer.vue'
  import TraceReturnBar from '@/components/common/TraceReturnBar.vue'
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
  import { BellOff, ChevronDown, CircleCheck, CircleX } from '@lucide/vue'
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
  const readScope = useTenantRequestScope()
  const countScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  // VIEWER 角色看不到/点不动破坏性按钮:ack/silence/close 都属于"会改告警状态"的 mutation,
  // 旧版只是 v-if 隐藏顶部 Create 类按钮,行内 ack/silence/close 没 gate,VIEWER 点了才弹 403,
  // bad surprise。这里复用 canMutateConfig 灰显 + tooltip。
  const { canMutateConfig } = usePermission()
  const loading = ref(false)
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
  const rows = ref<ConsoleAlertEventResponse[]>([])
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
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(15)
  const actingId = ref<number | null>(null)
  const timeRange = ref<[string, string] | null>(null)
  const filters = reactive({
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
      page.value = 1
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

  const hasAlertFilters = computed(
    () =>
      !!(
        trimmedText(filters.severity) ||
        trimmedText(filters.alertType) ||
        trimmedText(filters.status) ||
        filters.traceId.trim() ||
        filters.startTime ||
        filters.endTime
      ),
  )

  const alertFilteredEmptyText = computed(() =>
    filters.traceId.trim() ? t('alertList.emptyTrace') : t('alertList.emptyFiltered'),
  )

  const alertEmptyDescription = computed(() =>
    hasAlertFilters.value ? alertFilteredEmptyText.value : t('alertList.emptyDescription'),
  )

  function captureAlertAction(row: ConsoleAlertEventResponse) {
    const scope = actionScope.begin()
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
    page.value = 1
    void load()
  }

  /** 严重度 → 设计卡片配色(左条/图标块/pill) */
  function sevMeta(sev: string | null | undefined) {
    const severityText = String(sev ?? '')
    const s = severityText.toUpperCase()
    if (s === 'CRITICAL' || s === 'ERROR' || s === 'P0')
      return {
        color: 'var(--color-danger)',
        soft: 'color-mix(in srgb, var(--color-danger) 12%, transparent)',
      }
    if (s === 'WARN' || s === 'WARNING' || s === 'P1')
      return {
        color: 'var(--color-warning)',
        soft: 'color-mix(in srgb, var(--color-warning) 12%, transparent)',
      }
    // INFO/未知级别：中性灰标签使用微凹浅底，在浅/深白卡片上均保持清晰轮廓
    return {
      color: 'var(--color-text-secondary)',
      soft: 'var(--color-bg-subtle)',
    }
  }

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
    page.value = 1
    void load()
  }

  const loadError = ref<unknown>(null)
  // 服务端分页 + 服务端筛选:severity/status/alertType/traceId/时间范围全部传后端
  // (BE 2026-06-21 契约对齐,status 传真值 OPEN/ACKED/SUPPRESSED/CLOSED,时间走 last_seen_at),
  // 不再做 acknowledged 映射与"当前页局部过滤"。
  async function load(refreshCounts = false) {
    const scope = readScope.begin()
    if (!scope.tenantId) return
    const query = { ...filters, tenantId: scope.tenantId }
    loading.value = true
    loadError.value = null
    try {
      const resp = await queryAlertsPage(scope.tenantId, page.value, pageSize.value, {
        severity: (query.severity ?? '').trim() || undefined,
        status: (query.status ?? '').trim() || undefined,
        alertType: (query.alertType ?? '').trim() || undefined,
        traceId: (query.traceId ?? '').trim() || undefined,
        startDate: query.startTime || undefined,
        endDate: query.endTime || undefined,
      })
      if (!readScope.isCurrent(scope)) return
      rows.value = (resp.items ?? []) as ConsoleAlertEventResponse[]
      total.value = Number(resp.total ?? rows.value.length)
      // 维护 union 供 alertType 候选,限制最近 5 页 ≈ 1000 行避免膨胀
      const cap = pageSize.value * 5
      allRows.value = [...allRows.value, ...rows.value].slice(-cap)
      void loadGroupCounts(refreshCounts)
      live.markRefreshed()
    } catch (err) {
      if (readScope.isCurrent(scope)) loadError.value = err
      throw err
    } finally {
      if (readScope.isCurrent(scope)) loading.value = false
    }
  }

  // 翻页 / 改 pageSize 都触发 BE 重拉(替代旧的纯前端 slice)
  watch([page, pageSize], () => {
    void load()
  })

  function search() {
    return runSearch(async () => {
      // traceId 是全局唯一键,搜它时清掉时间范围(默认 today preset),否则别的业务日的告警搜不到。
      if (filters.traceId?.trim()) {
        timeRange.value = null
        filters.startTime = ''
        filters.endTime = ''
      }
      page.value = 1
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
      page.value = 1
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
      if (context.isCurrentTarget()) actingId.value = null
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
      if (context.isCurrentTarget()) actingId.value = null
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
      if (context.isCurrentTarget()) actingId.value = null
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
    page.value = 1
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
      page.value = 1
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

<style scoped>
  /* 筛选区宽度由 ListPageQueryBar 流体 token 统一管理 */

  .al-saved :deep(.el-button) {
    min-width: auto;
  }

  /* 参考移动端 MAlerts 卡片规范：标题+徽章顶行、副标题、内嵌灰底 2×2 元信息格、底栏胶囊操作 */
  .al-list {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
    padding: 4px 2px 8px;
    min-height: 120px;
    align-items: stretch;
    align-content: start;
  }

  @media (min-width: 720px) {
    .al-list {
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: 10px 12px;
      max-height: clamp(260px, calc(100dvh - 252px), 680px);
      overflow-y: auto;
    }

    .al-list > :deep(.empty-state) {
      grid-column: 1 / -1;
    }
  }

  .al-card {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 9px 12px 9px 14px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-card);
    min-width: 0;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .al-card::before {
    content: '';
    position: absolute;
    left: 0;
    top: 10px;
    bottom: 10px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--al-sev-color, var(--color-border));
  }

  .al-card--stacked {
    box-shadow:
      var(--shadow-card),
      0 5px 0 -2px var(--color-bg-card),
      0 5px 0 -1px var(--color-border-light),
      0 10px 0 -4px var(--color-bg-card),
      0 10px 0 -3px var(--color-border-light);
  }

  .al-card:hover {
    border-color: color-mix(
      in srgb,
      var(--color-border-strong, var(--color-border)) 70%,
      var(--color-primary) 30%
    );
  }

  .al-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }

  .al-card__head-right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .al-card__title {
    flex: 1;
    min-width: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .al-card__sev {
    flex-shrink: 0;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    line-height: 1.35;
  }

  .al-card__sub {
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.35;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .al-card__facts {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 8px;
    font-size: 11.5px;
    line-height: 1.45;
  }

  .al-card__fact {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    min-width: 0;
  }

  .al-card__fact-key {
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .al-card__fact-val {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
    font-weight: 500;
    white-space: nowrap;
  }

  .al-card__fact-sep {
    width: 1px;
    height: 10px;
    background: var(--color-border);
    flex-shrink: 0;
  }

  .al-card__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 10px;
    margin-top: auto;
    padding-top: 7px;
    border-top: 1px solid color-mix(in srgb, var(--color-border-light) 75%, transparent);
  }

  .al-card__links {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
  }

  .al-card__links:empty {
    display: none;
  }

  .al-card__pill-link {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    color: var(--color-primary-text);
    font-size: 11.5px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .al-card__pill-link--mono {
    font-family: var(--font-mono);
  }

  .al-card__pill-link:hover {
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
  }

  .al-card__actions {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 6px;
    margin-left: auto;
  }

  /* 告警操作：图标 + 语义色。确认=主色、静默=警告色、关闭=危险色，浅底描边同色，悬停加深 */
  .al-op {
    --al-op-tone: var(--color-text-secondary);

    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--al-op-tone);
    cursor: pointer;
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, var(--al-op-tone) 30%, transparent);
    background: color-mix(in srgb, var(--al-op-tone) 8%, transparent);
    transition:
      background-color var(--motion-duration-sm, 0.15s) ease,
      border-color var(--motion-duration-sm, 0.15s) ease,
      transform 0.12s cubic-bezier(0.32, 0.72, 0, 1);
  }

  .al-op:hover:not(:disabled) {
    background: color-mix(in srgb, var(--al-op-tone) 16%, transparent);
    border-color: color-mix(in srgb, var(--al-op-tone) 55%, transparent);
  }

  .al-op:active:not(:disabled) {
    transform: scale(0.95);
  }

  .al-op:focus-visible {
    outline: 2px solid var(--al-op-tone);
    outline-offset: 2px;
  }

  .al-op:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .al-op--ack {
    --al-op-tone: var(--color-primary-text);
  }

  .al-op--silence {
    --al-op-tone: var(--color-warning-text);
  }

  .al-op--danger {
    --al-op-tone: var(--color-danger-text);
  }

  .al-acked {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: var(--font-size-xs);
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 10%, transparent);
  }

  .al-list > :deep(.empty-state) {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  /* 同类告警展开态：首卡与同组其余卡片统一高亮描边+浅蓝底+序号标注，跨行也能一眼识别归属 */
  .al-card--group-head {
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-primary) 58%, var(--color-border-light));
    box-shadow:
      0 0 0 2px color-mix(in srgb, var(--color-primary) 12%, transparent),
      var(--shadow-card);
  }

  .al-card--grouped {
    background: color-mix(in srgb, var(--color-primary) 4%, var(--color-bg-card));
    border-style: dashed;
    border-left-style: solid;
    border-color: color-mix(in srgb, var(--color-primary) 48%, var(--color-border-light));
    box-shadow:
      0 0 0 2px color-mix(in srgb, var(--color-primary) 8%, transparent),
      var(--shadow-card);
  }

  .al-group-index {
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    font-weight: 600;
  }

  .al-group-toggle {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 22px;
    padding: 0 8px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
    color: var(--color-primary-text);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color 0.14s ease,
      background-color 0.14s ease,
      transform 0.12s ease;
  }

  .al-group-toggle.is-open {
    background: var(--color-primary);
    border-color: var(--color-primary);
    color: var(--color-on-primary);
  }
  .al-group-toggle:hover {
    border-color: color-mix(in srgb, var(--color-primary) 48%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  }
  .al-group-toggle.is-open:hover {
    background: var(--button-primary-bg-hover);
    border-color: var(--button-primary-bg-hover);
  }
  .al-group-toggle:active {
    transform: scale(0.95);
  }
  .al-group-toggle__chev {
    transition: transform var(--motion-duration-md) var(--motion-ease-standard);
  }
  .al-group-toggle__chev.is-open {
    transform: rotate(180deg);
  }
  .al-group-toggle:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    .al-card,
    .al-card__pill-link,
    .al-op,
    .al-group-toggle,
    .al-group-toggle__chev {
      transition: none;
    }
    .al-op:active:not(:disabled),
    .al-group-toggle:active {
      transform: none;
    }
  }
</style>
