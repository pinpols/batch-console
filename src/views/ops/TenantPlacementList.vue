<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-button
          v-if="canManage"
          type="primary"
          :icon="Plus"
          :disabled="writesFrozen"
          @click="openCreate"
        >
          {{ t('common.create') }}
        </el-button>
        <el-button :icon="Refresh" :loading="loading" @click="load">
          {{ t('common.refresh') }}
        </el-button>
      </template>
    </PageHeader>
    <Teleport v-if="embedded && !mergedPane && hubActionsTarget" :to="hubActionsTarget">
      <el-button
        v-if="canManage"
        type="primary"
        :icon="Plus"
        :disabled="writesFrozen"
        @click="openCreate"
      >
        {{ t('common.create') }}
      </el-button>
    </Teleport>

    <component
      :is="embedded && (hubActionsTarget || mergedPane) ? 'div' : SectionCard"
      :class="{ 'tpl-embedded-shell': embedded && (hubActionsTarget || mergedPane) }"
    >
      <ListPageQueryBar
        class="tpl-query-bar"
        :filter-busy="filterBusy"
        :refresh-busy="loading"
        @search="applyFilter"
        @reset="resetFilter"
        @refresh="() => runRefresh(load)"
      >
        <template v-if="mergedPane && selectedShardKey" #leading>
          <el-tag
            size="small"
            type="primary"
            effect="plain"
            closable
            class="tpl__active-shard-tag"
            @close="emit('clear-shard-filter')"
          >
            {{ t('shardManagementCenter.selectedShardFilter', { key: selectedShardKey }) }}
          </el-tag>
        </template>
        <template v-else-if="!mergedPane" #leading>
          <div class="subview-leading">
            <StatusSegment
              role-mode="tablist"
              :model-value="viewMode"
              :items="viewModeItems"
              :aria-label="t('tenantPlacementList.viewSwitchAria')"
              @update:model-value="onViewModeSelect"
            />
            <span class="subview-leading__sep" aria-hidden="true" />
          </div>
        </template>
        <el-form-item :label="t('systemParameterList.keywordLabel')">
          <el-input
            v-model="kwDraft"
            class="query-w-220"
            clearable
            :placeholder="t('tenantPlacementList.keywordPlaceholder')"
            @clear="resetFilter"
          />
        </el-form-item>
        <template #prepend>
          <el-tooltip
            :content="t('tenantPlacementList.introBody')"
            placement="top-end"
            :show-after="120"
            :trigger-keys="[]"
          >
            <button
              type="button"
              class="tpl__info-btn"
              :aria-label="t('tenantPlacementList.introBody')"
            >
              <Info :size="14" aria-hidden="true" />
            </button>
          </el-tooltip>
          <el-button
            v-if="((embedded && !hubActionsTarget) || mergedPane) && canManage"
            type="primary"
            :icon="Plus"
            :disabled="writesFrozen"
            @click="openCreate"
          >
            {{ mergedPane ? t('tenantPlacementList.btnCreate') : t('common.create') }}
          </el-button>
        </template>
      </ListPageQueryBar>

      <!-- 分片分布快览条：点击分片可快速筛选表格，再次点击清除 -->
      <div
        v-if="!mergedPane && shardGroups.length > 0 && effectiveViewMode === 'table'"
        class="tpl__shard-strip"
      >
        <button
          type="button"
          class="tpl__shard-pill"
          :class="{ 'is-active': selectedShard === '' }"
          @click="selectShard('')"
        >
          <span>{{ t('tenantPlacementList.shardFilterAll') }}</span>
          <span class="tpl__shard-pill-meta">{{ rows.length }}</span>
        </button>
        <button
          v-for="group in shardGroups"
          :key="group.placementKey"
          type="button"
          class="tpl__shard-pill"
          :class="{ 'is-active': selectedShard === group.placementKey }"
          @click="selectShard(group.placementKey)"
        >
          <span>{{ group.placementKey }}</span>
          <span class="tpl__shard-pill-meta">{{ group.count }} · {{ group.sharePct }}%</span>
        </button>
      </div>

      <!-- 泳道卡片视图：按分片分组呈现归属租户与热点分布 -->
      <div v-if="effectiveViewMode === 'swimlane'" class="tpl__swimlanes" v-loading="loading">
        <EmptyState
          v-if="!loading && shardGroups.length === 0"
          :description="t('tenantPlacementList.swimlaneEmpty')"
          :image-size="80"
        >
          <template v-if="canManage" #action>
            <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
              {{ t('tenantPlacementList.btnCreate') }}
            </el-button>
          </template>
        </EmptyState>
        <div v-else class="tpl__swimlane-grid">
          <section v-for="group in shardGroups" :key="group.placementKey" class="tpl__lane">
            <header class="tpl__lane-head">
              <div class="tpl__lane-title">
                <CopyableText :text="group.placementKey" />
                <el-tag size="small" type="info" effect="plain">
                  {{ t('tenantPlacementList.shardTenantCount', { n: group.count }) }}
                </el-tag>
              </div>
              <span class="tpl__lane-pct">{{ group.sharePct }}%</span>
            </header>
            <el-progress :percentage="group.sharePct" :show-text="false" :stroke-width="6" />
            <ul class="tpl__lane-tenants">
              <li v-for="row in group.rows" :key="row.tenantId" class="tpl__lane-tenant">
                <CopyableText :text="row.tenantId" />
                <div v-if="canManage" class="tpl__lane-tenant-actions">
                  <el-button
                    link
                    size="small"
                    type="primary"
                    :disabled="writesFrozen"
                    @click="openEdit(row)"
                  >
                    {{ t('tenantPlacementList.actionReassign') }}
                  </el-button>
                  <el-button
                    link
                    size="small"
                    type="danger"
                    :disabled="writesFrozen"
                    @click="confirmDelete(row)"
                  >
                    {{ t('tenantPlacementList.actionUnassign') }}
                  </el-button>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <!-- 说明搬进标题 HelpLabel 悬浮提示,去掉常驻大说明条(密度) -->
      <ProTable
        :auto-fill-height="!embedded"
        v-else
        :data="pagedRows"
        :loading="tableBlocking"
        :total="filteredRows.length"
        v-model:page="page"
        v-model:page-size="pageSize"
        :has-active-filters="Boolean(selectedShard || keyword)"
        :error="loadError"
        :on-retry="load"
        @reset="resetFilter"
      >
        <template #empty>
          <EmptyState :description="t('tenantPlacementList.empty')" :image-size="80">
            <template v-if="canManage && !mergedPane" #action>
              <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
                {{ t('tenantPlacementList.btnCreate') }}
              </el-button>
            </template>
          </EmptyState>
        </template>

        <el-table-column
          prop="tenantId"
          :label="t('tenantPlacementList.colTenant')"
          min-width="140"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('tenantPlacementList.colPlacement')" min-width="128">
          <template #default="{ row }">
            <CopyableText v-if="row.placementKey" :text="row.placementKey" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('common.updatedAt')" width="152">
          <template #default="{ row }">{{ fmtDatetime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column
          prop="updatedBy"
          :label="t('tenantPlacementList.colUpdatedBy')"
          width="104"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.updatedBy" :text="String(row.updatedBy)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          v-if="canManage"
          :label="t('common.actions')"
          :width="tenantPlacementActionColumnWidth"
          fixed="right"
        >
          <template #default="{ row }">
            <RowActions :actions="rowActions(row as TenantPlacementRow)" />
          </template>
        </el-table-column>
      </ProTable>
    </component>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="editing ? t('tenantPlacementList.editTitle') : t('tenantPlacementList.createTitle')"
      size="sm"
      destroy-on-close
      :saving="saving"
      :submit-disabled="writesFrozen || placementKeyInvalid"
      @submit="save"
    >
      <el-form :model="form" label-position="top">
        <el-form-item :label="t('tenantPlacementList.colTenant')" required>
          <el-input
            v-model="form.tenantId"
            :disabled="editing"
            maxlength="64"
            :placeholder="t('tenantPlacementList.tenantPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('tenantPlacementList.colPlacement')" required>
          <el-select
            v-model="form.placementKey"
            filterable
            allow-create
            default-first-option
            class="tpl__select"
            :placeholder="t('tenantPlacementList.placementPlaceholder')"
          >
            <el-option v-for="key in placementKeyOptions" :key="key" :label="key" :value="key" />
          </el-select>
          <el-text
            v-if="placementKeyInvalid"
            class="tpl__error"
            type="danger"
            size="small"
            role="alert"
          >
            {{ t('tenantPlacementList.keyPatternError') }}
          </el-text>
        </el-form-item>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  const props = defineProps<{
    embedded?: boolean
    mergedPane?: boolean
    selectedShardKey?: string
  }>()
  const emit = defineEmits<{
    (e: 'clear-shard-filter'): void
    (e: 'count-change', count: number): void
    (e: 'shard-counts-change', counts: Record<string, number>, total: number): void
  }>()
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { ref, reactive, computed, inject, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Plus, Info } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { fmtDatetime } from '@/utils/datetime'
  import { groupPlacementsByShard } from './tenantPlacementGrouping'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listTenantPlacements,
    upsertTenantPlacement,
    deleteTenantPlacement,
    listShardCatalog,
    PLACEMENT_KEY_PATTERN,
    type TenantPlacementRow,
    type TenantPlacementSavePayload,
  } from '@/api/opsManagement'

  const { t } = useI18n({ useScope: 'global' })
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const auth = useAuthStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const canManage = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))

  const rows = ref<TenantPlacementRow[]>([])
  const {
    loading,
    error: loadError,
    load: loadLatest,
  } = useLatestListLoad({
    tenantScoped: false,
  })
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalEnumPreference } from '@/composables/useLocalPreference'

  const viewMode = useLocalEnumPreference<'table' | 'swimlane'>(
    STORAGE_KEYS.tenantPlacementViewMode,
    ['table', 'swimlane'],
    'table',
  )
  const effectiveViewMode = computed<'table' | 'swimlane'>(() =>
    props.mergedPane ? 'table' : viewMode.value,
  )
  const selectedShard = ref('')
  const activeShardFilter = computed(() =>
    props.mergedPane ? (props.selectedShardKey ?? '') : selectedShard.value,
  )
  const kwDraft = ref('')
  const keyword = ref('')
  const placementKeyOptions = ref<string[]>([])

  const viewModeItems = computed<StatusSegmentItem[]>(() => [
    {
      label: t('tenantPlacementList.viewTable'),
      value: 'table',
      count: rows.value.length,
    },
    {
      label: t('tenantPlacementList.viewSwimlane'),
      value: 'swimlane',
      count: shardGroups.value.length,
    },
  ])
  function onViewModeSelect(next: string) {
    viewMode.value = next === 'swimlane' ? 'swimlane' : 'table'
  }
  function applyFilter() {
    return runSearch(() => {
      keyword.value = kwDraft.value.trim().toLowerCase()
      resetPage()
    })
  }
  function resetFilter() {
    return runReset(() => {
      kwDraft.value = ''
      keyword.value = ''
      selectedShard.value = ''
      if (props.mergedPane && props.selectedShardKey) emit('clear-shard-filter')
      resetPage()
    })
  }
  const shardGroups = computed(() => groupPlacementsByShard(rows.value))
  const filteredRows = computed(() =>
    rows.value.filter((row) => {
      if (activeShardFilter.value && row.placementKey !== activeShardFilter.value) return false
      if (!keyword.value) return true
      const hay =
        `${row.tenantId ?? ''} ${row.placementKey ?? ''} ${row.updatedBy ?? ''}`.toLowerCase()
      return hay.includes(keyword.value)
    }),
  )
  const { page, pageSize, rows: pagedRows, resetPage } = useLocalList(filteredRows)

  watch(
    () => props.selectedShardKey,
    () => resetPage(),
  )
  watch(
    () => rows.value,
    (list) => {
      const counts: Record<string, number> = {}
      for (const item of list) {
        const key = String(item.placementKey ?? '')
        if (key) counts[key] = (counts[key] ?? 0) + 1
      }
      emit('shard-counts-change', counts, list.length)
    },
    { immediate: true },
  )
  watch(
    () => filteredRows.value.length,
    (len) => emit('count-change', len),
    { immediate: true },
  )

  function selectShard(key: string) {
    selectedShard.value = selectedShard.value === key ? '' : key
    resetPage()
  }

  const dialogVisible = ref(false)
  const editing = ref(false)
  const saving = ref(false)
  const form = reactive<TenantPlacementSavePayload>({ tenantId: '', placementKey: '' })

  const placementKeyInvalid = computed(
    () => !!form.placementKey && !PLACEMENT_KEY_PATTERN.test(form.placementKey),
  )

  async function load(): Promise<boolean> {
    return loadLatest(
      () => listTenantPlacements(),
      (data) => {
        rows.value = Array.isArray(data) ? data : []
      },
      {
        rethrow: false,
        onError: () => {
          rows.value = []
          ElMessage.error(t('tenantPlacementList.loadError'))
        },
      },
    )
  }

  async function loadPlacementOptions() {
    try {
      const data = await listShardCatalog()
      const catalog = Array.isArray(data) ? data : []
      placementKeyOptions.value = catalog.filter((c) => c.enabled).map((c) => c.placementKey)
    } catch {
      placementKeyOptions.value = [] // 目录拉不到时退化为自由输入
    }
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    editing.value = false
    form.tenantId = ''
    form.placementKey = props.mergedPane && props.selectedShardKey ? props.selectedShardKey : ''
    void loadPlacementOptions()
    dialogVisible.value = true
  }

  function openEdit(row: TenantPlacementRow) {
    if (!ensureWriteAvailable()) return
    editing.value = true
    form.tenantId = row.tenantId
    form.placementKey = row.placementKey
    void loadPlacementOptions()
    dialogVisible.value = true
  }

  async function save() {
    if (!ensureWriteAvailable()) return
    if (!form.tenantId.trim() || !form.placementKey.trim()) {
      ElMessage.warning(t('form.checkRequired'))
      return
    }
    if (placementKeyInvalid.value) return
    saving.value = true
    try {
      await upsertTenantPlacement({ ...form })
      ElMessage.success(t('tenantPlacementList.saveSuccess'))
      dialogVisible.value = false
      await load()
    } catch {
      // 拦截器弹错
    } finally {
      saving.value = false
    }
  }

  async function confirmDelete(row: TenantPlacementRow) {
    if (!ensureWriteAvailable()) return
    try {
      await confirmDanger({
        verb: t('tenantPlacementList.actionUnassign'),
        target: String(row.tenantId ?? ''),
        consequence: t('tenantPlacementList.deleteConfirm', { tenant: row.tenantId }),
      })
    } catch {
      return
    }
    try {
      await deleteTenantPlacement(row.tenantId)
      ElMessage.success(t('tenantPlacementList.deleteSuccess'))
      await load()
    } catch {
      // 拦截器弹错
    }
  }

  const tenantPlacementActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('tenantPlacementList.actionReassign'), t('tenantPlacementList.actionUnassign')],
      {
        minWidth: 212,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function rowActions(row: TenantPlacementRow): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('tenantPlacementList.actionReassign'),
        primary: true,
        disabled: writesFrozen.value,
        onClick: () => openEdit(row),
      },
      {
        key: 'delete',
        label: t('tenantPlacementList.actionUnassign'),
        danger: true,
        disabled: writesFrozen.value,
        onClick: () => confirmDelete(row),
      },
    ]
  }

  defineExpose({ openCreate, load, loadPlacementOptions })

  load()
</script>

<style scoped>
  .tpl-embedded-shell {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    min-width: 0;
    max-width: 100%;
  }

  .tpl-query-bar {
    margin-bottom: var(--page-block-gap, 6px) !important;
  }

  .tpl__active-shard-tag {
    margin-right: 4px;
  }

  .tpl__info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .tpl__info-btn:hover,
  .tpl__info-btn:focus-visible {
    color: var(--color-primary);
    background: var(--color-primary-soft);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent);
    outline: none;
  }

  .tpl__shard-strip {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
    margin-bottom: var(--space-sm);
  }

  .tpl__shard-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  .tpl__shard-pill:hover,
  .tpl__shard-pill.is-active {
    border-color: var(--color-primary);
    background: var(--el-color-primary-light-9);
    color: var(--color-primary);
  }

  .tpl__shard-pill-meta {
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .tpl__swimlane-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: var(--space-md);
  }

  .tpl__lane {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .tpl__lane-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
  }

  .tpl__lane-title {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    font-weight: 600;
  }

  .tpl__lane-pct {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .tpl__lane-tenants {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .tpl__lane-tenant {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    padding: 6px 8px;
    border-radius: var(--radius-xs);
    background: var(--color-bg-subtle);
    font-size: var(--font-size-sm);
  }

  .tpl__lane-tenant-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
  }

  .tpl__intro {
    margin-bottom: var(--space-md, 16px);
  }

  .tpl__select {
    width: 100%;
  }

  .tpl__error {
    width: 100%;
    margin-top: var(--space-xs);
    line-height: 1.5;
  }
</style>
