<template>
  <DetailDrawer
    v-model:visible="visible"
    :title="t('batchDayGovernance.title')"
    size="min(920px, 100vw)"
  >
    <div class="gov-drawer">
      <!-- 顶部上下文栏：作用域信息与刷新操作合一，去掉孤立按钮与多余告警框 -->
      <div class="gov-scope-bar">
        <div class="gov-scope-bar__meta">
          <CalendarDays :size="15" class="gov-scope-bar__icon" aria-hidden="true" />
          <span class="gov-scope-bar__text">{{
            t('batchDayGovernance.scope', { tenant: tenant.tenantId, calendar: calendarCode })
          }}</span>
          <el-tag
            v-if="preview"
            size="small"
            effect="light"
            :type="preview.catchupPaused ? 'warning' : 'success'"
          >
            {{
              t(preview.catchupPaused ? 'batchDayGovernance.paused' : 'batchDayGovernance.active')
            }}
          </el-tag>
        </div>
        <el-button size="small" :icon="RefreshCw" :loading="loading" @click="load">
          {{ t('common.refresh') }}
        </el-button>
      </div>

      <!-- 全局错误与幂等恢复提示 -->
      <div v-if="loadError || recoveryBlocked || pending" class="gov-alerts">
        <el-alert
          v-if="loadError"
          :title="t('batchDayGovernance.loadError')"
          type="error"
          show-icon
          :closable="false"
        />
        <el-alert
          v-if="recoveryBlocked"
          :title="t('batchDayGovernance.recoveryBlocked')"
          type="error"
          show-icon
          :closable="false"
        />
        <el-alert
          v-if="pending"
          :title="t('batchDayGovernance.unknownOutcome')"
          type="warning"
          show-icon
          :closable="false"
        >
          <template v-if="canManageSystem" #default>
            <el-button
              size="small"
              type="warning"
              plain
              :loading="writing"
              :disabled="!canWrite"
              @click="execute(pending)"
            >
              {{ t('batchDayGovernance.retryOriginal') }}
            </el-button>
          </template>
        </el-alert>
      </div>

      <!-- 1. 原始日期补扫预览 -->
      <SectionCard class="gov-panel">
        <template #header>
          <div class="gov-panel__head">
            <span class="gov-panel__title">{{ t('batchDayGovernance.catchup') }}</span>
            <el-button
              v-if="preview && canManageSystem"
              size="small"
              :type="preview.catchupPaused ? 'primary' : 'warning'"
              plain
              :disabled="!canWrite || writing || Boolean(pending)"
              @click="choose('catchup', preview.catchupPaused ? 'RESUME' : 'PAUSE')"
            >
              {{
                t(preview.catchupPaused ? 'batchDayGovernance.resume' : 'batchDayGovernance.pause')
              }}
            </el-button>
          </div>
        </template>
        <div v-if="loadError && !preview && !loading" class="gov-panel__error-placeholder">
          {{ t('batchDayGovernance.loadError') }}
        </div>
        <DataState v-else :loading="loading" :has-data="Boolean(preview)">
          <template v-if="preview">
            <el-descriptions :column="isMobile ? 1 : 2" border size="small" class="gov-desc">
              <el-descriptions-item :label="t('batchDayGovernance.currentDate')">
                <span class="gov-mono">{{ preview.currentBizDate }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('batchDayGovernance.cursor')">
                <span class="gov-mono">{{ preview.lastScannedBizDate }}</span>
                <span class="gov-muted">
                  · {{ t(`batchDayGovernance.cursorSources.${preview.cursorSource}`) }}
                </span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('batchDayGovernance.remaining')">
                <span class="gov-mono">{{ preview.remainingRawDateCount }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('batchDayGovernance.nextDates')">
                <span class="gov-mono">{{ preview.nextScanRawBizDates.join(', ') || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('batchDayGovernance.catchupStatus')">
                {{
                  t(
                    preview.catchupPaused
                      ? 'batchDayGovernance.paused'
                      : 'batchDayGovernance.active',
                  )
                }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('batchDayGovernance.reason')">
                {{ preview.catchupPauseReason || '—' }}
              </el-descriptions-item>
            </el-descriptions>
            <p class="gov-hint">{{ t('batchDayGovernance.anchorHint') }}</p>
          </template>
        </DataState>
      </SectionCard>

      <!-- 2. 单日治理 -->
      <SectionCard class="gov-panel">
        <template #header>
          <div class="gov-panel__head">
            <span class="gov-panel__title">{{ t('batchDayGovernance.day') }}</span>
          </div>
        </template>
        <div class="gov-day-toolbar">
          <div class="gov-day-toolbar__left">
            <el-form inline class="gov-inline-form">
              <el-form-item :label="t('batchDayGovernance.date')">
                <el-date-picker
                  v-model="selectedDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  :disabled="writing || Boolean(pending)"
                />
              </el-form-item>
            </el-form>
            <span v-if="day" class="gov-day-state">
              {{
                t('batchDayGovernance.dayState', {
                  status: day.dayStatus
                    ? t(`batchDayGovernance.dayStatuses.${day.dayStatus}`, day.dayStatus)
                    : t('batchDayGovernance.unknown'),
                  frozen:
                    day.frozen == null
                      ? t('batchDayGovernance.unknown')
                      : t(day.frozen ? 'common.yes' : 'common.no'),
                })
              }}
            </span>
          </div>
          <el-space v-if="day && canManageSystem" wrap class="gov-day-actions">
            <el-button
              v-for="action in actions"
              :key="action"
              size="small"
              :type="actionButtonType(action)"
              plain
              :disabled="!canWrite || writing || Boolean(pending)"
              @click="choose('day', action)"
            >
              {{ t(`batchDayGovernance.actions.${action}`) }}
            </el-button>
          </el-space>
        </div>
        <FourLayerStatusStrip
          v-if="day"
          :status="{
            executionStatus: day.dayStatus === 'SETTLED' ? 'SUCCESS' : 'RUNNING',
            hasEffectiveResult: day.dayStatus === 'SETTLED',
            requiresExternalDelivery: false,
            batchDayStatus: day.dayStatus,
          }"
        />
        <p v-if="day" class="gov-hint">{{ t('batchDayGovernance.operationHint') }}</p>
        <el-alert
          v-if="readbackRequired"
          :title="t('batchDayGovernance.readbackRequired')"
          type="warning"
          show-icon
          :closable="false"
          class="gov-inline-alert"
        />
      </SectionCard>

      <!-- 3. 历史缺口候选 -->
      <SectionCard class="gov-panel">
        <template #header>
          <div class="gov-panel__head">
            <span class="gov-panel__title">{{ t('batchDayGovernance.gaps') }}</span>
            <span v-if="gaps" class="gov-gap-summary">
              {{
                t('batchDayGovernance.gapSummary', {
                  inspected: gaps.inspectedDateCount,
                  missing: gaps.missingRecordCandidates.length,
                })
              }}
            </span>
          </div>
        </template>
        <el-form
          inline
          :label-position="isMobile ? 'top' : 'right'"
          class="gov-inline-form batch-day-gap-form"
        >
          <el-form-item :label="t('batchDayGovernance.from')">
            <el-date-picker v-model="fromDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
          <el-form-item :label="t('batchDayGovernance.through')">
            <el-date-picker v-model="throughDate" type="date" value-format="YYYY-MM-DD" />
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              :loading="gapsLoading"
              :disabled="!preview || !validGapRange(fromDate, throughDate, preview.currentBizDate)"
              @click="loadGaps"
            >
              {{ t('batchDayGovernance.inspect') }}
            </el-button>
          </el-form-item>
        </el-form>
        <p class="gov-hint">{{ t('batchDayGovernance.gapHint') }}</p>
        <el-alert
          v-if="gapsError"
          :title="t('batchDayGovernance.loadError')"
          type="error"
          show-icon
          :closable="false"
          class="gov-inline-alert"
        />
        <div v-if="gaps" class="gov-gap-list">
          <EmptyState
            v-if="gaps.missingRecordCandidates.length === 0"
            variant="empty"
            :description="t('common.noData')"
            :image-size="64"
          />
          <div v-for="date in gaps.missingRecordCandidates" :key="date" class="gov-gap-row">
            <code class="gov-gap-row__date">{{ date }}</code>
            <router-link
              class="cell-link"
              :to="{ path: `/scheduler/batch-days/${date}`, query: { calendarCode } }"
              @click="visible = false"
            >
              {{ t('batchDayGovernance.openWindow') }}
            </router-link>
          </div>
        </div>
      </SectionCard>
    </div>

    <FormDialog
      v-model:visible="confirmation"
      :title="t('batchDayGovernance.confirmTitle')"
      size="sm"
      :saving="writing"
      :submit-disabled="!reason.trim() || !canWrite"
      :submit-text="t('common.confirm')"
      @submit="submit"
    >
      <div class="gov-confirm-scope">
        {{
          t('batchDayGovernance.confirmScope', {
            tenant: tenant.tenantId,
            calendar: calendarCode,
            date: choice?.kind === 'day' ? selectedDate : '—',
            action: choiceLabel,
          })
        }}
      </div>
      <el-form label-position="top">
        <el-form-item :label="t('batchDayGovernance.reason')" required>
          <el-input
            v-model="reason"
            type="textarea"
            :rows="3"
            maxlength="1024"
            show-word-limit
            :disabled="writing"
          />
        </el-form-item>
      </el-form>
    </FormDialog>
  </DetailDrawer>
</template>
<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FourLayerStatusStrip from '@/components/common/FourLayerStatusStrip.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { CalendarDays, RefreshCw } from '@lucide/vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    previewBatchDayCatchup,
    queryHistoricalBatchDayGaps,
    queryBatchDayWindow,
    operateBatchDay,
    controlBatchDayCatchup,
    type BatchDayCatchupPreview,
    type BatchDayHistoricalGaps,
  } from '@/api/batchDays'
  import {
    restoreBatchDayCommand,
    saveBatchDayCommand,
    clearBatchDayCommand,
    type BatchDayCommand as Command,
  } from '../batchDayCommandRecovery'
  import type { ConsoleBatchDayWindowResponse } from '@/types/console-api'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useResponsive } from '@/composables/useResponsive'
  import { createIdempotencyKey } from '@/utils/idempotency'
  import { todayBusinessDate } from '@/utils/datetime'
  import DataState from '@/components/common/DataState.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import {
    availableBatchDayActions,
    validGapRange,
    type BatchDayAction,
  } from '../batchDayGovernance'

  const props = defineProps<{ calendarCode: string; bizDate?: string }>()
  const visible = defineModel<boolean>({ default: false })
  const emit = defineEmits<{ changed: [] }>()
  const { t } = useI18n()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { isMobile } = useResponsive()
  const actor = computed(() => auth.userInfo?.username || '')
  const { canManageSystem, canWriteSystem, hasPermission } = usePermission()
  const recoveryBlocked = ref(false)
  const canWrite = computed(
    () => canWriteSystem.value && !recoveryBlocked.value && Boolean(actor.value),
  )
  const canRead = computed(() =>
    [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN].some(
      hasPermission,
    ),
  )
  const selectedDate = ref(props.bizDate || todayBusinessDate())
  const fromDate = ref('')
  const throughDate = ref('')
  const preview = ref<BatchDayCatchupPreview | null>(null)
  const day = ref<ConsoleBatchDayWindowResponse | null>(null)
  const gaps = ref<BatchDayHistoricalGaps | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const gapsLoading = ref(false)
  const gapsError = ref(false)
  const writing = ref(false)
  const readbackRequired = ref(false)
  const actions = computed(() => availableBatchDayActions(day.value))
  function actionButtonType(action: BatchDayAction): 'warning' | 'danger' | 'primary' | 'default' {
    if (action === 'FREEZE') return 'warning'
    if (action === 'SKIP') return 'danger'
    if (action === 'RELEASE' || action === 'REOPEN') return 'primary'
    return 'default'
  }
  const scope = computed(() => `${actor.value}\0${tenant.tenantId}\0${props.calendarCode.trim()}`)
  type Choice =
    { kind: 'day'; action: BatchDayAction } | { kind: 'catchup'; action: 'PAUSE' | 'RESUME' }
  const unresolved = shallowReactive(new Map<string, Command>())
  const pending = computed(() => unresolved.get(scope.value))
  const confirmation = ref(false)
  const reason = ref('')
  const choice = ref<Choice | null>(null)
  const choiceLabel = computed(() =>
    choice.value
      ? t(
          choice.value.kind === 'day'
            ? `batchDayGovernance.actions.${choice.value.action}`
            : choice.value.action === 'PAUSE'
              ? 'batchDayGovernance.pause'
              : 'batchDayGovernance.resume',
        )
      : '',
  )
  let sequence = 0
  let gapSequence = 0
  let disposed = false
  async function load() {
    const version = ++sequence
    const expectedScope = scope.value
    const date = selectedDate.value
    preview.value = null
    day.value = null
    loadError.value = false
    if (!visible.value || !canRead.value || !tenant.tenantId || !props.calendarCode.trim()) {
      loading.value = false
      return
    }
    loading.value = true
    const results = await Promise.allSettled([
      previewBatchDayCatchup(tenant.tenantId, props.calendarCode.trim()),
      queryBatchDayWindow(tenant.tenantId, props.calendarCode.trim(), date),
    ])
    if (disposed || version !== sequence || expectedScope !== scope.value) return
    if (results[0].status === 'fulfilled') {
      preview.value = results[0].value
      if (!fromDate.value) fromDate.value = results[0].value.currentBizDate
      if (!throughDate.value) throughDate.value = results[0].value.currentBizDate
    }
    if (results[1].status === 'fulfilled') day.value = results[1].value
    loadError.value = results.some((result) => result.status === 'rejected')
    readbackRequired.value = loadError.value
    loading.value = false
  }
  async function loadGaps() {
    if (
      !canRead.value ||
      !tenant.tenantId ||
      !props.calendarCode.trim() ||
      !preview.value ||
      !validGapRange(fromDate.value, throughDate.value, preview.value.currentBizDate)
    )
      return
    const version = ++gapSequence
    const expectedScope = scope.value
    gaps.value = null
    gapsError.value = false
    gapsLoading.value = true
    try {
      const result = await queryHistoricalBatchDayGaps(
        tenant.tenantId,
        props.calendarCode.trim(),
        fromDate.value,
        throughDate.value,
      )
      if (!disposed && version === gapSequence && expectedScope === scope.value) gaps.value = result
    } catch {
      if (version === gapSequence) gapsError.value = true
    } finally {
      if (version === gapSequence) gapsLoading.value = false
    }
  }
  function choose(kind: 'day' | 'catchup', action: BatchDayAction | 'PAUSE' | 'RESUME') {
    if (!canWrite.value || writing.value || pending.value) return
    choice.value =
      kind === 'day'
        ? { kind, action: action as BatchDayAction }
        : { kind, action: action as 'PAUSE' | 'RESUME' }
    reason.value = ''
    confirmation.value = true
  }
  async function submit() {
    if (!choice.value || !reason.value.trim() || !canWrite.value || writing.value || pending.value)
      return
    if (choice.value.kind === 'day' && !actions.value.includes(choice.value.action)) return
    const identity = {
      tenantId: tenant.tenantId,
      calendarCode: props.calendarCode.trim(),
      reason: reason.value.trim(),
    }
    const command: Command =
      choice.value.kind === 'day'
        ? {
            kind: 'day',
            body: { ...identity, bizDate: selectedDate.value, action: choice.value.action },
            key: createIdempotencyKey(),
            createdAt: Date.now(),
            actor: actor.value,
            scope: scope.value,
          }
        : {
            kind: 'catchup',
            body: { ...identity, action: choice.value.action },
            key: createIdempotencyKey(),
            createdAt: Date.now(),
            actor: actor.value,
            scope: scope.value,
          }
    await execute(command)
  }
  async function execute(command: Command) {
    if (!canWrite.value || writing.value || command.scope !== scope.value) return
    if (!saveBatchDayCommand(command)) {
      recoveryBlocked.value = true
      return
    }
    if (restoreBatchDayCommand(command.scope).blocked) {
      recoveryBlocked.value = true
      return
    }
    writing.value = true
    unresolved.set(command.scope, command)
    try {
      if (command.kind === 'day') await operateBatchDay(command.body, command.key)
      else await controlBatchDayCatchup(command.body, command.key)
      if (!clearBatchDayCommand(command)) recoveryBlocked.value = true
      unresolved.delete(command.scope)
      if (disposed || command.scope !== scope.value) return
      confirmation.value = false
      readbackRequired.value = true
      await load()
      if (!readbackRequired.value) ElMessage.success(t('batchDayGovernance.confirmed'))
      emit('changed')
    } catch (error) {
      // 仅明确业务拒绝或确定的4xx可解除未知状态；网络/5xx保留原命令与幂等键。
      const failure = error as { response?: { status: number } }
      const status = failure.response?.status
      if (status && status >= 400 && status < 500 && status !== 408) {
        if (!clearBatchDayCommand(command)) recoveryBlocked.value = true
        unresolved.delete(command.scope)
      }
      if (!disposed && command.scope === scope.value) {
        confirmation.value = false
        readbackRequired.value = true
        await load()
      }
    } finally {
      writing.value = false
    }
  }
  function resetScope() {
    recoveryBlocked.value = false
    if (tenant.tenantId && props.calendarCode.trim() && canRead.value && visible.value) {
      const restored = restoreBatchDayCommand(scope.value)
      recoveryBlocked.value = restored.blocked
      if (restored.command) unresolved.set(scope.value, restored.command)
    }
    fromDate.value = ''
    throughDate.value = ''
    ++sequence
    ++gapSequence
    confirmation.value = false
    preview.value = null
    day.value = null
    gaps.value = null
    gapsLoading.value = false
    gapsError.value = false
    void load()
  }
  useTenantReload(resetScope)
  watch(
    () => tenant.tenantId,
    (value) => {
      if (!value) resetScope()
    },
  )
  watch([visible, () => props.calendarCode, actor], resetScope)
  watch(selectedDate, () => {
    void load()
  })
  watch(
    () => props.bizDate,
    (date) => {
      if (date) selectedDate.value = date
    },
  )
  watch([fromDate, throughDate], () => {
    ++gapSequence
    gaps.value = null
    gapsLoading.value = false
  })
  onBeforeUnmount(() => {
    disposed = true
    ++sequence
    ++gapSequence
  })
</script>

<style scoped>
  .gov-drawer {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .gov-scope-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border-radius: var(--radius-md);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .gov-scope-bar__meta {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex-wrap: wrap;
  }

  .gov-scope-bar__icon {
    color: var(--color-primary);
    flex-shrink: 0;
  }

  .gov-scope-bar__text {
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .gov-alerts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .gov-panel {
    margin-bottom: 0 !important;
  }

  .gov-panel__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .gov-panel__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .gov-panel__error-placeholder {
    padding: 12px 14px;
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .gov-desc {
    margin-bottom: 0;
  }

  .gov-mono {
    font-family: var(--font-mono);
    font-size: 12.5px;
  }

  .gov-muted {
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .gov-day-state {
    display: inline-flex;
    align-items: center;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .gov-day-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .gov-day-toolbar__left {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .gov-inline-form {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 16px;
  }

  .gov-inline-form :deep(.el-form-item) {
    margin-bottom: 0;
    margin-right: 0;
  }

  .gov-day-actions {
    display: inline-flex;
    align-items: center;
  }

  .gov-hint {
    margin: 10px 0 0;
    padding: 8px 12px;
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .gov-inline-alert {
    margin-top: 10px;
  }

  .gov-gap-summary {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .gov-gap-list {
    display: flex;
    flex-direction: column;
    margin-top: 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm);
    background: var(--color-bg-card);
  }

  .gov-gap-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-size: 13px;
  }

  .gov-gap-row + .gov-gap-row {
    border-top: 1px solid var(--color-border-light);
  }

  .gov-gap-row__date {
    font-family: var(--font-mono);
    color: var(--color-text-primary);
  }

  .gov-confirm-scope {
    padding: 10px 12px;
    margin-bottom: 14px;
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-size: 13px;
    line-height: 1.5;
    color: var(--color-text-primary);
  }

  @media (max-width: 768px) {
    .gov-scope-bar {
      flex-direction: column;
      align-items: flex-start;
    }

    .batch-day-gap-form :deep(.el-form-item) {
      display: flex;
      flex-direction: column;
      width: 100%;
    }

    .batch-day-gap-form :deep(.el-date-editor) {
      width: 100%;
    }
  }
</style>
