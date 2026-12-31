<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'trigger-embedded': embedded }">
    <div :class="embedded ? 'trigger-embedded__inner' : 'workspace-card'">
      <div :class="embedded ? 'trigger-embedded__body' : 'workspace-card__body'">
        <ProTable
          auto-fill-height
          :data="pagedRows"
          :loading="tableBlocking"
          :error="loadError"
          :empty-text="triggerDegraded ? t('triggerList.degradedEmpty') : undefined"
          :on-retry="load"
          :total="filteredTotal"
          v-model:page="page"
          v-model:page-size="pageSize"
          :has-active-filters="!!keyword"
          @reset="onReset"
          @change="() => {}"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              :show-refresh="!embedded"
              @search="onSearch"
              @reset="onReset"
              @refresh="() => runRefresh(load)"
            >
              <template v-if="tenant.tenantId" #leading>
                <div class="subview-leading trigger-inline-stats">
                  <span class="trigger-stat-pill is-running">
                    <span class="trigger-stat-dot" aria-hidden="true" />
                    {{ t('triggerList.activeCountLabel', { count: activeTenantCount }) }}
                  </span>
                  <span class="trigger-stat-pill is-paused">
                    <span class="trigger-stat-dot" aria-hidden="true" />
                    {{ t('triggerList.pausedCountLabel', { count: pausedTenantCount }) }}
                  </span>
                  <el-tooltip
                    :content="t('triggerList.pausedHint')"
                    placement="top"
                    :trigger-keys="[]"
                  >
                    <span
                      class="trigger-paused-hint-trigger"
                      role="note"
                      tabindex="0"
                      :aria-label="t('triggerList.pausedHint')"
                    >
                      <Info :size="14" aria-hidden="true" />
                    </span>
                  </el-tooltip>
                  <span class="subview-leading__sep" aria-hidden="true" />
                </div>
              </template>
              <el-form-item :label="t('triggerList.workflowCodeLabel')">
                <el-input
                  class="query-w-220"
                  v-model="kwDraft"
                  clearable
                  :placeholder="t('triggerList.workflowCodePlaceholder')"
                />
              </el-form-item>
              <template v-if="tenant.tenantId" #prepend>
                <el-button
                  plain
                  type="warning"
                  :icon="Pause"
                  :loading="tenantActionBusy"
                  :disabled="!canManageTenantTriggers || activeTenantCount === 0"
                  :title="canManageTenantTriggers ? undefined : t('common.permissionDenied')"
                  @click="doPauseTenant"
                >
                  {{ t('triggerList.pauseTenantButton') }}
                </el-button>
                <el-button
                  plain
                  type="primary"
                  :icon="Play"
                  :loading="tenantActionBusy"
                  :disabled="!canManageTenantTriggers || pausedTenantCount === 0"
                  :title="canManageTenantTriggers ? undefined : t('common.permissionDenied')"
                  @click="doResumeTenant"
                >
                  {{ t('triggerList.resumeTenantButton') }}
                </el-button>
                <span class="toolbar-divider toolbar-divider--inline" aria-hidden="true" />
              </template>
            </ListPageQueryBar>
          </template>
          <el-table-column
            prop="workflowCode"
            :label="t('triggerList.colWorkflowCode')"
            min-width="180"
          >
            <template #default="{ row }">
              <CopyableText
                v-if="row.workflowCode"
                :text="String(row.workflowCode)"
                :copy-on-click="false"
              >
                <router-link
                  class="cell-link"
                  :to="{
                    path: '/workflow/definitions',
                    query: { workflowCode: String(row.workflowCode) },
                  }"
                >
                  {{ row.workflowCode }}
                </router-link>
              </CopyableText>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="triggerStatus" :label="t('triggerList.colStatus')" width="132">
            <template #default="{ row }">
              <StatusTag
                v-if="row.triggerStatus || row.status"
                :value="String(row.triggerStatus ?? row.status ?? '')"
                category="trigger"
              />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('triggerList.colCron')" min-width="176">
            <template #default="{ row }">
              <div class="cell-inline-pair">
                <CopyableText
                  v-if="row.scheduleExpression"
                  :text="String(row.scheduleExpression)"
                  :copyable="false"
                >
                  <code class="cell-code">{{ row.scheduleExpression }}</code>
                </CopyableText>
                <span v-else class="cell-empty">—</span>
                <span v-if="row.scheduleType" class="cell-inline-pair__sub"
                  >· {{ resolveScheduleType(row.scheduleType) }}</span
                >
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="nextFireTime" :label="t('triggerList.colNextFire')" width="156">
            <template #default="{ row }">
              <TriggerNextFirePreview
                :next-fire-time="row.nextFireTime"
                :schedule-type="row.scheduleType"
                :schedule-expression="row.scheduleExpression"
                :active="isScheduleActive(row)"
              />
            </template>
          </el-table-column>
          <el-table-column
            :label="t('triggerList.colActions')"
            width="268"
            :fixed="isMobile ? false : 'right'"
          >
            <template #default="{ row }">
              <div class="table-actions">
                <el-button
                  v-if="isScheduleActive(row)"
                  size="small"
                  plain
                  type="warning"
                  :icon="Pause"
                  :disabled="!canOperateTriggers"
                  :title="canOperateTriggers ? undefined : t('common.permissionDenied')"
                  v-track-click="{ action: 'pause trigger', workflowCode: row.workflowCode }"
                  @click="doPauseSchedule(row)"
                >
                  {{ t('triggerList.actionPauseSchedule') }}
                </el-button>
                <el-button
                  v-else
                  size="small"
                  plain
                  type="primary"
                  :icon="Play"
                  :disabled="!canOperateTriggers"
                  :title="canOperateTriggers ? undefined : t('common.permissionDenied')"
                  v-track-click="{ action: 'enable trigger', workflowCode: row.workflowCode }"
                  @click="doEnableSchedule(row)"
                >
                  {{ t('triggerList.actionEnableSchedule') }}
                </el-button>
                <el-button
                  v-if="row.workflowCode"
                  size="small"
                  plain
                  :icon="SlidersHorizontal"
                  @click="openWorkflowScheduleSettings(String(row.workflowCode))"
                >
                  {{ t('triggerList.actionScheduleSettings') }}
                </el-button>
              </div>
            </template>
          </el-table-column>
        </ProTable>
      </div>
    </div>
  </component>
</template>

<script setup lang="ts">
  withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
  import { Info, Pause, Play, SlidersHorizontal } from '@lucide/vue'
  import { ref, computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { usePermission } from '@/composables/usePermission'
  import { useResponsive } from '@/composables/useResponsive'

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { canManageSystem, canMutateConfig } = usePermission()
  // 后端 /api/console/ops/triggers 单条工作流操作仅平台管理员可用
  const canOperateTriggers = computed(() => canManageSystem.value && !writesFrozen.value)
  // 租户粒度一键启停（/api/console/scheduler/pause-tenant | resume-tenant）对平台管理员和租户管理员开放
  const canManageTenantTriggers = computed(
    () => Boolean(canMutateConfig?.value ?? canManageSystem.value) && !writesFrozen.value,
  )
  const { isMobile } = useResponsive()

  function resolveScheduleType(value?: string | null): string {
    if (!value) return '—'
    const key = `enum.scheduleType.${value}`
    return te(key) ? t(key) : value
  }

  /** 操作按行所属租户提交，避免跨租户行误用当前选择的租户 */
  function rowTenant(row: Record<string, unknown>): string {
    return String(row.tenantId || tenant.tenantId)
  }

  // 后端注册与恢复同源（均开启 schedule_enabled 并注册 Quartz），注销与暂停同源；
  // 每行只展示与当前状态相反的一个启停按钮。
  function triggerStatusOf(row: Record<string, unknown>): string {
    const rawStatus = String(row.triggerStatus ?? row.status ?? '')
    return rawStatus.toUpperCase()
  }
  function isScheduleActive(row: Record<string, unknown>): boolean {
    const status = triggerStatusOf(row)
    return ['NORMAL', 'REGISTERED'].includes(status)
  }
  function openWorkflowScheduleSettings(workflowCode: string) {
    void router.push({
      path: '/workflow/definitions',
      query: { workflowCode, openSchedule: '1' },
    })
  }
  import {
    listTriggers,
    type TriggerStatusResponse,
    registerTrigger,
    pauseTrigger,
    resumeTrigger,
  } from '@/api/triggers'
  import { pauseTenantSchedulers, resumeTenantSchedulers } from '@/api/scheduler'
  import { useTenantStore } from '@/stores/tenant'
  import { useAppStore } from '@/stores/app'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLocalList } from '@/composables/useLocalList'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import TriggerNextFirePreview from './TriggerNextFirePreview.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'

  const tenant = useTenantStore()
  const app = useAppStore()
  const triggerDegraded = computed(() => app.activeDegradationSources.includes('trigger'))
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const allRows = ref<TriggerStatusResponse[]>([])
  const kwDraft = ref('')
  const keyword = ref('')

  // 平台管理员拿到的是全部租户的触发器，页面与其他列表一致只看当前租户
  const tenantRows = computed(() =>
    allRows.value.filter(
      (row) => !tenant.tenantId || !row.tenantId || row.tenantId === tenant.tenantId,
    ),
  )
  const tenantActionBusy = ref(false)
  const activeTenantCount = computed(
    () => tenantRows.value.filter((row) => isScheduleActive(row as Record<string, unknown>)).length,
  )
  const pausedTenantCount = computed(
    () =>
      tenantRows.value.filter((row) => triggerStatusOf(row as Record<string, unknown>) === 'PAUSED')
        .length,
  )

  const filtered = computed(() => {
    const trimmedKeyword = keyword.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (!k) return tenantRows.value
    return tenantRows.value.filter((row) => {
      const workflowCodeText = String(row.workflowCode ?? '')
      const normalizedWorkflowCode = workflowCodeText.toLowerCase()
      return normalizedWorkflowCode.includes(k)
    })
  })

  const {
    page,
    pageSize,
    rows: pagedRows,
    total: filteredTotal,
    resetPage,
  } = useLocalList(filtered)

  function onSearch() {
    return runSearch(() => {
      keyword.value = kwDraft.value
      resetPage()
    })
  }
  function onReset() {
    return runReset(() => {
      kwDraft.value = ''
      keyword.value = ''
      resetPage()
    })
  }

  async function load(): Promise<boolean> {
    return loadLatest(
      () => listTriggers(),
      (rows) => {
        allRows.value = rows
      },
      {
        // 沿用失败清空列表且由页面错误态呈现的行为
        onError: () => {
          allRows.value = []
        },
        rethrow: false,
      },
    )
  }

  async function doEnableSchedule(row: Record<string, unknown>) {
    if (!canManageSystem.value || !ensureWriteAvailable()) return
    try {
      const workflowCode = String(row.workflowCode)
      await confirmDanger({
        reversible: true,
        verb: t('triggerList.enableConfirmVerb'),
        target: t('triggerList.confirmTarget', { code: workflowCode }),
        consequence: t('triggerList.enableConfirmConsequence'),
        confirmButtonText: t('triggerList.enableConfirmButton'),
      })
      if (triggerStatusOf(row) === 'PAUSED') {
        await resumeTrigger(workflowCode, rowTenant(row))
      } else {
        await registerTrigger(workflowCode, rowTenant(row))
      }
      ElMessage.success(t('triggerList.enableSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function doPauseSchedule(row: Record<string, unknown>) {
    if (!canManageSystem.value || !ensureWriteAvailable()) return
    try {
      const workflowCode = String(row.workflowCode)
      await confirmDanger({
        reversible: true,
        verb: t('triggerList.pauseConfirmVerb'),
        target: t('triggerList.confirmTarget', { code: workflowCode }),
        consequence: t('triggerList.pauseConfirmConsequence'),
        confirmButtonText: t('triggerList.pauseConfirmButton'),
      })
      await pauseTrigger(workflowCode, rowTenant(row))
      ElMessage.success(t('triggerList.pauseSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function doPauseTenant() {
    const tid = tenant.tenantId
    if (!tid || !canManageTenantTriggers.value || !ensureWriteAvailable()) return
    try {
      await confirmDanger({
        reversible: true,
        verb: t('triggerList.pauseTenantConfirmVerb'),
        target: t('triggerList.pauseTenantConfirmTarget', { tenantId: tid }),
        consequence: t('triggerList.pauseTenantConfirmConsequence'),
        confirmButtonText: t('triggerList.pauseTenantConfirmButton'),
      })
      tenantActionBusy.value = true
      await pauseTenantSchedulers(tid)
      ElMessage.success(t('triggerList.pauseTenantSuccess', { tenantId: tid }))
      await load()
    } catch {
      /* cancel */
    } finally {
      tenantActionBusy.value = false
    }
  }

  async function doResumeTenant() {
    const tid = tenant.tenantId
    if (!tid || !canManageTenantTriggers.value || !ensureWriteAvailable()) return
    try {
      await confirmDanger({
        reversible: true,
        verb: t('triggerList.resumeTenantConfirmVerb'),
        target: t('triggerList.resumeTenantConfirmTarget', { tenantId: tid }),
        consequence: t('triggerList.resumeTenantConfirmConsequence'),
        confirmButtonText: t('triggerList.resumeTenantConfirmButton'),
      })
      tenantActionBusy.value = true
      await resumeTenantSchedulers(tid)
      ElMessage.success(t('triggerList.resumeTenantSuccess', { tenantId: tid }))
      await load()
    } catch {
      /* cancel */
    } finally {
      tenantActionBusy.value = false
    }
  }

  useTenantReload(load)
  defineExpose({ load })
</script>

<style scoped>
  .trigger-embedded,
  .trigger-embedded__inner,
  .trigger-embedded__body {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
  }

  .trigger-card {
    padding: 16px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .trigger-paused-hint-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    color: var(--color-text-tertiary);
    cursor: help;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .trigger-paused-hint-trigger:hover {
    color: var(--color-text-secondary);
    background: var(--color-bg-hover);
  }

  .trigger-paused-hint-trigger:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
  }

  .trigger-inline-stats {
    gap: 8px;
  }

  .trigger-stat-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 9px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .trigger-stat-dot {
    position: relative;
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .trigger-stat-pill.is-running .trigger-stat-dot {
    background: var(--color-success);
    animation: live-beacon-core 2.4s ease-in-out infinite;
  }

  .trigger-stat-pill.is-running .trigger-stat-dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--color-success);
    animation: live-beacon-ring 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .trigger-stat-pill.is-running .trigger-stat-dot,
    .trigger-stat-pill.is-running .trigger-stat-dot::before {
      animation: none;
    }

    .trigger-stat-pill.is-running .trigger-stat-dot::before {
      display: none;
    }
  }

  .trigger-stat-pill.is-running {
    color: var(--color-success-text);
    border-color: color-mix(in srgb, var(--color-success) 30%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 7%, var(--color-bg-card));
  }

  .trigger-stat-pill.is-paused .trigger-stat-dot {
    background: var(--color-warning);
  }

  .trigger-stat-pill.is-paused {
    color: var(--color-warning-text);
    border-color: color-mix(in srgb, var(--color-warning) 30%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 7%, var(--color-bg-card));
  }

  .trigger-tenant-bar__actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
