<template>
  <component
    :is="embedded ? 'div' : SectionCard"
    v-if="canRead"
    class="dependency-waits"
    :class="{
      'dependency-waits--embedded': embedded,
      'subview-table-pane': embedded && activeKind !== 'graph',
    }"
    data-testid="dependency-waits-panel"
  >
    <template v-if="!embedded" #header>
      <div class="dependency-waits__header">
        <span class="dependency-waits__title">{{ t('dependencyWaits.title') }}</span>
        <div class="dependency-waits__header-right">
          <span v-if="updatedAt" class="dependency-waits__updated">
            {{ t('dependencyWaits.updatedAt', { time: fmtDatetime(updatedAt) }) }}
          </span>
          <el-button size="small" :icon="RefreshCw" :loading="loading" @click="loadActive">{{
            t('common.refresh')
          }}</el-button>
        </div>
      </div>
    </template>

    <el-alert
      v-if="!tenant.tenantId"
      :title="t('dependencyWaits.selectTenant')"
      type="info"
      :closable="false"
    />
    <template v-else>
      <template v-if="activeKind === 'graph'">
        <WaitRelationshipGraph ref="graphRef" :tenant-id="tenant.tenantId">
          <template #leading>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeKind"
                :items="waitKindItems"
                :aria-label="t('dependencyWaits.title')"
                @update:model-value="selectWaitKind"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
        </WaitRelationshipGraph>
      </template>

      <template v-else-if="activeKind === 'calendar'">
        <ListPageQueryBar
          :filter-busy="calendarLoading"
          :refresh-busy="calendarLoading"
          @search="onSearchCalendar"
          @reset="resetCalendarFilters"
          @refresh="loadCalendar"
        >
          <template #leading>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeKind"
                :items="waitKindItems"
                :aria-label="t('dependencyWaits.title')"
                @update:model-value="selectWaitKind"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
          <template #prepend>
            <el-tooltip
              :content="t('dependencyWaits.limitHint')"
              placement="top"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="dependency-waits__info-btn"
                :aria-label="t('dependencyWaits.limitHint')"
              >
                <Info :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </template>
          <el-form-item :label="t('dependencyWaits.calendarCode')">
            <el-input v-model="calendarCode" class="query-w-200" clearable maxlength="128" />
          </el-form-item>
          <el-form-item :label="t('dependencyWaits.status')">
            <el-select v-model="calendarStatus" class="query-w-140">
              <el-option
                v-for="status in calendarStatuses"
                :key="status"
                :label="t(`dependencyWaits.states.${status}`)"
                :value="status"
              />
            </el-select>
          </el-form-item>
        </ListPageQueryBar>
        <el-alert
          v-if="calendarError"
          :title="t('dependencyWaits.loadError')"
          type="error"
          :closable="false"
          show-icon
        />
        <CalendarDependencyWaitTable
          v-if="!calendarError"
          :waits="pagedCalendarWaits.records"
          :loading="calendarLoading"
          :can-write-system="canWriteSystem"
          :pending-action-id="pendingActionId"
          @request-action="requestAction"
        />
        <TablePagerBar
          v-if="!calendarError"
          v-model:page="calendarPageNo"
          v-model:page-size="calendarPageSize"
          class="dependency-waits__pagination"
          :total="pagedCalendarWaits.total"
          @update:page-size="calendarPageNo = 1"
        />
      </template>

      <template v-else-if="activeKind === 'job'">
        <ListPageQueryBar
          :filter-busy="jobLoading"
          :refresh-busy="jobLoading"
          @search="onSearchJobs"
          @reset="resetJobFilters"
          @refresh="loadJobs"
        >
          <template #leading>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeKind"
                :items="waitKindItems"
                :aria-label="t('dependencyWaits.title')"
                @update:model-value="selectWaitKind"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
          <template #prepend>
            <el-tooltip
              :content="`${t('dependencyWaits.noJobActionHint')} ${t('dependencyWaits.limitHint')}`"
              placement="top"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="dependency-waits__info-btn"
                :aria-label="`${t('dependencyWaits.noJobActionHint')} ${t('dependencyWaits.limitHint')}`"
              >
                <Info :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </template>
          <el-form-item :label="t('dependencyWaits.jobCode')">
            <el-input v-model="jobCode" class="query-w-200" clearable maxlength="128" />
          </el-form-item>
          <el-form-item :label="t('dependencyWaits.status')">
            <el-select v-model="jobStatus" class="query-w-140">
              <el-option
                v-for="status in jobStatuses"
                :key="status"
                :label="status ? t(`dependencyWaits.states.${status}`) : t('dependencyWaits.all')"
                :value="status"
              />
            </el-select>
          </el-form-item>
        </ListPageQueryBar>
        <el-alert
          v-if="jobError"
          :title="t('dependencyWaits.loadError')"
          type="error"
          :closable="false"
          show-icon
        />
        <JobDependencyWaitTable
          v-if="!jobError"
          :waits="pagedJobWaits.records"
          :loading="jobLoading"
        />
        <TablePagerBar
          v-if="!jobError"
          v-model:page="jobPageNo"
          v-model:page-size="jobPageSize"
          class="dependency-waits__pagination"
          :total="pagedJobWaits.total"
          @update:page-size="jobPageNo = 1"
        />
      </template>

      <template v-else>
        <ListPageQueryBar
          :filter-busy="persistentLoading"
          :refresh-busy="persistentLoading"
          @search="loadPersistentWaits(true)"
          @reset="resetPersistentFilters"
          @refresh="loadPersistentWaits(false)"
        >
          <template #leading>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeKind"
                :items="waitKindItems"
                :aria-label="t('dependencyWaits.title')"
                @update:model-value="selectWaitKind"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
          <template #prepend>
            <el-tooltip
              :content="t('dependencyWaits.persistentSafeHint')"
              placement="top"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="dependency-waits__info-btn"
                :aria-label="t('dependencyWaits.persistentSafeHint')"
              >
                <Info :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </template>
          <el-form-item :label="t('dependencyWaits.waitType')">
            <el-select v-model="persistentWaitType" clearable class="query-w-140">
              <el-option :label="t('dependencyWaits.all')" value="" />
              <el-option
                v-for="waitType in persistentWaitTypes"
                :key="waitType"
                :label="t(`dependencyWaits.waitTypes.${waitType}`)"
                :value="waitType"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('dependencyWaits.workflowDefinitionId')">
            <el-input-number
              v-model="persistentWorkflowDefinitionId"
              class="query-w-140"
              :min="1"
              :precision="0"
              controls-position="right"
              clearable
            />
          </el-form-item>
          <el-form-item :label="t('dependencyWaits.status')">
            <el-select v-model="persistentWaitStatus" clearable class="query-w-140">
              <el-option :label="t('dependencyWaits.all')" value="" />
              <el-option
                v-for="status in persistentWaitStatuses"
                :key="status"
                :label="t(`dependencyWaits.states.${status}`)"
                :value="status"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('dependencyWaits.fromDate')">
            <el-date-picker
              v-model="persistentBizDateFrom"
              class="query-w-150"
              type="date"
              value-format="YYYY-MM-DD"
              :placeholder="t('dependencyWaits.fromDate')"
            />
          </el-form-item>
        </ListPageQueryBar>
        <el-alert
          v-if="persistentError"
          :title="t('dependencyWaits.loadError')"
          type="error"
          :closable="false"
          show-icon
        />
        <PersistentWaitTable
          v-if="!persistentError"
          :waits="persistentWaits"
          :loading="persistentLoading"
        />
        <TablePagerBar
          v-if="!persistentError"
          v-model:page="persistentPageNo"
          v-model:page-size="persistentPageSize"
          class="dependency-waits__pagination"
          :total="persistentTotal"
          @update:page="loadPersistentWaits()"
          @update:page-size="onPersistentPageSizeChange"
        />
      </template>
    </template>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, inject, ref, watch } from 'vue'
  import { routeLocationKey, routerKey } from 'vue-router'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { Info, RefreshCw } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { toPageResult } from '@/api/adapters'
  import {
    listCalendarDependencyWaits,
    listJobDependencyWaits,
    requestCalendarDependencyWaitAction,
    type CalendarDependencyWait,
    type JobDependencyWait,
  } from '@/api/dependencyWaits'
  import { listPersistentWaits, type PersistentWait } from '@/api/persistentWaits'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { createIdempotencyKey } from '@/utils/idempotency'
  import { fmtDatetime } from '@/utils/datetime'
  import CalendarDependencyWaitTable from './dependency-waits/CalendarDependencyWaitTable.vue'
  import JobDependencyWaitTable from './dependency-waits/JobDependencyWaitTable.vue'
  import PersistentWaitTable from './dependency-waits/PersistentWaitTable.vue'
  import WaitRelationshipGraph from './dependency-waits/WaitRelationshipGraph.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { canRequestCalendarDependencyAction } from '../dependencyWaitsPresentation'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const actionScope = useTenantRequestScope()
  const { hasPermission, canWriteSystem } = usePermission()
  const canRead = computed(
    () =>
      hasPermission(AUTHORITY_ROLES.ADMIN) ||
      hasPermission(AUTHORITY_ROLES.AUDITOR) ||
      hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  type WaitTabKind = 'graph' | 'calendar' | 'job' | 'persistent'
  const validWaitKinds = new Set<WaitTabKind>(['graph', 'calendar', 'job', 'persistent'])
  const injectedRoute = inject(routeLocationKey, null)
  const injectedRouter = inject(routerKey, null)
  function resolveWaitKind(raw: unknown): WaitTabKind {
    return typeof raw === 'string' && validWaitKinds.has(raw as WaitTabKind)
      ? (raw as WaitTabKind)
      : 'calendar'
  }
  const activeKind = ref<WaitTabKind>(resolveWaitKind(injectedRoute?.query.waitTab))
  const waitKindItems = computed<StatusSegmentItem[]>(() => [
    { value: 'graph', label: t('dependencyWaits.graph.title') },
    { value: 'calendar', label: t('dependencyWaits.calendarTab') },
    { value: 'job', label: t('dependencyWaits.jobTab') },
    { value: 'persistent', label: t('dependencyWaits.persistentTab') },
  ])
  function selectWaitKind(next: string) {
    const kind = resolveWaitKind(next)
    if (kind === activeKind.value) return
    activeKind.value = kind
    onTabChange()
  }
  if (injectedRoute) {
    watch(
      () => injectedRoute.query.waitTab,
      (raw) => {
        const next = resolveWaitKind(raw)
        if (next !== activeKind.value) {
          activeKind.value = next
          onTabChange()
        }
      },
    )
    watch(activeKind, (kind) => {
      if (injectedRouter && injectedRoute.query.waitTab !== kind) {
        void injectedRouter.replace({
          query: { ...injectedRoute.query, waitTab: kind },
        })
      }
    })
  }
  const graphRef = ref<InstanceType<typeof WaitRelationshipGraph> | null>(null)
  const calendarCode = ref('')
  const calendarStatus = ref<'WAITING' | 'OPENED' | 'SKIPPED'>('WAITING')
  const jobCode = ref('')
  const jobStatus = ref<'WAITING' | 'RELEASED' | 'CANCELLED' | ''>('WAITING')
  const calendarWaits = ref<CalendarDependencyWait[]>([])
  const calendarPageNo = ref(1)
  const calendarPageSize = ref(15)
  const pagedCalendarWaits = computed(() =>
    toPageResult(calendarWaits.value, calendarPageNo.value, calendarPageSize.value),
  )
  const jobWaits = ref<JobDependencyWait[]>([])
  const jobPageNo = ref(1)
  const jobPageSize = ref(15)
  const pagedJobWaits = computed(() =>
    toPageResult(jobWaits.value, jobPageNo.value, jobPageSize.value),
  )
  const persistentWaits = ref<PersistentWait[]>([])
  const persistentWaitType = ref<PersistentWait['waitType'] | ''>('')
  const persistentWaitStatus = ref<PersistentWait['waitStatus'] | ''>('')
  const persistentWorkflowDefinitionId = ref<number | undefined>()
  const persistentBizDateFrom = ref('')
  const persistentBizDateTo = ref('')
  const persistentPageNo = ref(1)
  const persistentPageSize = ref(15)
  const persistentTotal = ref(0)
  const calendarLoading = ref(false)
  const jobLoading = ref(false)
  const persistentLoading = ref(false)
  const calendarError = ref(false)
  const jobError = ref(false)
  const persistentError = ref(false)
  const updatedAt = ref<string | null>(null)
  const pendingActionId = ref('')
  const loading = computed(
    () => calendarLoading.value || jobLoading.value || persistentLoading.value,
  )
  const calendarStatuses = ['WAITING', 'OPENED', 'SKIPPED'] as const
  const jobStatuses = ['WAITING', 'RELEASED', 'CANCELLED', ''] as const
  const persistentWaitTypes: PersistentWait['waitType'][] = ['READINESS', 'CAPACITY_ADMISSION']
  const persistentWaitStatuses: PersistentWait['waitStatus'][] = [
    'PENDING',
    'RELEASED',
    'TIMED_OUT',
    'CANCELLED',
    'WAITING',
    'RESUMED',
    'REJECTED',
  ]
  let calendarRequest = 0
  let jobRequest = 0
  let persistentRequest = 0

  watch(
    () => tenant.tenantId,
    () => {
      ++calendarRequest
      ++jobRequest
      ++persistentRequest
      pendingActionId.value = ''
      calendarWaits.value = []
      calendarPageNo.value = 1
      jobWaits.value = []
      jobPageNo.value = 1
      persistentWaits.value = []
      persistentPageNo.value = 1
      persistentTotal.value = 0
      updatedAt.value = null
      calendarError.value = false
      jobError.value = false
      persistentError.value = false
      calendarLoading.value = false
      jobLoading.value = false
      persistentLoading.value = false
    },
    { flush: 'sync' },
  )
  watch(canRead, (allowed) => {
    if (allowed) return
    ++calendarRequest
    ++jobRequest
    ++persistentRequest
    calendarWaits.value = []
    jobWaits.value = []
    persistentWaits.value = []
    persistentTotal.value = 0
    updatedAt.value = null
    calendarLoading.value = false
    jobLoading.value = false
    persistentLoading.value = false
    persistentError.value = false
  })
  useTenantReload(loadActive)

  async function loadActive() {
    if (activeKind.value === 'graph') await graphRef.value?.load()
    else if (activeKind.value === 'calendar') await loadCalendar()
    else if (activeKind.value === 'job') await loadJobs()
    else await loadPersistentWaits()
  }

  async function loadCalendar() {
    const request = ++calendarRequest
    const tenantId = tenant.tenantId
    calendarWaits.value = []
    updatedAt.value = null
    calendarError.value = false
    if (!canRead.value || !tenantId) {
      calendarLoading.value = false
      return
    }
    calendarLoading.value = true
    try {
      const response = await listCalendarDependencyWaits({
        tenantId,
        calendarCode: calendarCode.value.trim() || undefined,
        waitStatus: calendarStatus.value,
        limit: 200,
      })
      if (request === calendarRequest && tenantId === tenant.tenantId && canRead.value) {
        calendarWaits.value = response
        updatedAt.value = new Date().toISOString()
      }
    } catch {
      if (request === calendarRequest && tenantId === tenant.tenantId && canRead.value)
        calendarError.value = true
    } finally {
      if (request === calendarRequest) calendarLoading.value = false
    }
  }

  async function loadJobs() {
    const request = ++jobRequest
    const tenantId = tenant.tenantId
    jobWaits.value = []
    updatedAt.value = null
    jobError.value = false
    if (!canRead.value || !tenantId) {
      jobLoading.value = false
      return
    }
    jobLoading.value = true
    try {
      const response = await listJobDependencyWaits({
        tenantId,
        jobCode: jobCode.value.trim() || undefined,
        waitStatus: jobStatus.value || undefined,
        limit: 200,
      })
      if (request === jobRequest && tenantId === tenant.tenantId && canRead.value) {
        jobWaits.value = response
        updatedAt.value = new Date().toISOString()
      }
    } catch {
      if (request === jobRequest && tenantId === tenant.tenantId && canRead.value)
        jobError.value = true
    } finally {
      if (request === jobRequest) jobLoading.value = false
    }
  }

  function onTabChange() {
    void loadActive()
  }

  async function loadPersistentWaits(resetPage = false) {
    if (resetPage) persistentPageNo.value = 1
    const request = ++persistentRequest
    const tenantId = tenant.tenantId
    persistentWaits.value = []
    persistentTotal.value = 0
    persistentError.value = false
    updatedAt.value = null
    if (!canRead.value || !tenantId) {
      persistentLoading.value = false
      return
    }
    persistentLoading.value = true
    try {
      const response = await listPersistentWaits({
        tenantId,
        waitType: persistentWaitType.value || undefined,
        waitStatus: persistentWaitStatus.value || undefined,
        workflowDefinitionId: persistentWorkflowDefinitionId.value,
        bizDateFrom: persistentBizDateFrom.value || undefined,
        bizDateTo: persistentBizDateTo.value || undefined,
        pageNo: persistentPageNo.value,
        pageSize: persistentPageSize.value,
      })
      if (request === persistentRequest && tenantId === tenant.tenantId && canRead.value) {
        persistentWaits.value = response.items
        persistentTotal.value = response.total
        updatedAt.value = new Date().toISOString()
      }
    } catch {
      if (request === persistentRequest && tenantId === tenant.tenantId && canRead.value)
        persistentError.value = true
    } finally {
      if (request === persistentRequest) persistentLoading.value = false
    }
  }

  function onPersistentPageSizeChange() {
    persistentPageNo.value = 1
    void loadPersistentWaits()
  }

  function onSearchCalendar() {
    calendarPageNo.value = 1
    void loadCalendar()
  }

  function onSearchJobs() {
    jobPageNo.value = 1
    void loadJobs()
  }

  function resetCalendarFilters() {
    calendarCode.value = ''
    calendarStatus.value = 'WAITING'
    calendarPageNo.value = 1
    void loadCalendar()
  }

  function resetJobFilters() {
    jobCode.value = ''
    jobStatus.value = 'WAITING'
    jobPageNo.value = 1
    void loadJobs()
  }

  function resetPersistentFilters() {
    persistentWaitType.value = ''
    persistentWaitStatus.value = ''
    persistentWorkflowDefinitionId.value = undefined
    persistentBizDateFrom.value = ''
    persistentBizDateTo.value = ''
    void loadPersistentWaits(true)
  }

  async function requestAction(wait: CalendarDependencyWait, action: 'RELEASE' | 'SKIP') {
    if (
      !canRead.value ||
      !canRequestCalendarDependencyAction(wait, canWriteSystem.value) ||
      wait.tenantId !== tenant.tenantId ||
      pendingActionId.value
    )
      return
    const scope = actionScope.begin()
    const operator = auth.userInfo?.username ?? auth.userInfo?.userId
    const isCurrentContext = () =>
      actionScope.isCurrent(scope) &&
      operator === (auth.userInfo?.username ?? auth.userInfo?.userId)
    const isCurrent = () =>
      isCurrentContext() &&
      canRead.value &&
      canRequestCalendarDependencyAction(wait, canWriteSystem.value) &&
      calendarWaits.value.some(
        (current) =>
          current.id === wait.id &&
          canRequestCalendarDependencyAction(current, canWriteSystem.value),
      )
    let reason: string
    try {
      const result = await ElMessageBox.prompt(
        t('dependencyWaits.reasonPrompt', { action: t(`dependencyWaits.actions.${action}`) }),
        t('dependencyWaits.reasonTitle'),
        {
          inputType: 'textarea',
          inputPlaceholder: t('dependencyWaits.reasonPlaceholder'),
          inputValidator: (value: string) => {
            const normalized = value.trim()
            if (!normalized) return t('dependencyWaits.reasonRequired')
            if (normalized.length > 1024) return t('dependencyWaits.reasonTooLong')
            return true
          },
          confirmButtonText: t('dependencyWaits.actions.' + action),
          cancelButtonText: t('common.cancel'),
        },
      )
      reason = result.value.trim()
    } catch {
      return
    }

    if (!isCurrent()) return
    const actionId = `${wait.id}:${action}`
    pendingActionId.value = actionId
    try {
      await requestCalendarDependencyWaitAction(
        {
          tenantId: wait.tenantId,
          calendarCode: wait.calendarCode,
          bizDate: wait.bizDate,
          action,
          reason,
        },
        createIdempotencyKey(),
      )
      if (!isCurrentContext()) return
      ElMessage.success(t('dependencyWaits.actionRecorded'))
      await loadCalendar()
    } catch {
      if (!isCurrentContext()) return
      ElMessage.error(t('dependencyWaits.actionError'))
      await loadCalendar()
    } finally {
      if (isCurrentContext()) pendingActionId.value = ''
    }
  }
</script>

<style scoped>
  .dependency-waits--embedded {
    position: relative;
  }

  .dependency-waits__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    width: 100%;
    min-width: 0;
  }

  .dependency-waits__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text-primary);
    white-space: nowrap;
  }

  .dependency-waits__header-right {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-left: auto;
    flex-shrink: 0;
  }

  .dependency-waits__filters {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
    gap: 10px 12px;
    padding: 12px 14px;
    margin-bottom: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm, 8px);
    background: var(--color-bg-subtle);
  }

  .dependency-waits__filters :deep(.el-form-item) {
    margin-right: 0;
    margin-bottom: 0;
  }

  .dependency-waits__updated {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }

  .dependency-waits__info-btn {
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

  .dependency-waits__info-btn:hover {
    color: var(--color-text-secondary);
    background: var(--color-bg-hover);
  }

  .dependency-waits__info-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .dependency-waits__pagination {
    justify-content: flex-end;
  }

  .dependency-waits__status {
    width: 156px;
  }

  .dependency-waits :deep(.el-table__empty-text) {
    line-height: 1.5;
  }

  .dependency-waits--embedded :deep(.el-tabs__header) {
    margin-bottom: 6px;
  }

  .dependency-waits--embedded :deep(.list-query-bar) {
    margin-bottom: 6px;
  }

  .dependency-waits--embedded :deep(.empty-state) {
    padding: clamp(12px, 2dvh, 28px) 16px;
  }
</style>
