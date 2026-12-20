<template>
  <PageContainer>
    <PageHeader :title="title" :description="t('batchDayWindow.description')">
      <template #actions>
        <el-button-group v-if="bizDate">
          <el-button :icon="ChevronLeft" @click="shiftBizDate(-1)">{{
            t('batchDayWindow.prevDay')
          }}</el-button>
          <el-button @click="shiftBizDate(1)"
            >{{ t('batchDayWindow.nextDay')
            }}<el-icon class="el-icon--right"><ChevronRight /></el-icon
          ></el-button>
        </el-button-group>
        <el-button
          v-if="canReadGovernance"
          :disabled="!calendarCode"
          @click="governanceVisible = true"
          >{{ t('batchDayGovernance.title') }}</el-button
        >
        <el-button
          type="primary"
          :icon="Refresh"
          :loading="loading || refresh.loading.value"
          @click="refresh.run(load)"
        >
          {{ t('batchDayWindow.refresh') }}
        </el-button>
        <el-button
          v-if="canManageSystem"
          type="success"
          :disabled="!calendarCode || writesFrozen || recoveryBlocked || Boolean(recoveryKey)"
          @click="openCatchup"
        >
          {{ t('batchDayWindow.catchUp') }}
        </el-button>
      </template>
    </PageHeader>

    <SectionCard v-if="canManageSystem && (recoveryKey || recoveryBlocked)">
      <template #header>{{ t('batchDayWindow.recoveryTitle') }}</template>
      <p v-if="recoveryBlocked">{{ t('batchDayWindow.recoveryStorageError') }}</p>
      <template v-else>
        <p>{{ t('batchDayWindow.recoveryKey', { key: recoveryKey }) }}</p>
        <p v-if="recoveryStatus && !recoveryStatus.found">
          {{ t('batchDayWindow.recoveryNotFound') }}
        </p>
        <template v-else-if="recoveryStatus">
          <p>{{ t('batchDayWindow.recoveryState', { status: recoveryStatus.operationStatus }) }}</p>
          <p v-for="item in recoveryStatus.items" :key="item.jobCode">
            {{ item.jobCode }} · {{ item.status
            }}<span v-if="item.referenceNo"> · {{ item.referenceNo }}</span>
            <el-button
              v-if="['UNKNOWN', 'IN_FLIGHT'].includes(item.status)"
              :disabled="
                writesFrozen ||
                recoveryLoading ||
                reconcileLoading ||
                continueLoading ||
                abandonLoading
              "
              @click="reconcileCatchUp(item.jobCode)"
              >{{
                t(
                  recoveryStatus.catchUpPolicy === 'AUTO'
                    ? 'batchDayWindow.recoveryVerifyTrigger'
                    : 'batchDayWindow.recoveryReconcile',
                )
              }}</el-button
            >
          </p>
        </template>
        <p v-else>{{ t('batchDayWindow.recoveryUnknown') }}</p>
        <el-button :loading="recoveryLoading" @click="refreshCatchUpStatus">{{
          t('batchDayWindow.recoveryRefresh')
        }}</el-button>
        <el-button
          v-if="recoveryStatus && !recoveryStatus.found"
          :disabled="
            writesFrozen || recoveryLoading || reconcileLoading || continueLoading || abandonLoading
          "
          :loading="abandonLoading"
          @click="abandonUnpreparedCatchUp"
          >{{ t('batchDayWindow.recoveryAbandon') }}</el-button
        >
        <el-button
          v-if="canContinueCatchUp"
          :disabled="
            writesFrozen || recoveryLoading || reconcileLoading || continueLoading || abandonLoading
          "
          :loading="continueLoading"
          @click="continueCatchUp"
          >{{ t('batchDayWindow.recoveryContinue') }}</el-button
        >
        <el-button
          v-if="
            recoveryStatus?.found &&
            ['COMPLETE', 'ABANDONED'].includes(recoveryStatus.operationStatus ?? '')
          "
          @click="acknowledgeCatchUp"
          >{{ t('batchDayWindow.recoveryAcknowledge') }}</el-button
        >
      </template>
    </SectionCard>

    <div class="batch-day-context" role="search">
      <div class="batch-day-context__field">
        <span>{{ t('batchDayWindow.queryBizDate') }}</span>
        <el-date-picker
          v-model="bizDateDraft"
          type="date"
          value-format="YYYY-MM-DD"
          :placeholder="t('batchDayWindow.queryBizDatePlaceholder')"
        />
      </div>
      <div class="batch-day-context__field">
        <span>{{ t('batchDayWindow.queryCalendar') }}</span>
        <el-select
          v-model="calendarDraft"
          filterable
          allow-create
          default-first-option
          :placeholder="t('batchDayWindow.selectCalendarPlaceholder')"
        >
          <el-option label="DEFAULT" value="DEFAULT" />
        </el-select>
      </div>
      <el-button type="primary" :loading="loading" @click="applyWindowQuery">
        {{ t('batchDayWindow.loadCalendar') }}
      </el-button>
    </div>

    <SectionCard v-if="window">
      <template #header>{{ t('batchDayWindow.windowStatus') }}</template>
      <div class="batch-day-milestones">
        <div class="batch-day-milestones__heading">
          <h3>{{ t('batchDayWindow.milestonesTitle') }}</h3>
          <span>{{ t('batchDayWindow.displayTimezone', { timezone: displayTimezone }) }}</span>
        </div>
        <ul class="batch-day-milestones__list">
          <li class="batch-day-milestones__item">
            <span>{{ t('batchDayWindow.currentTime') }}</span>
            <DatetimeText :value="window.currentSystemTime" />
          </li>
          <li class="batch-day-milestones__item">
            <span>{{ t('batchDayWindow.cutoff') }}</span>
            <DatetimeText :value="window.cutoffAt" />
          </li>
          <li class="batch-day-milestones__item">
            <span>{{ t('batchDayWindow.slaCutoff') }}</span>
            <DatetimeText :value="window.slaDeadlineAt" />
          </li>
          <li class="batch-day-milestones__item">
            <span>{{ t('batchDayWindow.lateWindowClosed') }}</span>
            <DatetimeText :value="window.lateArrivalWindowClosesAt" />
          </li>
        </ul>
        <p>{{ t('batchDayWindow.milestonesSnapshot') }}</p>
      </div>
      <el-descriptions :column="isMobile ? 1 : 2" border size="small">
        <el-descriptions-item :label="t('batchDayWindow.bizDate')">
          {{ window.bizDate }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayWindow.dayStatus')">
          {{
            window.dayStatus
              ? t(`batchDayGovernance.dayStatuses.${window.dayStatus}`, window.dayStatus)
              : '—'
          }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayWindow.secondsToCutoff')">
          {{ window.timeUntilCutoffSeconds ?? '—' }}
        </el-descriptions-item>
      </el-descriptions>
    </SectionCard>

    <SectionCard v-if="window">
      <template #header>{{ t('batchDayWindow.jobSummary') }}</template>
      <ListPageQueryBar
        :filter-busy="filterBusy"
        :refresh-busy="loading"
        @search="() => runSearch(() => {})"
        @reset="
          () =>
            runReset(() => {
              jobKeyword = ''
            })
        "
        @refresh="() => runRefresh(load)"
      >
        <el-form-item :label="t('batchDayWindow.colJob')">
          <el-input
            class="query-w-240"
            v-model="jobKeyword"
            clearable
            :placeholder="t('batchDayWindow.jobSearchPlaceholder')"
          />
        </el-form-item>
      </ListPageQueryBar>
      <el-table :data="pagedJobs" stripe border size="small" class="console-table">
        <template #empty>
          <ListEmptyState
            v-if="jobKeyword.trim()"
            filtered
            @reset="
              () =>
                runReset(() => {
                  jobKeyword = ''
                })
            "
          />
          <EmptyState v-else variant="empty" :description="t('common.noData')" :image-size="80" />
        </template>
        <el-table-column prop="jobCode" :label="t('batchDayWindow.colJob')" min-width="160">
          <template #default="{ row }">
            <CopyableText v-if="row.jobCode" :text="String(row.jobCode)" :copy-on-click="false">
              <router-link
                class="cell-link"
                :to="`/monitor/job-instances?jobCode=${row.jobCode}&startDate=${bizDate}&endDate=${bizDate}`"
              >
                {{ row.jobCode }}
              </router-link>
            </CopyableText>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="totalJobCount"
          :label="t('batchDayWindow.colTotalJob')"
          width="72"
          align="right"
        >
          <template #default="{ row }">
            <span :class="(row.totalJobCount ?? 0) > 0 ? 'cell-num-active' : 'cell-num-zero'">{{
              row.totalJobCount ?? 0
            }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="successJobCount"
          :label="t('batchDayWindow.colSuccessJob')"
          width="72"
          align="right"
        >
          <template #default="{ row }">
            <span :class="(row.successJobCount ?? 0) > 0 ? '' : 'cell-num-zero'">{{
              row.successJobCount ?? 0
            }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="failedJobCount"
          :label="t('batchDayWindow.colFailedJob')"
          width="72"
          align="right"
        >
          <template #default="{ row }">
            <span :class="(row.failedJobCount ?? 0) > 0 ? 'cell-num-danger' : 'cell-num-zero'">{{
              row.failedJobCount ?? 0
            }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="inFlightJobCount"
          :label="t('batchDayWindow.colInFlightJob')"
          width="88"
          align="right"
        >
          <template #default="{ row }">
            <span :class="(row.inFlightJobCount ?? 0) > 0 ? 'cell-num-active' : 'cell-num-zero'">{{
              row.inFlightJobCount ?? 0
            }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="catchupCount"
          :label="t('batchDayWindow.colCatchupJob')"
          width="88"
          align="right"
        >
          <template #default="{ row }">
            <span :class="(row.catchupCount ?? 0) > 0 ? 'cell-num-active' : 'cell-num-zero'">{{
              row.catchupCount ?? 0
            }}</span>
          </template>
        </el-table-column>
      </el-table>
      <TablePagerBar
        v-model:page="jobsPage"
        v-model:page-size="jobsPageSize"
        :total="filteredJobs.length"
      />
    </SectionCard>

    <SectionCard v-if="window">
      <template #header>{{ t('batchDayWindow.scheduledOccurrences') }}</template>
      <div class="batch-day-timeline__filters">
        <el-select
          v-model="occurrenceWorkflow"
          clearable
          filterable
          :placeholder="t('batchDayWindow.timelineWorkflowFilter')"
          :aria-label="t('batchDayWindow.timelineWorkflowFilter')"
        >
          <el-option
            v-for="code in occurrenceWorkflowOptions"
            :key="code"
            :label="code"
            :value="code"
          />
        </el-select>
        <el-select
          v-model="occurrenceStatus"
          clearable
          :placeholder="t('batchDayWindow.timelineStatusFilter')"
          :aria-label="t('batchDayWindow.timelineStatusFilter')"
        >
          <el-option
            v-for="status in occurrenceStatusOptions"
            :key="status"
            :label="occurrenceStatusLabel(status)"
            :value="status"
          />
        </el-select>
      </div>
      <p class="batch-day-timeline__hint">{{ t('batchDayWindow.timelineExplanation') }}</p>
      <p class="batch-day-timeline__hint">
        {{
          t('batchDayWindow.timelineCount', {
            shown: timelineShown.length,
            total: timeline.events.length,
          })
        }}
      </p>
      <p v-if="timeline.invalidOccurrences" class="batch-day-timeline__hint">
        {{ t('batchDayWindow.timelineInvalid', { count: timeline.invalidOccurrences }) }}
      </p>
      <el-timeline v-if="timelineShown.length" class="batch-day-timeline">
        <el-timeline-item
          v-for="(event, index) in timelineShown"
          :key="`${event.kind}-${event.time}-${index}`"
        >
          <DatetimeText :value="event.time" />
          <template
            v-if="(event.kind === 'scheduled' || event.kind === 'actual') && event.occurrence"
          >
            ·
            {{
              t(
                event.kind === 'actual'
                  ? 'batchDayWindow.colActualFire'
                  : 'batchDayWindow.colScheduledFire',
              )
            }}
            ·
            <el-button
              link
              type="primary"
              @click="occurrenceWorkflow = event.occurrence.workflowCode"
              >{{ event.occurrence.workflowCode }}</el-button
            >
            · {{ occurrenceStatusLabel(event.occurrence.occurrenceStatus) }}
            <template v-if="event.fire">
              · {{ t(`batchDayWindow.fireKinds.${event.fire.fireKind}`) }}</template
            >
          </template>
          <template v-else> · {{ timelineLabel(event.kind) }}</template>
        </el-timeline-item>
      </el-timeline>
      <el-table :data="pagedOccurrences" stripe border size="small" class="console-table">
        <template #empty>
          <EmptyState
            variant="empty"
            :description="t('batchDayWindow.noScheduledOccurrences')"
            :image-size="80"
          />
        </template>
        <el-table-column
          prop="workflowCode"
          :label="t('batchDayWindow.colWorkflow')"
          min-width="150"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.workflowCode" :text="String(row.workflowCode)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="scheduleVersion"
          :label="t('batchDayWindow.colScheduleVersion')"
          width="64"
          align="right"
        />
        <el-table-column
          prop="scheduledFireTime"
          :label="t('batchDayWindow.colScheduledFire')"
          width="156"
        >
          <template #default="{ row }">
            <DatetimeText :value="row.scheduledFireTime" />
          </template>
        </el-table-column>
        <el-table-column :label="t('batchDayWindow.colActualFire')" width="172">
          <template #default="{ row }">
            <template v-if="row.actualFires?.length">
              <div
                v-for="fire in row.actualFires"
                :key="`${fire.fireInstanceId}-${fire.refireCount}`"
              >
                <DatetimeText :value="fire.actualFireTime" /> ·
                {{ t(`batchDayWindow.fireKinds.${fire.fireKind}`) }}
              </div>
            </template>
            <span v-else>{{ t('batchDayWindow.actualFireUnknown') }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="occurrenceStatus"
          :label="t('batchDayWindow.colOccurrenceStatus')"
          width="116"
        >
          <template #default="{ row }">
            <el-tag :type="row.occurrenceStatus === 'CLOSED_DAY_REJECTED' ? 'danger' : 'info'">
              {{ occurrenceStatusLabel(row.occurrenceStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="requestId" :label="t('batchDayWindow.colRequestId')" width="124">
          <template #default="{ row }">
            <CopyableText v-if="row.requestId" :text="String(row.requestId)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="lastRejectionReason"
          :label="t('batchDayWindow.colRejectionReason')"
          min-width="140"
        >
          <template #default="{ row }">
            <CopyableText
              v-if="row.lastRejectionReason"
              :text="String(row.lastRejectionReason)"
              :copyable="false"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('batchDayWindow.occurrenceAction')" width="148" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="
                canOfferOccurrenceCatchUp(
                  row as ConsoleBatchDayWindowResponse['scheduledOccurrences'][number],
                )
              "
              size="small"
              plain
              type="primary"
              :icon="RotateCcw"
              :disabled="writesFrozen"
              @click="
                openOccurrenceCatchUp(
                  row as ConsoleBatchDayWindowResponse['scheduledOccurrences'][number],
                )
              "
            >
              {{ t('batchDayWindow.occurrenceCatchUp') }}
            </el-button>
            <span v-else-if="row.occurrenceStatus === 'CLOSED_DAY_REJECTED'" class="text-muted">
              {{ t('batchDayWindow.occurrenceApprovalRequired') }}
            </span>
          </template>
        </el-table-column>
      </el-table>
      <TablePagerBar
        v-model:page="occurrencesPage"
        v-model:page-size="occurrencesPageSize"
        :total="filteredOccurrences.length"
      />
    </SectionCard>

    <SectionCard v-else-if="loading">
      <el-skeleton :rows="6" animated />
    </SectionCard>

    <SectionCard v-else-if="!loading && !calendarCode">
      <EmptyState
        :title="t('batchDayWindow.selectCalendarTitle')"
        :description="t('batchDayWindow.selectCalendarDescription')"
      >
        <template v-if="canOpenPath('/governance/calendars')" #action>
          <el-button
            type="primary"
            plain
            @click="
              router.push({ path: '/governance/calendars', query: { fromPath: route.fullPath } })
            "
            >{{ t('batchDayWindow.goCalendars') }}</el-button
          >
        </template>
      </EmptyState>
    </SectionCard>

    <SectionCard v-else-if="!loading">
      <EmptyState :description="t('batchDayWindow.emptyDescription')" />
    </SectionCard>

    <FormDialog
      v-model:visible="catchupVisible"
      :title="t('batchDayWindow.dialogTitle')"
      size="sm"
      @closed="resetCatchup"
      :saving="catchupLoading"
      :submit-disabled="writesFrozen || recoveryBlocked || Boolean(recoveryKey)"
      :submit-text="t('batchDayWindow.dialogSubmit')"
      @submit="submitCatchup"
    >
      <el-form label-position="top">
        <el-form-item :label="t('batchDayWindow.fieldCalendar')">
          <el-input v-model="catchupForm.calendarCode" disabled />
        </el-form-item>
        <el-form-item :label="t('batchDayWindow.fieldJobCodes')">
          <el-input
            v-model="catchupJobCodesText"
            type="textarea"
            :rows="2"
            :placeholder="t('batchDayWindow.fieldJobCodesPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('batchDayWindow.fieldReason')">
          <el-input
            v-model="catchupForm.reason"
            type="textarea"
            :rows="2"
            :placeholder="t('batchDayWindow.fieldReasonPlaceholder')"
          />
        </el-form-item>
      </el-form>
    </FormDialog>

    <FormDialog
      v-model:visible="occurrenceCatchUpVisible"
      :title="t('batchDayWindow.occurrenceCatchUpTitle')"
      size="sm"
      :saving="occurrenceCatchUpLoading"
      :submit-disabled="writesFrozen || !occurrenceCatchUpReason.trim()"
      :submit-text="t('batchDayWindow.occurrenceCatchUpConfirm')"
      @submit="submitOccurrenceCatchUp"
    >
      <el-form label-position="top">
        <el-form-item :label="t('batchDayWindow.colWorkflow')">
          <el-input :model-value="selectedOccurrence?.occurrence.workflowCode" disabled />
        </el-form-item>
        <el-form-item :label="t('batchDayWindow.colScheduledFire')">
          <el-input :model-value="selectedOccurrence?.occurrence.scheduledFireTime" disabled />
        </el-form-item>
        <el-form-item :label="t('batchDayWindow.bizDate')">
          <el-input :model-value="selectedOccurrence?.occurrence.bizDate" disabled />
        </el-form-item>
        <el-form-item :label="t('batchDayWindow.occurrenceCatchUpReason')" required>
          <el-input
            v-model="occurrenceCatchUpReason"
            type="textarea"
            :rows="3"
            maxlength="1024"
            show-word-limit
          />
        </el-form-item>
      </el-form>
    </FormDialog>
    <BatchDayGovernanceDrawer
      v-if="canReadGovernance"
      v-model="governanceVisible"
      :calendar-code="calendarCode"
      :biz-date="bizDate"
      @changed="load"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import FormDialog from '@/components/common/FormDialog.vue'
  import BatchDayGovernanceDrawer from './components/BatchDayGovernanceDrawer.vue'
  import { computed, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useResponsive } from '@/composables/useResponsive'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import dayjs from 'dayjs'
  import { ChevronLeft, ChevronRight, RefreshCw as Refresh, RotateCcw } from '@lucide/vue'
  import { useRefreshAction } from '@/composables/useRefreshAction'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { workflowApi } from '@/api/workflow'

  const refresh = useRefreshAction()
  const { canManageSystem, canMutateConfig, hasPermission } = usePermission()
  const { writesFrozen } = useWriteAvailability()

  const { t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  import {
    abandonUnpreparedBatchDayCatchUp,
    continueBatchDayCatchUpRequest,
    getBatchDayCatchUpRequestStatus,
    launchBatchDayCatchUp,
    queryBatchDayWindow,
    reconcileBatchDayCatchUpRequest,
  } from '@/api/batchDays'
  import { useAuthStore } from '@/stores/auth'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { displayTimezone } from '@/constants/timezone'
  import { createIdempotencyKey } from '@/utils/idempotency'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { toPageResult } from '@/api/adapters'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import type { ConsoleBatchDayWindowResponse } from '@/types/console-api'
  import {
    batchDayTimeline,
    filterScheduledOccurrences,
    type BatchDayTimelineEvent,
  } from './batchDayTimeline'

  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const governanceVisible = ref(false)
  const canReadGovernance = computed(() =>
    [AUTHORITY_ROLES.ADMIN, AUTHORITY_ROLES.AUDITOR, AUTHORITY_ROLES.TENANT_ADMIN].some(
      hasPermission,
    ),
  )

  const bizDate = computed(() => (route.params.bizDate as string) || '')
  const calendarCode = computed(() => (route.query.calendarCode as string) || '')
  const bizDateDraft = ref(bizDate.value)
  const calendarDraft = ref(calendarCode.value || 'DEFAULT')

  const title = computed(() =>
    bizDate.value
      ? t('batchDayWindow.titleWithDate', { date: bizDate.value })
      : t('batchDayWindow.titleDefault'),
  )

  const loading = ref(false)
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loading)
  const window = ref<ConsoleBatchDayWindowResponse | null>(null)
  const jobKeyword = ref('')
  const occurrenceWorkflow = ref('')
  const occurrenceStatus = ref('')
  const occurrences = computed(() => window.value?.scheduledOccurrences ?? [])
  const occurrenceWorkflowOptions = computed(() =>
    [...new Set(occurrences.value.map((item) => item.workflowCode))].sort(),
  )
  const occurrenceStatusOptions = computed(() =>
    [...new Set(occurrences.value.map((item) => item.occurrenceStatus))].sort(),
  )
  const filteredOccurrences = computed(() =>
    filterScheduledOccurrences(occurrences.value, occurrenceWorkflow.value, occurrenceStatus.value),
  )
  const occurrencesPage = ref(1)
  const occurrencesPageSize = ref(15)
  const pagedOccurrences = computed(
    () =>
      toPageResult(filteredOccurrences.value, occurrencesPage.value, occurrencesPageSize.value)
        .records,
  )
  watch(filteredOccurrences, () => {
    occurrencesPage.value = 1
  })
  const timeline = computed(() =>
    window.value
      ? batchDayTimeline(window.value, filteredOccurrences.value)
      : { events: [], invalidOccurrences: 0 },
  )
  const timelineShown = computed(() => timeline.value.events.slice(0, 40))
  function timelineLabel(kind: BatchDayTimelineEvent['kind']) {
    const labels = {
      snapshot: 'timelineSnapshot',
      cutoff: 'cutoff',
      sla: 'slaCutoff',
      late: 'lateWindowClosed',
      scheduled: 'colScheduledFire',
      actual: 'colActualFire',
    } as const
    return t(`batchDayWindow.${labels[kind]}`)
  }
  watch([() => tenant.tenantId, bizDate, calendarCode], () => {
    occurrenceWorkflow.value = ''
    occurrenceStatus.value = ''
  })

  const filteredJobs = computed(() => {
    const list = window.value?.jobs ?? []
    const trimmedKeyword = jobKeyword.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (!k) return list
    return list.filter((job) => {
      const jobCodeText = String(job.jobCode ?? '')
      const normalizedJobCode = jobCodeText.toLowerCase()
      return normalizedJobCode.includes(k)
    })
  })
  const jobsPage = ref(1)
  const jobsPageSize = ref(15)
  const pagedJobs = computed(
    () => toPageResult(filteredJobs.value, jobsPage.value, jobsPageSize.value).records,
  )
  watch(filteredJobs, () => {
    jobsPage.value = 1
  })

  function occurrenceStatusLabel(status: string) {
    return t(`batchDayWindow.occurrenceStatuses.${status}`)
  }

  type CatchUpStatus = Awaited<ReturnType<typeof getBatchDayCatchUpRequestStatus>>
  const recoveryKey = ref('')
  const recoveryStatus = ref<CatchUpStatus | null>(null)
  const recoveryBlocked = ref(false)
  const recoveryLoading = ref(false)
  const reconcileLoading = ref(false)
  const continueLoading = ref(false)
  const abandonLoading = ref(false)
  const canContinueCatchUp = computed(() => {
    const status = recoveryStatus.value
    return Boolean(
      status?.found &&
      ['PREPARED', 'RUNNING'].includes(status.operationStatus ?? '') &&
      status.items.every((item) => item.status === 'PENDING' || item.status === 'ACCEPTED'),
    )
  })
  let recoverySequence = 0
  let catchupContextSequence = 0
  const recoveryScope = computed(() => {
    const actor = auth.userInfo?.username || ''
    if (!actor || !tenant.tenantId || !bizDate.value || !calendarCode.value.trim()) return ''
    const scopeKey = JSON.stringify([
      actor,
      tenant.tenantId,
      bizDate.value,
      calendarCode.value.trim(),
    ])
    return STORAGE_KEYS.batchDayCatchUpRecoveryPrefix + encodeURIComponent(scopeKey)
  })

  async function refreshCatchUpStatus() {
    const scope = recoveryScope.value
    const key = recoveryKey.value
    const tenantId = tenant.tenantId
    if (!scope || !key) return
    const sequence = ++recoverySequence
    recoveryLoading.value = true
    recoveryStatus.value = null
    try {
      const result = await getBatchDayCatchUpRequestStatus(tenantId, key)
      if (
        sequence === recoverySequence &&
        scope === recoveryScope.value &&
        key === recoveryKey.value
      ) {
        const matchesScope =
          result.tenantId === tenantId &&
          (!result.found ||
            (result.bizDate === bizDate.value && result.calendarCode === calendarCode.value.trim()))
        recoveryStatus.value = matchesScope ? result : null
      }
    } catch {
      // 查询失败不改变原请求结果，保留请求键供后续查询。
    } finally {
      if (sequence === recoverySequence) recoveryLoading.value = false
    }
  }

  async function reconcileCatchUp(jobCode: string) {
    const scope = recoveryScope.value
    const key = recoveryKey.value
    const tenantId = tenant.tenantId
    if (
      writesFrozen.value ||
      reconcileLoading.value ||
      continueLoading.value ||
      abandonLoading.value ||
      !scope ||
      !key ||
      !tenantId
    )
      return
    reconcileLoading.value = true
    try {
      await reconcileBatchDayCatchUpRequest(tenantId, key, jobCode)
    } catch {
      // 对账失败不改变未知结果，继续从原请求查询。
    } finally {
      reconcileLoading.value = false
      if (scope === recoveryScope.value && key === recoveryKey.value) await refreshCatchUpStatus()
    }
  }

  async function continueCatchUp() {
    const scope = recoveryScope.value
    const key = recoveryKey.value
    const tenantId = tenant.tenantId
    if (
      writesFrozen.value ||
      reconcileLoading.value ||
      continueLoading.value ||
      abandonLoading.value ||
      !canContinueCatchUp.value ||
      !scope ||
      !key ||
      !tenantId
    )
      return
    continueLoading.value = true
    try {
      await continueBatchDayCatchUpRequest(tenantId, key)
    } catch {
      // 结果不确定时保留原请求键并重新读取，不自动重发。
    } finally {
      continueLoading.value = false
      if (scope === recoveryScope.value && key === recoveryKey.value) await refreshCatchUpStatus()
    }
  }

  function restoreCatchUp() {
    ++catchupContextSequence
    ++recoverySequence
    recoveryLoading.value = false
    recoveryStatus.value = null
    recoveryKey.value = ''
    recoveryBlocked.value = !recoveryScope.value
    if (!recoveryScope.value) return
    try {
      const stored = localStorage.getItem(recoveryScope.value)
      if (stored !== null && !stored.trim()) throw new Error('invalid request key')
      recoveryKey.value = stored || ''
    } catch {
      recoveryBlocked.value = true
    }
    if (recoveryKey.value && canManageSystem.value) void refreshCatchUpStatus()
  }

  async function abandonUnpreparedCatchUp() {
    const scope = recoveryScope.value
    const key = recoveryKey.value
    const tenantId = tenant.tenantId
    const date = bizDate.value
    const calendar = calendarCode.value.trim()
    if (
      writesFrozen.value ||
      abandonLoading.value ||
      recoveryLoading.value ||
      reconcileLoading.value ||
      continueLoading.value ||
      !scope ||
      !key ||
      !recoveryStatus.value ||
      recoveryStatus.value.found
    )
      return
    try {
      await ElMessageBox.confirm(
        t('batchDayWindow.recoveryAbandonConfirm'),
        t('batchDayWindow.recoveryAbandon'),
        { type: 'warning' },
      )
    } catch {
      return
    }
    if (
      abandonLoading.value ||
      scope !== recoveryScope.value ||
      key !== recoveryKey.value ||
      !recoveryStatus.value ||
      recoveryStatus.value.found ||
      writesFrozen.value
    )
      return
    abandonLoading.value = true
    try {
      await abandonUnpreparedBatchDayCatchUp(tenantId, key, date, calendar)
    } catch {
      // 请求结果不确定时，保留原键并重新读取服务端状态。
    } finally {
      abandonLoading.value = false
      if (scope === recoveryScope.value && key === recoveryKey.value) await refreshCatchUpStatus()
    }
  }

  function acknowledgeCatchUp() {
    if (
      !recoveryStatus.value?.found ||
      !['COMPLETE', 'ABANDONED'].includes(recoveryStatus.value.operationStatus ?? '')
    )
      return
    try {
      if (localStorage.getItem(recoveryScope.value) !== recoveryKey.value)
        throw new Error('request changed')
      localStorage.removeItem(recoveryScope.value)
      recoveryKey.value = ''
      recoveryStatus.value = null
    } catch {
      recoveryBlocked.value = true
    }
  }

  watch([recoveryScope, canManageSystem], restoreCatchUp, { immediate: true })

  const catchupVisible = ref(false)
  const catchupLoading = ref(false)
  const catchupJobCodesText = ref('')
  const catchupForm = ref({
    calendarCode: '',
    reason: '',
  })
  const occurrenceCatchUpVisible = ref(false)
  const occurrenceCatchUpLoading = ref(false)
  const occurrenceCatchUpReason = ref('')
  const selectedOccurrence = ref<{
    tenantId: string
    occurrence: ConsoleBatchDayWindowResponse['scheduledOccurrences'][number]
  } | null>(null)

  function canOfferOccurrenceCatchUp(
    occurrence: ConsoleBatchDayWindowResponse['scheduledOccurrences'][number],
  ) {
    return (
      occurrence.occurrenceStatus === 'CLOSED_DAY_REJECTED' &&
      ['AUTO', 'MANUAL_APPROVAL'].includes(occurrence.catchUpPolicy) &&
      canMutateConfig.value
    )
  }

  function openOccurrenceCatchUp(
    occurrence: ConsoleBatchDayWindowResponse['scheduledOccurrences'][number],
  ) {
    if (writesFrozen.value || occurrence.occurrenceStatus !== 'CLOSED_DAY_REJECTED') return
    selectedOccurrence.value = { tenantId: tenant.tenantId, occurrence }
    occurrenceCatchUpReason.value = ''
    occurrenceCatchUpVisible.value = true
  }

  async function submitOccurrenceCatchUp() {
    const selection = selectedOccurrence.value
    const occurrence = selection?.occurrence
    const reason = occurrenceCatchUpReason.value.trim()
    const occurrenceCatchUpSubmissionIsBlocked =
      !selection ||
      !occurrence ||
      tenant.tenantId !== selection.tenantId ||
      !reason ||
      writesFrozen.value ||
      occurrenceCatchUpLoading.value
    if (occurrenceCatchUpSubmissionIsBlocked) return
    occurrenceCatchUpLoading.value = true
    try {
      const result = await workflowApi.catchUpScheduledOccurrence(occurrence.workflowDefinitionId, {
        tenantId: selection.tenantId,
        scheduledFireTime: occurrence.scheduledFireTime,
        bizDate: occurrence.bizDate,
        reason,
      })
      if (result.status === 'PENDING_APPROVAL') {
        ElMessage.success(
          t('batchDayWindow.occurrenceCatchUpApprovalCreated', {
            approvalId: result.approvalId || result.requestId,
          }),
        )
      } else {
        ElMessage.success(
          t('batchDayWindow.occurrenceCatchUpAccepted', { requestId: result.requestId }),
        )
      }
      occurrenceCatchUpVisible.value = false
      await load()
    } finally {
      occurrenceCatchUpLoading.value = false
    }
  }

  let windowReadSequence = 0
  async function load() {
    const sequence = ++windowReadSequence
    const tenantId = tenant.tenantId
    const bd = bizDate.value
    const cal = calendarCode.value.trim()
    window.value = null
    if (!tenantId || !bd || !cal) {
      loading.value = false
      return
    }
    loading.value = true
    const isCurrent = () =>
      sequence === windowReadSequence &&
      tenantId === tenant.tenantId &&
      bd === bizDate.value &&
      cal === calendarCode.value.trim()
    try {
      const result = await queryBatchDayWindow(tenantId, cal, bd)
      if (isCurrent()) window.value = result
    } catch {
      if (isCurrent()) window.value = null
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  function shiftBizDate(deltaDays: number) {
    const nextDate = bizDate.value ? dayjs(bizDate.value).add(deltaDays, 'day') : null
    if (!nextDate?.isValid()) return
    const cal = calendarCode.value.trim()
    void router.push({
      path: `/scheduler/batch-days/${nextDate.format('YYYY-MM-DD')}`,
      query: { ...route.query, ...(cal ? { calendarCode: cal } : {}) },
    })
  }

  function applyWindowQuery() {
    const date = bizDateDraft.value
    const value = calendarDraft.value.trim()
    if (!date || !value) {
      ElMessage.warning(t('batchDayWindow.missingQuery'))
      return
    }
    void router.replace({
      path: `/scheduler/batch-days/${date}`,
      query: { ...route.query, calendarCode: value },
    })
  }

  function openCatchup() {
    if (writesFrozen.value) return
    if (!calendarCode.value.trim()) {
      ElMessage.warning(t('batchDayWindow.missingCalendar'))
      return
    }
    catchupForm.value = {
      calendarCode: calendarCode.value.trim(),
      reason: '',
    }
    catchupJobCodesText.value = ''
    catchupVisible.value = true
  }

  function resetCatchup() {
    catchupJobCodesText.value = ''
    catchupForm.value.reason = ''
  }

  async function submitCatchup() {
    if (writesFrozen.value || recoveryBlocked.value || recoveryKey.value || catchupLoading.value)
      return
    const bd = bizDate.value
    const scope = recoveryScope.value
    const tenantId = tenant.tenantId
    if (!bd || !scope || !tenantId || catchupForm.value.calendarCode !== calendarCode.value.trim())
      return
    const raw = catchupJobCodesText.value.trim()
    let jobCodes: string[] | undefined
    if (raw) {
      const splitJobCodes = raw.split(/[,，\s]+/)
      const trimmedJobCodes = splitJobCodes.map((jobCode) => jobCode.trim())
      jobCodes = trimmedJobCodes.filter(Boolean)
    }

    let invalidField: string | undefined
    let maxLength = 128
    if (catchupForm.value.calendarCode.length > maxLength) {
      invalidField = 'batchDayWindow.fieldCalendar'
    } else if (jobCodes?.some((jobCode) => jobCode.length > maxLength)) {
      invalidField = 'batchDayWindow.fieldJobCodes'
    } else if (catchupForm.value.reason.length > 512) {
      invalidField = 'batchDayWindow.fieldReason'
      maxLength = 512
    }
    if (invalidField) {
      const fieldLabel = t(invalidField)
      const lengthMessage = t('common.maxLength', { max: maxLength })
      ElMessage.warning(`${fieldLabel}: ${lengthMessage}`)
      return
    }

    const key = createIdempotencyKey()
    try {
      if (localStorage.getItem(scope) !== null) {
        restoreCatchUp()
        return
      }
      localStorage.setItem(scope, key)
      if (localStorage.getItem(scope) !== key) throw new Error('request key not saved')
      recoveryKey.value = key
    } catch {
      recoveryBlocked.value = true
      return
    }
    const contextSequence = catchupContextSequence
    catchupLoading.value = true
    try {
      const res = await launchBatchDayCatchUp(
        bd,
        {
          tenantId,
          calendarCode: catchupForm.value.calendarCode,
          jobCodes,
          reason: catchupForm.value.reason || undefined,
        },
        key,
      )
      if (contextSequence !== catchupContextSequence || scope !== recoveryScope.value) return
      const n = res.items?.length ?? 0
      ElMessage.success(t('batchDayWindow.submitSuccess', { n }))
      catchupVisible.value = false
      if (scope === recoveryScope.value && key === recoveryKey.value) await refreshCatchUpStatus()
      await load()
    } catch {
      if (
        contextSequence === catchupContextSequence &&
        scope === recoveryScope.value &&
        key === recoveryKey.value
      ) {
        catchupVisible.value = false
        await refreshCatchUpStatus()
      }
    } finally {
      catchupLoading.value = false
    }
  }

  watch(recoveryScope, () => {
    catchupVisible.value = false
    resetCatchup()
  })

  useTenantReload(load)
  watch(
    () => tenant.tenantId,
    (value) => {
      if (!value) {
        ++windowReadSequence
        window.value = null
        loading.value = false
      }
    },
  )

  watch(
    () => tenant.tenantId,
    (tenantId) => {
      if (selectedOccurrence.value && selectedOccurrence.value.tenantId !== tenantId) {
        occurrenceCatchUpVisible.value = false
        selectedOccurrence.value = null
        occurrenceCatchUpReason.value = ''
      }
    },
  )

  watch([bizDate, calendarCode], () => {
    bizDateDraft.value = bizDate.value
    calendarDraft.value = calendarCode.value || 'DEFAULT'
    void load()
  })
</script>

<style scoped src="./BatchDayWindow.css"></style>
