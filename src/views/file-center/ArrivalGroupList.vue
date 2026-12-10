<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'arrival-group-embedded': embedded }">
    <div class="arrival-summary">
      <MetricCard
        :label="t('arrivalGroupList.metricRecords')"
        :value="arrivalSummary.arrivedFiles"
        :description="
          t('arrivalGroupList.metricRecordsDesc', {
            triggered: arrivalSummary.triggeredFiles,
            waiting: arrivalSummary.waitingFiles,
          })
        "
        tone="info"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricReady')"
        :value="arrivalSummary.readyGroups"
        :description="t('arrivalGroupList.metricReadyDesc', { total: arrivalSummary.totalGroups })"
        tone="success"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricWaiting')"
        :value="arrivalSummary.waitingGroups"
        :description="t('arrivalGroupList.metricWaitingDesc')"
        :tone="arrivalSummary.waitingGroups > 0 ? 'warning' : 'neutral'"
      />
      <MetricCard
        :label="t('arrivalGroupList.metricTimeout')"
        :value="arrivalSummary.timeoutGroups"
        :description="
          t('arrivalGroupList.metricTimeoutDesc', { files: arrivalSummary.timeoutFiles })
        "
        :tone="arrivalSummary.timeoutGroups > 0 ? 'danger' : 'neutral'"
      />
    </div>

    <div :class="embedded ? 'arrival-group-embedded__table' : 'workspace-card'">
      <div :class="embedded ? 'arrival-group-embedded__body' : 'workspace-card__body'">
        <ProTable
          :data="rows"
          :loading="tableBlocking"
          :total="total"
          column-config-id="arrival-groups"
          :column-defs="columnDefs"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="slicePage"
          :error="loadError"
          :on-retry="load"
          :has-active-filters="!!kwApplied.trim()"
          @reset="onReset"
        >
          <template #toolbar>
            <el-button
              v-if="canOpenPath('/files/list')"
              size="small"
              plain
              @click="
                router.push({ path: '/files/list', query: { fromPath: '/files/arrival-groups' } })
              "
            >
              {{ t('arrivalGroupList.goFiles') }}
            </el-button>
            <el-button
              v-if="canOpenPath('/files/pipeline-obs')"
              size="small"
              plain
              @click="
                router.push({
                  path: '/files/pipeline-obs',
                  query: { fromPath: '/files/arrival-groups' },
                })
              "
            >
              {{ t('arrivalGroupList.goPipelineObs') }}
            </el-button>
          </template>
          <template #query>
            <ListPageQueryBar
              :filter-busy="queryActionBusy"
              :refresh-busy="loading"
              :disabled="loading"
              @search="onSearch"
              @reset="onReset"
              @refresh="() => runRefresh(load)"
            >
              <el-form-item :label="t('arrivalGroupList.groupCodeLabel')">
                <el-input
                  class="query-w-260"
                  v-model="kwDraft"
                  clearable
                  :placeholder="t('arrivalGroupList.groupCodePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('arrivalGroupList.stateLabel')">
                <el-input
                  class="query-w-160"
                  v-model="stateDraft"
                  clearable
                  :placeholder="t('arrivalGroupList.statePlaceholder')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>
          <template #default="{ isColVisible }">
            <el-table-column
              prop="fileGroupCode"
              :label="t('arrivalGroupList.colGroupCode')"
              min-width="148"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.fileGroupCode" :text="row.fileGroupCode" />
              </template>
            </el-table-column>
            <el-table-column
              prop="arrivalState"
              :label="t('arrivalGroupList.colState')"
              width="116"
              align="center"
            >
              <template #default="{ row }">
                <StatusTag :value="String(row.arrivalState ?? '')" category="arrival" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('waitFileGroupMode')"
              prop="waitFileGroupMode"
              :label="t('arrivalGroupList.colWaitMode')"
              width="96"
              align="center"
            />
            <el-table-column
              v-if="isColVisible('requiredFileSet')"
              prop="requiredFileSet"
              :label="t('arrivalGroupList.colRequired')"
              min-width="148"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.requiredFileSet" :text="row.requiredFileSet" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('arrivalTimeoutAction')"
              prop="arrivalTimeoutAction"
              :label="t('arrivalGroupList.colTimeoutAction')"
              width="98"
              align="center"
            />
            <el-table-column
              v-if="isColVisible('arrivedCount')"
              prop="arrivedCount"
              :label="t('arrivalGroupList.colArrived')"
              width="68"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('waitingCount')"
              prop="waitingCount"
              :label="t('arrivalGroupList.colWaiting')"
              width="62"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('timeoutCount')"
              prop="timeoutCount"
              :label="t('arrivalGroupList.colTimeout')"
              width="56"
              align="right"
            />
            <el-table-column
              v-if="isColVisible('triggeredCount')"
              prop="triggeredCount"
              :label="t('arrivalGroupList.colTriggered')"
              width="62"
              align="right"
            />
            <DatetimeColumn
              v-if="isColVisible('expectedArrivalTime')"
              prop="expectedArrivalTime"
              :label="t('arrivalGroupList.colExpected')"
              width="156"
            />
            <DatetimeColumn
              v-if="isColVisible('latestTolerableTime')"
              prop="latestTolerableTime"
              :label="t('arrivalGroupList.colTolerable')"
              width="156"
            />
            <DatetimeColumn
              v-if="isColVisible('lastUpdatedAt')"
              prop="lastUpdatedAt"
              :label="t('arrivalGroupList.colUpdated')"
              width="156"
            />
            <el-table-column
              v-if="canMutateConfig"
              :label="t('arrivalGroupList.colActions')"
              width="120"
              align="center"
              fixed="right"
            >
              <template #default="{ row }">
                <div class="table-actions">
                  <el-button
                    size="small"
                    plain
                    type="primary"
                    :icon="CircleCheck"
                    @click="confirm(row as ConsoleFileArrivalGroupResponse)"
                  >
                    {{ t('arrivalGroupList.actionConfirm') }}
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </div>
  </component>
</template>

<script setup lang="ts">
  import { CircleCheck } from '@lucide/vue'
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { ElMessageBox } from 'element-plus'

  const { t, te } = useI18n({ useScope: 'global' })
  const columnDefs = computed(() => [
    { key: 'waitFileGroupMode', label: t('arrivalGroupList.colWaitMode'), defaultHidden: true },
    { key: 'requiredFileSet', label: t('arrivalGroupList.colRequired') },
    {
      key: 'arrivalTimeoutAction',
      label: t('arrivalGroupList.colTimeoutAction'),
      defaultHidden: true,
    },
    { key: 'arrivedCount', label: t('arrivalGroupList.colArrived') },
    { key: 'waitingCount', label: t('arrivalGroupList.colWaiting') },
    { key: 'timeoutCount', label: t('arrivalGroupList.colTimeout') },
    { key: 'triggeredCount', label: t('arrivalGroupList.colTriggered') },
    { key: 'expectedArrivalTime', label: t('arrivalGroupList.colExpected') },
    { key: 'latestTolerableTime', label: t('arrivalGroupList.colTolerable'), defaultHidden: true },
    { key: 'lastUpdatedAt', label: t('arrivalGroupList.colUpdated'), defaultHidden: true },
  ])
  import { toPageResult } from '@/api/adapters'
  import { fileApi } from '@/api/file'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { usePermission } from '@/composables/usePermission'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import MetricCard from '@/components/common/MetricCard.vue'
  import type { ConsoleFileArrivalGroupResponse } from '@/types/console-api'
  import { summarizeArrivalGroups } from './arrivalGroupPresentation'

  withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
  const emit = defineEmits<{ changed: [] }>()

  const tenant = useTenantStore()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const { canMutateConfig } = usePermission()
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const allRows = ref<ConsoleFileArrivalGroupResponse[]>([])
  const rows = ref<ConsoleFileArrivalGroupResponse[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = ref(15)
  const kwDraft = ref('')
  const stateDraft = ref('')
  const kwApplied = ref('')
  const stateApplied = ref('')

  const filtered = computed(() => {
    let r = allRows.value
    const trimmedKeyword = kwApplied.value.trim()
    const k = trimmedKeyword.toLowerCase()
    if (k) r = r.filter((row) => row.fileGroupCode?.toLowerCase().includes(k))
    const s = stateApplied.value.trim().toLowerCase()
    if (s) {
      r = r.filter((row) => {
        const state = String(row.arrivalState ?? '')
        const key = `enum.arrivalState.${state}`
        const label = te(key) ? t(key) : state
        return state.toLowerCase().includes(s) || label.toLowerCase().includes(s)
      })
    }
    return r
  })
  const arrivalSummary = computed(() => summarizeArrivalGroups(filtered.value))

  function slicePage() {
    const list = filtered.value
    total.value = list.length
    const pr = toPageResult(list, page.value, pageSize.value)
    rows.value = pr.records as ConsoleFileArrivalGroupResponse[]
  }

  function onSearch() {
    return runSearch(() => {
      kwApplied.value = kwDraft.value.trim()
      stateApplied.value = stateDraft.value.trim()
      page.value = 1
      slicePage()
    })
  }

  function onReset() {
    return runReset(() => {
      kwDraft.value = ''
      stateDraft.value = ''
      kwApplied.value = ''
      stateApplied.value = ''
      page.value = 1
      slicePage()
    })
  }

  async function load() {
    if (!tenant.tenantId) {
      allRows.value = []
      rows.value = []
      total.value = 0
      loadError.value = null
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = null
    try {
      allRows.value = await fileApi.listArrivalGroups(tenant.tenantId)
      page.value = 1
      slicePage()
    } catch (err) {
      loadError.value = err
      throw err
    } finally {
      loading.value = false
    }
  }

  async function confirm(row: ConsoleFileArrivalGroupResponse) {
    if (!canMutateConfig.value) return
    try {
      await ElMessageBox.confirm(
        t('arrivalGroupList.confirmText', { code: row.fileGroupCode }),
        t('arrivalGroupList.confirmTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      await fileApi.confirmArrival(row.fileGroupCode, tenant.tenantId)
      await load()
      emit('changed')
    } catch {
      /* cancel */
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .arrival-group-embedded {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .arrival-group-embedded .arrival-summary {
    gap: var(--space-sm);
    margin-bottom: var(--space-md);
  }

  .arrival-group-embedded__table,
  .arrival-group-embedded__body {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }

  .arrival-summary {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(8px, 1vw, 12px);
    margin-bottom: clamp(8px, 1dvh, 14px);
  }

  @media (max-width: 1080px) {
    .arrival-summary {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
