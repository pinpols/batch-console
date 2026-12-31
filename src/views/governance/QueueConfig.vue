<template>
  <PageContainer>
    <SectionCard class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div class="hub-tabs-shell__actions">
            <el-button
              v-if="canMutateConfig"
              type="primary"
              :icon="Plus"
              :disabled="!hasTenant"
              @click="onCreateClick"
            >
              {{ activeCreateLabel }}
            </el-button>
          </div>
          <el-tabs
            :model-value="governancePath"
            class="pill-tabs pill-tabs--nav-only"
            @tab-change="onWorkspaceChange"
          >
            <el-tab-pane
              v-for="opt in governanceOptions"
              :key="opt.value"
              :label="opt.label"
              :name="opt.value"
            />
          </el-tabs>
        </div>

        <div class="workspace-card__panel">
          <div v-if="!hasTenant" class="governance-empty-state">
            <EmptyState :description="t('apiError.selectTenantFirst')" />
          </div>
          <template v-else>
            <el-alert
              v-if="loadError"
              class="governance-load-error"
              type="error"
              show-icon
              :closable="false"
              :title="t('queueConfig.loadError')"
            >
              <template #default>
                <el-button link type="primary" @click="loadActiveTab(true)">
                  {{ t('common.retry') }}
                </el-button>
              </template>
            </el-alert>

            <div v-if="activeTab === 'queues'" class="governance-pane">
              <GovernanceFilterBar
                v-model:keyword="kwDraft"
                v-model:enabled="enabledDraft"
                :keyword-placeholder="keywordPlaceholder"
                :filter-busy="filterBusy"
                :refresh-busy="loading"
                @search="onTabSearch"
                @reset="onTabReset"
                @refresh="() => runRefresh(load)"
              />
              <el-table
                v-loading="loading"
                :data="pagedQueues.records"
                stripe
                border
                size="small"
                highlight-current-row
                class="console-table"
              >
                <template #empty>
                  <ListEmptyState v-if="listFilterActive" filtered @reset="onTabReset" />
                  <EmptyState
                    v-else
                    variant="empty"
                    :description="t('queueConfig.emptyQueues')"
                    :image-size="80"
                  >
                    <template v-if="canMutateConfig" #action>
                      <el-button type="primary" :icon="Plus" @click="openQueueCreate">{{
                        activeCreateLabel
                      }}</el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="queueCode"
                  :label="t('queueConfig.colQueueCode')"
                  min-width="140"
                >
                  <template #default="{ row }"><CopyableText :text="row.queueCode" /></template>
                </el-table-column>
                <el-table-column
                  prop="queueName"
                  :label="t('queueConfig.colQueueName')"
                  min-width="130"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.queueName" :text="row.queueName" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="queueType"
                  :label="t('queueConfig.colQueueType')"
                  width="112"
                >
                  <template #default="{ row }">
                    {{ row.queueType ? t(`enum.queueType.${row.queueType}`, row.queueType) : '—' }}
                  </template>
                </el-table-column>
                <el-table-column
                  prop="fairShareGroup"
                  :label="t('queueConfig.colFairShareGroup')"
                  min-width="110"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.fairShareGroup" :text="row.fairShareGroup" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="concurrentCap"
                  :label="t('queueConfig.colConcurrentCap')"
                  width="86"
                />
                <el-table-column
                  prop="burstLimit"
                  :label="t('queueConfig.colBurstLimit')"
                  width="86"
                />
                <DatetimeColumn prop="updatedAt" :label="t('queueConfig.colUpdatedAt')" />
                <el-table-column :label="t('queueConfig.colEnabled')" width="76">
                  <template #default="{ row }">
                    <el-switch
                      :model-value="row.enabled"
                      :loading="togglingKey === `queue-${row.id}`"
                      :disabled="!canMutateConfig"
                      inline-prompt
                      :active-text="t('queueConfig.switchOn')"
                      :inactive-text="t('queueConfig.switchOff')"
                      @change="toggleQueue(row as GovernanceQueueRow)"
                    />
                  </template>
                </el-table-column>
                <el-table-column
                  :label="t('fileTemplateList.colActions')"
                  width="100"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <el-button
                      v-if="canMutateConfig"
                      type="primary"
                      plain
                      size="small"
                      :icon="Edit"
                      :disabled="!row?.queueCode"
                      @click="openQueueEdit(row as GovernanceQueueRow)"
                    >
                      {{ t('common.edit') }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
              <TablePagerBar
                :page="pageQueues"
                :page-size="pageSize"
                :total="pagedQueues.total"
                @update:page="(p) => (pageQueues = p)"
                @update:page-size="onAnyPageSize"
              />
            </div>

            <div v-else-if="activeTab === 'windows'" class="governance-pane">
              <GovernanceFilterBar
                v-model:keyword="kwDraft"
                v-model:enabled="enabledDraft"
                :keyword-placeholder="keywordPlaceholder"
                :filter-busy="filterBusy"
                :refresh-busy="loading"
                @search="onTabSearch"
                @reset="onTabReset"
                @refresh="() => runRefresh(load)"
              />
              <WindowOverlapTimeline
                :windows="filteredWindows"
                :can-edit="canMutateConfig"
                @select="openWindowEdit"
              />
              <el-table
                v-loading="loading"
                :data="pagedWindows.records"
                stripe
                border
                size="small"
                highlight-current-row
                class="console-table"
              >
                <template #empty>
                  <ListEmptyState v-if="listFilterActive" filtered @reset="onTabReset" />
                  <EmptyState
                    v-else
                    variant="empty"
                    :description="t('queueConfig.emptyWindows')"
                    :image-size="80"
                  >
                    <template v-if="canMutateConfig" #action>
                      <el-button type="primary" :icon="Plus" @click="openWindowCreate">{{
                        activeCreateLabel
                      }}</el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="windowCode"
                  :label="t('queueConfig.colWindowCode')"
                  min-width="128"
                >
                  <template #default="{ row }"><CopyableText :text="row.windowCode" /></template>
                </el-table-column>
                <el-table-column
                  prop="windowName"
                  :label="t('queueConfig.colWindowName')"
                  min-width="120"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.windowName" :text="row.windowName" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="startTime"
                  :label="t('queueConfig.colStartTime')"
                  width="80"
                />
                <el-table-column prop="endTime" :label="t('queueConfig.colEndTime')" width="80" />
                <el-table-column
                  prop="endStrategy"
                  :label="t('queueConfig.fieldEndStrategy')"
                  width="132"
                >
                  <template #default="{ row }">
                    {{
                      row.endStrategy
                        ? t(`enum.endStrategy.${row.endStrategy}`, row.endStrategy)
                        : '—'
                    }}
                  </template>
                </el-table-column>
                <el-table-column
                  prop="outOfWindowAction"
                  :label="t('queueConfig.colOutOfWindow')"
                  width="128"
                >
                  <template #default="{ row }">
                    {{
                      row.outOfWindowAction
                        ? t(
                            `enum.outOfWindowAction.${row.outOfWindowAction}`,
                            row.outOfWindowAction,
                          )
                        : '—'
                    }}
                  </template>
                </el-table-column>
                <DatetimeColumn prop="updatedAt" :label="t('queueConfig.colUpdatedAt')" />
                <el-table-column :label="t('queueConfig.colEnabled')" width="72">
                  <template #default="{ row }">
                    <el-switch
                      :model-value="row.enabled"
                      :loading="togglingKey === `window-${row.id}`"
                      :disabled="!canMutateConfig"
                      inline-prompt
                      :active-text="t('queueConfig.switchOn')"
                      :inactive-text="t('queueConfig.switchOff')"
                      @change="toggleWindow(row as GovernanceBatchWindowRow)"
                    />
                  </template>
                </el-table-column>
                <el-table-column
                  :label="t('fileTemplateList.colActions')"
                  width="100"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <el-button
                      v-if="canMutateConfig"
                      type="primary"
                      plain
                      size="small"
                      :icon="Edit"
                      :disabled="!row?.windowCode"
                      @click="openWindowEdit(row as GovernanceBatchWindowRow)"
                    >
                      {{ t('common.edit') }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
              <TablePagerBar
                :page="pageWindows"
                :page-size="pageSize"
                :total="pagedWindows.total"
                @update:page="(p) => (pageWindows = p)"
                @update:page-size="onAnyPageSize"
              />
            </div>

            <div v-else class="governance-pane">
              <GovernanceFilterBar
                v-model:keyword="kwDraft"
                v-model:enabled="enabledDraft"
                :keyword-placeholder="keywordPlaceholder"
                :filter-busy="filterBusy"
                :refresh-busy="loading"
                @search="onTabSearch"
                @reset="onTabReset"
                @refresh="() => runRefresh(load)"
              />
              <el-table
                v-loading="loading"
                :data="pagedCalendars.records"
                stripe
                border
                size="small"
                highlight-current-row
                class="console-table"
              >
                <template #empty>
                  <ListEmptyState v-if="listFilterActive" filtered @reset="onTabReset" />
                  <EmptyState
                    v-else
                    variant="empty"
                    :description="t('queueConfig.emptyCalendars')"
                    :image-size="80"
                  >
                    <template v-if="canMutateConfig" #action>
                      <el-button type="primary" :icon="Plus" @click="openCalendarCreate">{{
                        activeCreateLabel
                      }}</el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="calendarCode"
                  :label="t('queueConfig.colCalendarCode')"
                  min-width="132"
                >
                  <template #default="{ row }"><CopyableText :text="row.calendarCode" /></template>
                </el-table-column>
                <el-table-column
                  prop="calendarName"
                  :label="t('queueConfig.colCalendarName')"
                  min-width="160"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.calendarName" :text="row.calendarName" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column prop="timezone" :label="t('queueConfig.colTimezone')" width="120">
                  <template #default="{ row }">
                    <CopyableText v-if="row.timezone" :text="row.timezone" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <DatetimeColumn prop="updatedAt" :label="t('queueConfig.colUpdatedAt')" />
                <el-table-column :label="t('queueConfig.colHolidays')" width="136">
                  <template #default="{ row }">
                    <div class="table-actions">
                      <el-button
                        size="small"
                        plain
                        type="primary"
                        :icon="CalendarDays"
                        @click="openHolidays(row as GovernanceCalendarRow)"
                      >
                        {{ t('queueConfig.viewHolidays') }}
                      </el-button>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column :label="t('queueConfig.colEnabled')" width="72">
                  <template #default="{ row }">
                    <el-switch
                      :model-value="row.enabled"
                      :loading="togglingKey === `calendar-${row.id}`"
                      :disabled="!canMutateConfig"
                      inline-prompt
                      :active-text="t('queueConfig.switchOn')"
                      :inactive-text="t('queueConfig.switchOff')"
                      @change="toggleCalendar(row as GovernanceCalendarRow)"
                    />
                  </template>
                </el-table-column>
                <el-table-column
                  :label="t('fileTemplateList.colActions')"
                  width="100"
                  fixed="right"
                >
                  <template #default="{ row }">
                    <el-button
                      v-if="canMutateConfig"
                      type="primary"
                      plain
                      size="small"
                      :icon="Edit"
                      :disabled="!row?.calendarCode"
                      @click="openCalendarEdit(row as GovernanceCalendarRow)"
                    >
                      {{ t('common.edit') }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
              <TablePagerBar
                :page="pageCalendars"
                :page-size="pageSize"
                :total="pagedCalendars.total"
                @update:page="(p) => (pageCalendars = p)"
                @update:page-size="onAnyPageSize"
              />
            </div>
          </template>
        </div>
      </div>
    </SectionCard>

    <DetailDrawer
      v-model:visible="holidayDrawerVisible"
      :title="holidayDrawerTitle"
      size="680px"
      destroy-on-close
    >
      <div class="config-toolbar">
        <el-button
          v-if="canMutateConfig"
          type="primary"
          :icon="Plus"
          :disabled="!currentCalendarId"
          @click="openHolidayCreate"
        >
          {{ t('common.create') }}
        </el-button>
      </div>
      <el-alert
        v-if="holidayError"
        type="error"
        :closable="false"
        show-icon
        :title="t('queueConfig.holidayLoadError')"
      >
        <el-button size="small" @click="reloadCurrentHolidays">{{ t('common.retry') }}</el-button>
      </el-alert>
      <p v-else-if="holidayLoading">{{ t('common.loading') }}</p>
      <HolidayMonthView v-else-if="holidayLoaded" :records="holidays" />
      <el-table
        v-loading="holidayLoading"
        :data="pagedHolidays.records"
        stripe
        border
        size="small"
        highlight-current-row
        class="console-table"
      >
        <template #empty>
          <EmptyState
            v-if="holidayError"
            variant="error"
            :description="t('queueConfig.holidayLoadError')"
            :image-size="80"
          />
          <EmptyState v-else variant="empty" :description="t('common.noData')" :image-size="80" />
        </template>
        <el-table-column
          prop="holidayDate"
          :label="t('queueConfig.holidayColDate')"
          min-width="130"
        />
        <el-table-column
          prop="holidayName"
          :label="t('queueConfig.holidayColName')"
          min-width="160"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.holidayName" :text="row.holidayName" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="holidayType" :label="t('queueConfig.holidayColType')" width="140">
          <template #default="{ row }">
            {{ row.holidayType ? t(`enum.dayType.${row.holidayType}`, row.holidayType) : '—' }}
          </template>
        </el-table-column>
        <el-table-column
          v-if="canMutateConfig"
          :label="t('fileTemplateList.colActions')"
          width="170"
          fixed="right"
        >
          <template #default="{ row }">
            <div class="table-actions">
              <el-button
                type="primary"
                plain
                size="small"
                :icon="Edit"
                @click="openHolidayEdit(row as GovernanceCalendarHolidayRow)"
              >
                {{ t('common.edit') }}
              </el-button>
              <el-button
                type="danger"
                plain
                size="small"
                :icon="Delete"
                @click="deleteHoliday(row as GovernanceCalendarHolidayRow)"
              >
                {{ t('common.delete') }}
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <TablePagerBar
        :page="holidayPage"
        :page-size="holidayPageSize"
        :total="pagedHolidays.total"
        :page-sizes="[holidayPageSize]"
        hide-when-single-page
        @update:page="(p) => (holidayPage = p)"
        @update:page-size="onHolidayPageSize"
      />
    </DetailDrawer>

    <GovernanceQueueEditor
      v-model="queueDialogVisible"
      :queue-form="queueForm"
      :queue-editing-id="queueEditingId"
      :errors="queueValidationErrors"
      :saving="saving"
      @save="saveQueue"
    />

    <GovernanceWindowEditor
      v-model="windowDialogVisible"
      :window-form="windowForm"
      :window-editing-id="windowEditingId"
      :saving="saving"
      @save="saveWindow"
    />

    <GovernanceCalendarEditor
      v-model="calendarDialogVisible"
      :calendar-form="calendarForm"
      :calendar-editing-id="calendarEditingId"
      :saving="saving"
      @save="saveCalendar"
    />

    <FormDialog
      v-model:visible="holidayDialogVisible"
      :title="
        holidayEditingId == null
          ? t('queueConfig.holidayCreateTitle')
          : t('queueConfig.holidayEditTitle')
      "
      size="sm"
      destroy-on-close
      :saving="saving"
      @submit="saveHoliday"
    >
      <el-form :model="holidayForm" label-position="top">
        <el-form-item
          :label="
            holidayEditingId == null
              ? t('queueConfig.fieldBizDates')
              : t('queueConfig.fieldBizDate')
          "
          required
        >
          <template v-if="holidayEditingId == null">
            <el-date-picker
              v-model="holidayForm.bizDates"
              class="query-w-full"
              type="dates"
              value-format="YYYY-MM-DD"
              :placeholder="t('queueConfig.fieldBizDatesPlaceholder')"
            />
            <div class="holiday-batch-hint">
              {{ t('queueConfig.holidayBatchHint', { count: holidayForm.bizDates.length }) }}
            </div>
            <div v-if="holidayForm.bizDates.length > 0" class="holiday-batch-tags">
              <el-tag
                v-for="date in holidayForm.bizDates"
                :key="date"
                size="small"
                closable
                @close="removeSelectedHolidayDate(date)"
              >
                {{ date }}
              </el-tag>
            </div>
          </template>
          <el-date-picker
            v-else
            v-model="holidayForm.bizDate"
            class="query-w-full"
            type="date"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item :label="t('queueConfig.fieldDayType')" required
          ><MetaSelect v-model="holidayForm.dayType" enum-key="dayType" class="query-w-full"
        /></el-form-item>
        <el-form-item :label="t('queueConfig.fieldHolidayName')"
          ><el-input v-model="holidayForm.holidayName" maxlength="128"
        /></el-form-item>
        <el-form-item :label="t('queueConfig.fieldDescription')"
          ><el-input
            v-model="holidayForm.description"
            type="textarea"
            maxlength="512"
            show-word-limit
        /></el-form-item>
      </el-form>
    </FormDialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import {
    filterGovernanceQueues,
    filterGovernanceWindows,
    filterGovernanceCalendars,
  } from './governanceListFilters'
  import { computed, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { CalendarDays, Trash2 as Delete, Pencil as Edit, Plus } from '@lucide/vue'

  const { t } = useI18n({ useScope: 'global' })
  import { toPageResult } from '@/api/adapters'
  import {
    governanceApi,
    type GovernanceBatchWindowRow,
    type GovernanceCalendarHolidayRow,
    type GovernanceCalendarRow,
    type GovernanceQueueRow,
  } from '@/api/governance'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import PageContainer from '@/components/common/PageContainer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import GovernanceQueueEditor from './GovernanceQueueEditor.vue'
  import GovernanceCalendarEditor from './GovernanceCalendarEditor.vue'
  import { usePermission } from '@/composables/usePermission'
  import SectionCard from '@/components/common/SectionCard.vue'
  // 三类治理资源的写接口均为 ROLE_ADMIN;租户管理员仅可读取业务日历。
  const { canAccess, canWriteSystem: canMutateConfig } = usePermission()
  // 计数字段按后端 int32 上限约束，避免超界值在 Jackson 反序列化阶段返回 400。
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import GovernanceFilterBar from './components/GovernanceFilterBar.vue'
  import HolidayMonthView from './HolidayMonthView.vue'
  import GovernanceWindowEditor from './GovernanceWindowEditor.vue'
  import WindowOverlapTimeline from './WindowOverlapTimeline.vue'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { clampPage } from './queueConfigSupport'
  import { useQueueConfigHolidays } from './useQueueConfigHolidays'
  import { useQueryClient, type QueryClient } from '@tanstack/vue-query'
  import {
    createGovernanceBatchWindow,
    createGovernanceCalendar,
  } from '@/composables/governanceResourceMutations'
  import {
    buildCalendarSavePayload,
    buildQueueSavePayload,
    buildWindowSavePayload,
    calendarRowToForm,
    createEmptyCalendarForm,
    createEmptyQueueForm,
    createEmptyWindowForm,
    queueRowToForm,
    windowRowToForm,
  } from './queueConfigForms'

  const tenant = useTenantStore()
  const hasTenant = computed(() => Boolean(tenant.tenantId?.trim()))
  const loadScope = useTenantRequestScope()
  let queryClient: QueryClient | null = null
  try {
    queryClient = useQueryClient()
  } catch {
    queryClient = null
  }
  const listRemote = ref(false)
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(listRemote)
  const loading = ref(false)
  const togglingKey = ref('')
  const loadError = ref<unknown>(null)
  // P2 IA 拆分:route.meta.mode 限定本页只显示某一类资源
  const route = useRoute()
  const router = useRouter()
  const governancePath = computed(() => route.path)
  const governanceOptions = computed(() => {
    const calendars = { label: t('queueConfig.sectionCalendars'), value: '/governance/calendars' }
    if (!canAccess('ADMIN')) return [calendars]
    return [
      { label: t('queueConfig.sectionQueues'), value: '/governance/queues' },
      { label: t('queueConfig.sectionWindows'), value: '/governance/windows' },
      calendars,
    ]
  })
  function onWorkspaceChange(value: string | number | boolean) {
    const path = String(value)
    if (path !== route.path) void router.push({ path, query: route.query })
  }
  const mode = computed<'queues' | 'windows' | 'calendars' | 'all'>(
    () => (route.meta?.mode as 'queues' | 'windows' | 'calendars' | undefined) ?? 'all',
  )

  const activeTab = ref<'queues' | 'windows' | 'calendars'>(
    mode.value === 'windows' ? 'windows' : mode.value === 'calendars' ? 'calendars' : 'queues',
  )
  watch(mode, (next) => {
    if (next !== 'all') activeTab.value = next
  })
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, [
    '/governance/queues',
    '/governance/windows',
    '/governance/calendars',
  ])
  watch(
    [() => route.query.tab, isOwnedActive],
    ([rawTab, ownedActive]) => {
      if (!ownedActive) return
      const pathMap: Record<string, string> = {
        queues: '/governance/queues',
        windows: '/governance/windows',
        calendars: '/governance/calendars',
      }
      const key = typeof rawTab === 'string' ? rawTab : ''
      const target = pathMap[key]
      if (target && target !== route.path && mode.value !== 'all') {
        const nextQuery = { ...route.query }
        delete nextQuery.tab
        void router.replace({ path: target, query: nextQuery })
      } else if (key === 'queues' || key === 'windows' || key === 'calendars') {
        activeTab.value = key
      }
    },
    { immediate: true },
  )

  // PageHeader 右上"新建"按钮按当前 tab 切换文案与动作
  const activeCreateLabel = computed(() => {
    if (activeTab.value === 'queues') return t('queueConfig.actionCreateQueue')
    if (activeTab.value === 'windows') return t('queueConfig.actionCreateWindow')
    return t('queueConfig.actionCreateCalendar')
  })
  function onCreateClick() {
    if (!canMutateConfig.value || !hasTenant.value) return
    if (activeTab.value === 'queues') openQueueCreate()
    else if (activeTab.value === 'windows') openWindowCreate()
    else openCalendarCreate()
  }
  const kwDraft = ref('')
  const enabledDraft = ref<boolean | undefined>(undefined)
  const kwApplied = ref('')
  const enabledApplied = ref<boolean | undefined>(undefined)
  const listFilterActive = computed(
    () => !!(kwApplied.value.trim() || enabledApplied.value !== undefined),
  )
  const queues = ref<GovernanceQueueRow[]>([])
  const windows = ref<GovernanceBatchWindowRow[]>([])
  const calendars = ref<GovernanceCalendarRow[]>([])
  const queueDialogVisible = ref(false)
  const windowDialogVisible = ref(false)
  const calendarDialogVisible = ref(false)
  const queueEditingId = ref<number | null>(null)
  const windowEditingId = ref<number | null>(null)
  const calendarEditingId = ref<number | null>(null)
  const saving = ref(false)
  const pageSize = ref(15)
  const pageQueues = ref(1)
  const pageWindows = ref(1)
  const pageCalendars = ref(1)

  const queueForm = reactive(createEmptyQueueForm())
  const showQueueValidation = ref(false)
  const queueValidationErrors = computed(() => ({
    queueCode:
      showQueueValidation.value && queueEditingId.value == null && !queueForm.queueCode.trim()
        ? t('queueConfig.requiredField', { label: t('queueConfig.fieldQueueCode') })
        : '',
    queueType:
      showQueueValidation.value && !queueForm.queueType.trim()
        ? t('queueConfig.requiredField', { label: t('queueConfig.fieldQueueType') })
        : '',
  }))

  const windowForm = reactive(createEmptyWindowForm())
  const calendarForm = reactive(createEmptyCalendarForm())

  function requireField(value: string, labelKey: string) {
    const text = value.trim()
    if (!text) throw new Error(t('queueConfig.requiredField', { label: t(labelKey) }))
    return text
  }

  function handleValidationError(err: unknown) {
    if (err instanceof Error) ElMessage.warning(userErrorMessage(err))
  }

  const {
    holidays,
    holidayLoading,
    holidayLoaded,
    holidayError,
    holidayDrawerVisible,
    holidayDrawerTitle,
    currentCalendarId,
    holidayDialogVisible,
    holidayEditingId,
    holidayPage,
    holidayPageSize,
    holidayForm,
    pagedHolidays,
    onHolidayPageSize,
    openHolidays,
    openHolidayCreate,
    openHolidayEdit,
    removeSelectedHolidayDate,
    reloadCurrentHolidays,
    saveHoliday,
    deleteHoliday,
  } = useQueueConfigHolidays({
    canMutateConfig,
    saving,
    requireField,
    handleValidationError,
    t,
  })

  const keywordPlaceholder = computed(() => {
    if (activeTab.value === 'windows') return t('queueConfig.keywordWindows')
    if (activeTab.value === 'calendars') return t('queueConfig.keywordCalendars')
    return t('queueConfig.keywordQueues')
  })

  function resetListPages() {
    pageQueues.value = 1
    pageWindows.value = 1
    pageCalendars.value = 1
  }

  function onTabSearch() {
    return runSearch(() => {
      kwApplied.value = kwDraft.value.trim()
      enabledApplied.value = enabledDraft.value
      resetListPages()
    })
  }

  function onTabReset() {
    return runReset(() => {
      kwDraft.value = ''
      enabledDraft.value = undefined
      kwApplied.value = ''
      enabledApplied.value = undefined
      resetListPages()
    })
  }

  function onAnyPageSize(s: number) {
    pageSize.value = s
    resetListPages()
  }

  const filteredQueues = computed(() =>
    filterGovernanceQueues(queues.value, kwApplied.value, enabledApplied.value),
  )
  const filteredWindows = computed(() =>
    filterGovernanceWindows(windows.value, kwApplied.value, enabledApplied.value),
  )
  const filteredCalendars = computed(() =>
    filterGovernanceCalendars(calendars.value, kwApplied.value, enabledApplied.value),
  )

  const pagedQueues = computed(() =>
    toPageResult(filteredQueues.value, pageQueues.value, pageSize.value),
  )
  const pagedWindows = computed(() =>
    toPageResult(filteredWindows.value, pageWindows.value, pageSize.value),
  )
  const pagedCalendars = computed(() =>
    toPageResult(filteredCalendars.value, pageCalendars.value, pageSize.value),
  )

  watch([filteredQueues, pageSize], () =>
    clampPage(pageQueues, filteredQueues.value.length, pageSize.value),
  )
  watch([filteredWindows, pageSize], () =>
    clampPage(pageWindows, filteredWindows.value.length, pageSize.value),
  )
  watch([filteredCalendars, pageSize], () =>
    clampPage(pageCalendars, filteredCalendars.value.length, pageSize.value),
  )

  // 按当前 tab 懒加载:首屏 / 切租户只拉可见 tab 的数据,切 tab 时按需拉并缓存,
  // 避免原先一次性 Promise.all 拉 queues+windows+calendars 三子域拖慢首屏(routed 子页只显 1 个 tab 更明显)。
  const loadedTabs = ref(new Set<string>())

  async function loadActiveTab(force = false) {
    const scope = loadScope.begin()
    const tab = activeTab.value
    loadError.value = null
    if (!scope.tenantId) {
      loading.value = false
      return
    }
    if (!force && loadedTabs.value.has(tab)) return
    loading.value = true
    try {
      if (tab === 'queues') {
        const rows = await governanceApi.listQueues(scope.tenantId)
        if (!loadScope.isCurrent(scope)) return
        queues.value = rows
      } else if (tab === 'windows') {
        const rows = await governanceApi.listBatchWindows(scope.tenantId)
        if (!loadScope.isCurrent(scope)) return
        windows.value = rows
      } else if (tab === 'calendars') {
        const rows = await governanceApi.listCalendars(scope.tenantId)
        if (!loadScope.isCurrent(scope)) return
        calendars.value = rows
      }
      loadedTabs.value.add(tab)
    } catch (error) {
      if (loadScope.isCurrent(scope)) loadError.value = error
    } finally {
      if (loadScope.isCurrent(scope)) loading.value = false
    }
  }

  // 保留 load 名字给 useTenantReload / 刷新按钮 / 保存后刷新:清缓存并强制重载当前 tab。
  async function load() {
    loadedTabs.value.clear()
    await loadActiveTab(true)
  }

  // 切租户或清空租户时同步重置状态并失效在途请求，避免残留红错或跨租户旧行。
  watch(
    () => tenant.tenantId,
    () => {
      loadScope.begin()
      loadedTabs.value.clear()
      queues.value = []
      windows.value = []
      calendars.value = []
      loadError.value = null
      loading.value = false
      queueDialogVisible.value = false
      windowDialogVisible.value = false
      calendarDialogVisible.value = false
    },
    { flush: 'sync' },
  )

  // 切 tab 时按需懒加载(命中缓存则不重复请求)。
  watch(activeTab, () => {
    void loadActiveTab()
  })

  /** 三种 toggle 的共同骨架:确认 → 调 API → 回写 row.enabled。 */
  async function confirmAndToggle(
    label: string,
    rowId: number | undefined,
    enabledNext: boolean,
    togglingId: string,
    apiCall: () => Promise<unknown>,
    onSuccess: () => void,
  ) {
    if (!canMutateConfig.value || !rowId) return
    try {
      const action = enabledNext ? t('queueConfig.enable') : t('queueConfig.disable')
      await confirmDanger({
        reversible: true,
        verb: action,
        target: `「${label}」`,
        consequence: enabledNext
          ? t('queueConfig.enableConsequence')
          : t('queueConfig.disableConsequence'),
        confirmButtonText: t('queueConfig.confirmToggle', { action }),
      })
    } catch {
      return
    }
    togglingKey.value = togglingId
    try {
      await apiCall()
      onSuccess()
      const action = enabledNext ? t('queueConfig.enable') : t('queueConfig.disable')
      ElMessage.success(t('queueConfig.toggleSuccess', { label, action }))
    } finally {
      togglingKey.value = ''
    }
  }

  function toggleQueue(row: GovernanceQueueRow) {
    const next = !row.enabled
    const targetLabel = t('queueConfig.queueLabel', { code: row.queueCode })
    return confirmAndToggle(
      targetLabel,
      row.id,
      next,
      `queue-${row.id}`,
      () => governanceApi.toggleQueue(row.id, row.tenantId ?? tenant.tenantId, next),
      () => (row.enabled = next),
    )
  }

  function toggleWindow(row: GovernanceBatchWindowRow) {
    const next = !row.enabled
    const targetLabel = t('queueConfig.windowLabel', { code: row.windowCode })
    return confirmAndToggle(
      targetLabel,
      row.id,
      next,
      `window-${row.id}`,
      () => governanceApi.toggleBatchWindow(row.id, row.tenantId ?? tenant.tenantId, next),
      () => (row.enabled = next),
    )
  }

  function toggleCalendar(row: GovernanceCalendarRow) {
    const next = !row.enabled
    const targetLabel = t('queueConfig.calendarLabel', { code: row.calendarCode })
    return confirmAndToggle(
      targetLabel,
      row.id,
      next,
      `calendar-${row.id}`,
      () => governanceApi.toggleCalendar(row.id, row.tenantId ?? tenant.tenantId, next),
      () => (row.enabled = next),
    )
  }

  function openQueueCreate() {
    if (!canMutateConfig.value) return
    queueEditingId.value = null
    showQueueValidation.value = false
    Object.assign(queueForm, createEmptyQueueForm())
    queueDialogVisible.value = true
  }

  function openQueueEdit(row: GovernanceQueueRow) {
    if (!canMutateConfig.value) return
    queueEditingId.value = row.id
    showQueueValidation.value = false
    Object.assign(queueForm, queueRowToForm(row))
    queueDialogVisible.value = true
  }

  async function saveQueue() {
    if (!canMutateConfig.value) return
    showQueueValidation.value = true
    saving.value = true
    try {
      const payload = buildQueueSavePayload(
        queueForm,
        tenant.tenantId,
        queueEditingId.value,
        requireField,
      )
      if (queueEditingId.value == null) await governanceApi.createQueue(payload)
      else await governanceApi.updateQueue(queueEditingId.value, payload)
      ElMessage.success(t('fileTemplateList.saveSuccess'))
      queueDialogVisible.value = false
      await load()
    } catch (err) {
      handleValidationError(err)
    } finally {
      saving.value = false
    }
  }

  function openWindowCreate() {
    if (!canMutateConfig.value) return
    windowEditingId.value = null
    Object.assign(windowForm, createEmptyWindowForm())
    windowDialogVisible.value = true
  }

  function openWindowEdit(row: GovernanceBatchWindowRow) {
    if (!canMutateConfig.value) return
    windowEditingId.value = row.id
    Object.assign(windowForm, windowRowToForm(row))
    windowDialogVisible.value = true
  }

  async function saveWindow() {
    if (!canMutateConfig.value) return
    saving.value = true
    try {
      const payload = buildWindowSavePayload(
        windowForm,
        tenant.tenantId,
        windowEditingId.value,
        requireField,
      )
      if (windowEditingId.value == null) await createGovernanceBatchWindow(payload, queryClient)
      else await governanceApi.updateBatchWindow(windowEditingId.value, payload)
      ElMessage.success(t('fileTemplateList.saveSuccess'))
      windowDialogVisible.value = false
      await load()
    } catch (err) {
      handleValidationError(err)
    } finally {
      saving.value = false
    }
  }

  function openCalendarCreate() {
    if (!canMutateConfig.value) return
    calendarEditingId.value = null
    Object.assign(calendarForm, createEmptyCalendarForm())
    calendarDialogVisible.value = true
  }

  function openCalendarEdit(row: GovernanceCalendarRow) {
    if (!canMutateConfig.value) return
    calendarEditingId.value = row.id
    Object.assign(calendarForm, calendarRowToForm(row))
    calendarDialogVisible.value = true
  }

  async function saveCalendar() {
    if (!canMutateConfig.value) return
    saving.value = true
    try {
      const payload = buildCalendarSavePayload(calendarForm, tenant.tenantId, requireField)
      if (calendarEditingId.value == null) await createGovernanceCalendar(payload, queryClient)
      else await governanceApi.updateCalendar(calendarEditingId.value, payload)
      ElMessage.success(t('fileTemplateList.saveSuccess'))
      calendarDialogVisible.value = false
      await load()
    } catch (err) {
      handleValidationError(err)
    } finally {
      saving.value = false
    }
  }

  watch(activeTab, () => {
    kwDraft.value = ''
    enabledDraft.value = undefined
    kwApplied.value = ''
    enabledApplied.value = undefined
    resetListPages()
  })
  useTenantReload(load)
</script>

<style scoped src="./QueueConfig.css"></style>
