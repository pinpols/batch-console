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
      :class="{ 'scl-embedded-shell': embedded && (hubActionsTarget || mergedPane) }"
    >
      <ProTable
        :data="pagedRows"
        :loading="tableBlocking"
        :total="pagedTotal"
        v-model:page="page"
        v-model:page-size="pageSize"
        :has-active-filters="Boolean(keyword)"
        :error="loadError"
        :on-retry="load"
        @reset="resetFilter"
        :auto-fill-height="!embedded"
        :row-class-name="mergedPane ? shardRowClassName : undefined"
        @row-click="onShardRowClick"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="filterBusy"
            :refresh-busy="loading"
            @search="applyFilter"
            @reset="resetFilter"
            @refresh="() => runRefresh(load)"
          >
            <el-form-item :label="t('systemParameterList.keywordLabel')">
              <el-input
                v-model="kwDraft"
                class="query-w-260"
                clearable
                :placeholder="t('shardCatalogList.keywordPlaceholder')"
                @clear="resetFilter"
              />
            </el-form-item>
            <template v-if="!mergedPane" #prepend>
              <el-tooltip
                :content="t('shardCatalogList.introBody')"
                placement="top-end"
                :show-after="120"
                :trigger-keys="[]"
              >
                <button
                  type="button"
                  class="scl__info-btn"
                  :aria-label="t('shardCatalogList.introBody')"
                >
                  <Info :size="14" aria-hidden="true" />
                </button>
              </el-tooltip>
              <el-button
                v-if="embedded && !hubActionsTarget && canManage"
                type="primary"
                :icon="Plus"
                :disabled="writesFrozen"
                @click="openCreate"
              >
                {{ t('common.create') }}
              </el-button>
            </template>
          </ListPageQueryBar>
        </template>
        <template #empty>
          <EmptyState :description="t('shardCatalogList.empty')" :image-size="80">
            <template v-if="canManage" #action>
              <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
                {{ t('shardCatalogList.btnCreate') }}
              </el-button>
            </template>
          </EmptyState>
        </template>

        <el-table-column prop="placementKey" :label="t('shardCatalogList.colKey')" min-width="116">
          <template #default="{ row }">
            <CopyableText v-if="row.placementKey" :text="row.placementKey" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colEndpoint')" min-width="168">
          <template #default="{ row }"
            ><CopyableText :text="`${row.host}:${row.port}/${row.dbName}`"
          /></template>
        </el-table-column>
        <el-table-column
          prop="secretRef"
          :label="t('shardCatalogList.colSecretRef')"
          min-width="128"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.secretRef" :text="String(row.secretRef)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colPool')" width="104" align="right">
          <template #default="{ row }">{{ row.poolMaxSize ?? '—' }}</template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colEnabled')" width="84" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.enabled ? 'success' : 'info'" effect="plain">
              {{ row.enabled ? t('common.enabled') : t('common.disabled') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="t('common.updatedAt')" width="146">
          <template #default="{ row }">{{ fmtDatetime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column
          v-if="canManage"
          :label="t('common.actions')"
          :width="shardActionColumnWidth"
          align="center"
        >
          <template #default="{ row }">
            <RowActions :actions="rowActions(row as ShardCatalogRow)" />
          </template>
        </el-table-column>
      </ProTable>
    </component>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="editing ? t('shardCatalogList.editTitle') : t('shardCatalogList.createTitle')"
      destroy-on-close
      :saving="saving"
      :submit-disabled="writesFrozen"
      @submit="save"
    >
      <el-form :model="form" label-position="top" class="shard-form">
        <FormSection :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('shardCatalogList.colKey')"
            :error="validationErrors.placementKey"
            required
          >
            <el-input
              v-model="form.placementKey"
              :disabled="editing"
              maxlength="64"
              :placeholder="t('shardCatalogList.keyPlaceholder')"
            />
          </el-form-item>
          <el-form-item
            :label="t('shardCatalogList.fieldHost')"
            :error="validationErrors.host"
            required
          >
            <el-input
              v-model="form.host"
              maxlength="255"
              :placeholder="t('shardCatalogList.hostPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.fieldPort')" required>
            <el-input-number v-model="form.port" :min="1" :max="65535" controls-position="right" />
          </el-form-item>
          <el-form-item
            :label="t('shardCatalogList.fieldDbName')"
            :error="validationErrors.dbName"
            required
          >
            <el-input
              v-model="form.dbName"
              maxlength="64"
              :placeholder="t('shardCatalogList.dbNamePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colSecretRef')">
            <el-input
              v-model="form.secretRef"
              maxlength="128"
              :placeholder="t('shardCatalogList.secretRefPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colPool')">
            <el-input-number
              v-model="form.poolMaxSize"
              :min="1"
              :max="1000"
              controls-position="right"
              :placeholder="t('shardCatalogList.poolPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colEnabled')">
            <el-switch v-model="form.enabled" />
          </el-form-item>
          <el-form-item class="form-block__full" :label="t('shardCatalogList.fieldDescription')">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="512"
              show-word-limit
              :placeholder="t('shardCatalogList.descriptionPlaceholder')"
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  const props = defineProps<{
    embedded?: boolean
    mergedPane?: boolean
    selectedPlacementKey?: string
  }>()
  const emit = defineEmits<{
    (e: 'select-shard', placementKey: string): void
    (e: 'changed'): void
    (e: 'count-change', count: number): void
  }>()
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { ref, reactive, computed, inject, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Plus, Info } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { fmtDatetime } from '@/utils/datetime'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listShardCatalog,
    PLACEMENT_KEY_PATTERN,
    upsertShardCatalog,
    deleteShardCatalog,
    type ShardCatalogRow,
    type ShardCatalogSavePayload,
  } from '@/api/opsManagement'

  const { t } = useI18n({ useScope: 'global' })
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const auth = useAuthStore()
  const canManage = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  const rows = ref<ShardCatalogRow[]>([])
  const {
    loading,
    error: loadError,
    load: loadLatest,
  } = useLatestListLoad({
    tenantScoped: false,
  })
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const kwDraft = ref('')
  const keyword = ref('')
  const filteredRows = computed(() => {
    if (!keyword.value) return rows.value
    return rows.value.filter((row) => {
      const hay =
        `${row.placementKey ?? ''} ${row.host ?? ''}:${row.port ?? ''}/${row.dbName ?? ''} ${row.secretRef ?? ''} ${row.description ?? ''}`.toLowerCase()
      return hay.includes(keyword.value)
    })
  })
  const {
    page,
    pageSize,
    rows: pagedRows,
    total: pagedTotal,
    resetPage,
  } = useLocalList(filteredRows)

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
      resetPage()
    })
  }

  const dialogVisible = ref(false)
  const editing = ref(false)
  const saving = ref(false)
  const showValidation = ref(false)
  const form = reactive<ShardCatalogSavePayload>({
    placementKey: '',
    host: '',
    port: 5432,
    dbName: '',
    secretRef: '',
    poolMaxSize: undefined,
    enabled: true,
    description: '',
  })
  const validationErrors = computed(() => {
    if (!showValidation.value) return { placementKey: '', host: '', dbName: '' }
    const placementKey = !form.placementKey.trim()
      ? t('form.required', { field: t('shardCatalogList.colKey') })
      : !PLACEMENT_KEY_PATTERN.test(form.placementKey)
        ? t('tenantPlacementList.keyPatternError')
        : ''
    return {
      placementKey,
      host: form.host.trim() ? '' : t('form.required', { field: t('shardCatalogList.fieldHost') }),
      dbName: form.dbName.trim()
        ? ''
        : t('form.required', { field: t('shardCatalogList.fieldDbName') }),
    }
  })

  async function load(): Promise<boolean> {
    return loadLatest(
      () => listShardCatalog(),
      (data) => {
        rows.value = Array.isArray(data) ? data : []
      },
      {
        rethrow: false,
        onError: () => {
          rows.value = []
          ElMessage.error(t('shardCatalogList.loadError'))
        },
      },
    )
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    editing.value = false
    showValidation.value = false
    Object.assign(form, {
      placementKey: '',
      host: '',
      port: 5432,
      dbName: '',
      secretRef: '',
      poolMaxSize: undefined,
      enabled: true,
      description: '',
    })
    dialogVisible.value = true
  }

  function openEdit(row: ShardCatalogRow) {
    editing.value = true
    showValidation.value = false
    Object.assign(form, {
      placementKey: row.placementKey,
      host: row.host,
      port: row.port,
      dbName: row.dbName,
      secretRef: row.secretRef,
      poolMaxSize: row.poolMaxSize ?? undefined,
      enabled: row.enabled,
      description: row.description ?? '',
    })
    dialogVisible.value = true
  }

  async function save() {
    if (!ensureWriteAvailable()) return
    showValidation.value = true
    if (
      validationErrors.value.placementKey ||
      validationErrors.value.host ||
      validationErrors.value.dbName
    ) {
      return
    }
    if (form.host.length > 255) {
      ElMessage.warning(`${t('shardCatalogList.fieldHost')}: ${t('form.maxLength', { max: 255 })}`)
      return
    }
    if (form.dbName.length > 64) {
      ElMessage.warning(`${t('shardCatalogList.fieldDbName')}: ${t('form.maxLength', { max: 64 })}`)
      return
    }
    saving.value = true
    try {
      await upsertShardCatalog({ ...form })
      ElMessage.success(t('shardCatalogList.saveSuccess'))
      dialogVisible.value = false
      await load()
      emit('changed')
    } catch {
      // 错误 toast 由拦截器统一弹,这里不重复
    } finally {
      saving.value = false
    }
  }

  async function confirmDelete(row: ShardCatalogRow) {
    try {
      await confirmDanger({
        verb: t('common.delete'),
        target: String(row.placementKey ?? ''),
        consequence: t('shardCatalogList.deleteConfirm', { key: row.placementKey }),
        irreversible: true,
      })
    } catch {
      return // 用户取消
    }
    try {
      await deleteShardCatalog(row.placementKey)
      ElMessage.success(t('shardCatalogList.deleteSuccess'))
      await load()
      emit('changed')
    } catch {
      // 拦截器弹错
    }
  }

  const shardActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels([t('common.edit'), t('common.delete')], {
      minWidth: 132,
      moreLabel: t('rowActions.more'),
    }),
  )

  function rowActions(row: ShardCatalogRow): RowAction[] {
    return [
      { key: 'edit', label: t('common.edit'), primary: true, onClick: () => openEdit(row) },
      { key: 'delete', label: t('common.delete'), danger: true, onClick: () => confirmDelete(row) },
    ]
  }

  function shardRowClassName({ row }: { row: ShardCatalogRow }) {
    if (!props.mergedPane) return ''
    return row.placementKey && row.placementKey === props.selectedPlacementKey
      ? 'scl-row-clickable scl-row-selected'
      : 'scl-row-clickable'
  }

  function onShardRowClick(row: ShardCatalogRow) {
    if (!props.mergedPane || !row.placementKey) return
    emit('select-shard', row.placementKey)
  }

  watch(
    () => rows.value.length,
    (len) => emit('count-change', len),
    { immediate: true },
  )

  defineExpose({ openCreate, load })

  load()
</script>

<style scoped>
  .scl-embedded-shell {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    min-width: 0;
    max-width: 100%;
  }

  .scl-embedded-shell :deep(.scl-row-clickable) {
    cursor: pointer;
  }

  .scl-embedded-shell :deep(.scl-row-selected > td.el-table__cell) {
    background-color: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card)) !important;
  }

  .shard-form :deep(.el-input-number) {
    width: 100%;
  }

  .scl__info-btn {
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

  .scl__info-btn:hover,
  .scl__info-btn:focus-visible {
    color: var(--color-primary);
    background: var(--color-primary-soft);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent);
    outline: none;
  }
</style>
