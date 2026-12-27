<template>
  <PageContainer>
    <SectionCard class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <div class="tenant-status-filter">
            <StatusSegment
              :model-value="tenantStatusSegmentValue"
              :items="tenantStatusSegmentItems"
              :aria-label="t('tenantList.statusLabel')"
              @update:model-value="onTenantStatusModeChange"
            />
            <MetaSelect
              v-if="tenantAdvancedStatusOptions.length > 0"
              class="tenant-status-filter__advanced"
              v-model="tenantAdvancedStatus"
              :options="tenantAdvancedStatusOptions"
              :placeholder="t('tenantList.moreStatuses')"
            />
          </div>
        </div>
        <div v-if="canManageTenants" class="workspace-card__bar-right">
          <!-- proto 头部只有一个主色按钮;批量/复制保留逻辑但降为次级形态 -->
          <el-button plain @click="batchVisible = true">
            {{ t('tenantList.headerBatch') }}
          </el-button>
          <el-button plain @click="copyVisible = true">
            {{ t('tenantList.headerCopyConfig') }}
          </el-button>
          <el-button type="primary" :icon="Plus" @click="openCreate">
            {{ t('tenantList.headerCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <!--
        proto 布局:筛选卡 + 表格卡,无统计卡、无区块标题、无刷新按钮;
        表格卡右上「☰ 列」= ProTable 列设置(proto 未展示的 描述/创建人/创建时间 收进列设置,默认隐藏)
      -->
        <ProTable
          :data="rows"
          :loading="loading"
          :error="loadError"
          :on-retry="load"
          :total="total"
          :page="pageNo"
          :page-size="pageSize"
          :has-active-filters="hasActiveFilters"
          :filtered-empty-text="t('tenantList.emptyFiltered')"
          @reset="onReset"
          column-config-id="tenants"
          :column-defs="columnDefs"
          :row-class-name="tenantRowClassName"
          @update:page="onPage"
          @update:page-size="onPageSize"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="filterBusy"
              :show-refresh="false"
              @search="onSearch"
              @reset="onReset"
            >
              <el-form-item :label="t('tenantList.keywordLabelProto')">
                <el-input
                  class="query-w-220"
                  v-model="queryDraft.keyword"
                  clearable
                  :placeholder="t('common.search')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <!-- 引导式空状态:仅"无筛选 + 零数据"时显示 CTA(ProTable 已按 hasActiveFilters 门禁) -->
          <template #empty>
            <EmptyState :description="t('tenantList.emptyDescription')" :image-size="80">
              <template v-if="canManageTenants" #action>
                <el-button type="primary" :icon="Plus" @click="openCreate">
                  {{ t('tenantList.headerCreate') }}
                </el-button>
                <el-button plain @click="batchVisible = true">
                  {{ t('tenantList.headerBatch') }}
                </el-button>
              </template>
            </EmptyState>
          </template>

          <!--
          列结构照设计 proto-nav-租户实例.html:勾选 → TENANT(mono 主色,点击即切换)→ 名称 →
          状态 pill → 操作(右对齐)。作业数/Worker/分片 三列 BE 未暴露统计,不编造;
          描述/创建人/创建时间 为实现侧多出的列,收进列设置且默认隐藏。
        -->
          <template #default="{ isColVisible }">
            <el-table-column type="selection" width="38" />
            <el-table-column prop="tenantId" :label="t('common.tenantId')" min-width="210">
              <template #default="{ row }">
                <div class="cell-inline-pair">
                  <CopyableText :text="String(row.tenantId ?? '')" :copyable="false">
                    <button
                      type="button"
                      class="tl-code"
                      :class="{ 'is-current': row.tenantId === tenant.tenantId }"
                      :disabled="row.tenantId === tenant.tenantId"
                      @click="switchToTenant(row as Tenant)"
                    >
                      {{ row.tenantId }}
                    </button>
                  </CopyableText>
                  <el-tag
                    v-if="row.tenantId === tenant.tenantId"
                    type="primary"
                    size="small"
                    effect="plain"
                    class="current-tag"
                  >
                    {{ t('tenantList.currentTag') }}
                  </el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('tenantName')"
              prop="tenantName"
              :label="t('tenantList.colName')"
              min-width="150"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.tenantName" :text="String(row.tenantName)" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('description')"
              prop="description"
              :label="t('tenantList.colDescription')"
              min-width="180"
            >
              <template #default="{ row }">
                <CopyableText
                  v-if="row.description"
                  :text="String(row.description)"
                  :copyable="false"
                />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('createdBy')"
              prop="createdBy"
              :label="t('tenantList.colCreatedBy')"
              width="108"
            >
              <template #default="{ row }">
                <CopyableText
                  v-if="row.createdBy"
                  :text="String(row.createdBy)"
                  :copyable="false"
                />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <DatetimeColumn
              v-if="isColVisible('createdAt')"
              prop="createdAt"
              :label="t('tenantList.colCreatedAt')"
            />
            <el-table-column :label="t('tenantList.statusLabel')" width="120">
              <template #default="{ row }">
                <StatusTag :value="String(row.status ?? '')" category="tenant" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('allowSharedWorkerFallback')"
              :label="t('tenantList.colSharedWorkerFallback')"
              width="116"
            >
              <template #default="{ row }">
                <el-tag
                  size="small"
                  effect="plain"
                  :type="row.allowSharedWorkerFallback === false ? 'warning' : 'info'"
                >
                  {{
                    row.allowSharedWorkerFallback === false
                      ? t('tenantList.sharedWorkerFallbackOff')
                      : t('tenantList.sharedWorkerFallbackOn')
                  }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('tenantList.colActions')"
              :width="tenantActionColumnWidth"
              align="right"
            >
              <template #default="{ row }">
                <div class="table-actions tenant-row-actions">
                  <!-- 所有行统一走相同按钮槽位与「更多」折叠节奏，避免当前租户行平铺 3 个长按钮导致错位 -->
                  <RowActions :actions="rowActions(row as Tenant)" />
                </div>
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </SectionCard>

    <TenantFormDialog v-model="formVisible" :initial="formInitial" @saved="onTenantSaved" />
    <TenantBatchCreateDialog
      v-model="batchVisible"
      :items="rows"
      @saved="load"
      @result="showResult"
    />
    <TenantInitConfigDialog
      v-model="initVisible"
      :target-tenant-id="initTargetTenantId"
      @result="showResult"
    />
    <TenantCopyConfigDialog v-model="copyVisible" :items="rows" @result="showResult" />

    <el-dialog
      v-model="resultVisible"
      :title="t('tenantList.resultDialogTitle')"
      width="var(--dialog-w-md)"
    >
      <JsonPreview class="result-json" :data="resultJson" />
      <template #footer>
        <el-button type="primary" @click="resultVisible = false">{{ t('common.ok') }}</el-button>
      </template>
    </el-dialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { Plus } from '@lucide/vue'

  const { t, te } = useI18n({ useScope: 'global' })
  import {
    listTenants,
    suspendTenant,
    activateTenant,
    type Tenant,
    type TenantListQuery,
    type TenantStatus,
  } from '@/api/tenants'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'
  import { useTenantStore } from '@/stores/tenant'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import { canManageTenants as hasTenantAdminAccess } from '@/utils/tenantAccess'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { showCreateSuccess } from '@/composables/useCreateSuccess'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import TenantFormDialog from './components/TenantFormDialog.vue'
  import TenantBatchCreateDialog from './components/TenantBatchCreateDialog.vue'
  import TenantInitConfigDialog from './components/TenantInitConfigDialog.vue'
  import TenantCopyConfigDialog from './components/TenantCopyConfigDialog.vue'

  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { switchTenant } = useTenantSwitch()
  const listRemote = ref(true)
  const { filterBusy, runSearch, runReset } = useListFilterFeedback(listRemote)

  const queryDraft = reactive<{
    keyword: string
    status: TenantStatus | ''
  }>({ keyword: '', status: '' })

  interface TenantQuery {
    keyword: string
    status: TenantStatus | ''
  }
  const {
    loading,
    error: loadError,
    query,
    pageNo,
    pageSize,
    total,
    rows,
    setQuery,
    resetPage,
    goToPage,
    changePageSize,
    load: loadPaged,
  } = usePagedList<Tenant, TenantQuery>({
    initialQuery: { keyword: '', status: '' },
    initialPageSize: 15,
    tenantScoped: false,
  })
  function commitFilters() {
    setQuery({ keyword: queryDraft.keyword.trim(), status: queryDraft.status })
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const tenantStatusOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'tenantStatus'))
  const tenantStatusSegmentValue = computed(() => {
    if (!queryDraft.status) return 'ALL'
    return queryDraft.status === 'ACTIVE' || queryDraft.status === 'SUSPENDED'
      ? queryDraft.status
      : 'CUSTOM'
  })
  const tenantAdvancedStatus = computed<TenantStatus | ''>({
    get: () =>
      queryDraft.status === 'ACTIVE' || queryDraft.status === 'SUSPENDED' ? '' : queryDraft.status,
    set: (value) => {
      queryDraft.status = typeof value === 'string' ? (value as TenantStatus) : ''
      void onSearch()
    },
  })
  const tenantStatusSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: 'ALL', label: t('dateRangePicker.all'), tone: 'neutral' },
    { value: 'ACTIVE', label: t('enum.tenantStatus.ACTIVE'), tone: 'success' },
    {
      value: 'SUSPENDED',
      label: t('enum.tenantStatus.SUSPENDED'),
      tone: 'muted',
    },
  ])
  const tenantAdvancedStatusOptions = computed(() =>
    tenantStatusOptions.value
      .filter((option) => option.value !== 'ACTIVE' && option.value !== 'SUSPENDED')
      .map((option) => {
        const key = `enum.tenantStatus.${option.value}`
        return { ...option, label: te(key) ? t(key) : option.label }
      }),
  )

  function onTenantStatusModeChange(value: string) {
    queryDraft.status = value === 'ACTIVE' || value === 'SUSPENDED' ? value : ''
    void onSearch()
  }

  const canManageTenants = computed(() => hasTenantAdminAccess(auth.userInfo?.permissions ?? []))

  // 列设置(proto 头部「☰ 列」):TENANT/状态为必选;proto 未展示的列默认隐藏,可按需开
  const columnDefs = computed(() => [
    { key: 'tenantId', label: t('common.tenantId'), hideable: false },
    { key: 'tenantName', label: t('tenantList.colName') },
    {
      key: 'description',
      label: t('tenantList.colDescription'),
      defaultHidden: true,
      showAbove: 'xl' as const,
    },
    { key: 'createdBy', label: t('tenantList.colCreatedBy'), defaultHidden: true },
    {
      key: 'createdAt',
      label: t('tenantList.colCreatedAt'),
      defaultHidden: true,
      showAbove: 'xxl' as const,
    },
    { key: 'allowSharedWorkerFallback', label: t('tenantList.colSharedWorkerFallback') },
    { key: 'status', label: t('tenantList.statusLabel'), hideable: false },
  ])

  // 用于"引导式空状态":仅在没有筛选 + 没数据时才展示"新增第一个"CTA
  // 有 keyword 或 status 过滤时,空数据应说"未找到符合条件",而不是诱导新增
  const hasActiveFilters = computed(() => !!query.value.keyword || !!query.value.status)

  async function load(): Promise<boolean> {
    return loadPaged(
      (ctx) => {
        const q: TenantListQuery = {
          pageNo: ctx.pageNo,
          pageSize: ctx.pageSize,
        }
        if (ctx.query.keyword) q.keyword = ctx.query.keyword
        if (ctx.query.status) q.status = ctx.query.status
        return listTenants(q)
      },
      (resp) => {
        rows.value = resp.items ?? []
        total.value = Number(resp.total ?? 0)
      },
      { clearOnError: true, rethrow: false },
    )
  }

  function onSearch() {
    return runSearch(async () => {
      commitFilters()
      resetPage()
      return await load()
    })
  }

  function onReset() {
    return runReset(async () => {
      queryDraft.keyword = ''
      queryDraft.status = ''
      setQuery({ keyword: '', status: '' })
      resetPage()
      return await load()
    })
  }

  function onPage(p: number) {
    goToPage(p)
    void load()
  }

  function onPageSize(s: number) {
    changePageSize(s)
    void load()
  }

  // ── 表单弹窗 ─────────────────────────────────────────
  const formVisible = ref(false)
  const formInitial = ref<Tenant | null>(null)

  function openCreate() {
    if (!canManageTenants.value) return
    formInitial.value = null
    formVisible.value = true
  }

  function openEdit(row: Tenant) {
    if (!canManageTenants.value) return
    formInitial.value = row
    formVisible.value = true
  }

  // ── 行操作工厂(给 <RowActions> 用)─────────────────────────────
  const tenantActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [
        t('tenantList.actionSwitch'),
        t('tenantList.actionEdit'),
        t('tenantList.actionInitConfig'),
        t('tenantList.actionSuspend'),
        t('tenantList.actionResume'),
      ],
      {
        minWidth: 248,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function rowActions(row: Tenant): RowAction[] {
    const isCurrent = row.tenantId === tenant.tenantId
    const isActive = row.status === 'ACTIVE'
    const acts: RowAction[] = []
    // 主操作:设为当前 / 已是当前（所有行保留同一主槽位，保持每行操作列对齐）
    acts.push({
      key: 'switch',
      label: isCurrent ? t('tenantList.currentTag') : t('tenantList.actionSwitch'),
      primary: !isCurrent,
      disabled: isCurrent || !isActive || tenant.tenantSwitchPending,
      onClick: () => {
        if (!isCurrent) void switchToTenant(row)
      },
    })
    if (canManageTenants.value) {
      acts.push({
        key: 'edit',
        label: t('tenantList.actionEdit'),
        onClick: () => openEdit(row),
      })
      acts.push({
        key: 'init',
        label: t('tenantList.actionInitConfig'),
        // 非当前租户（4 个操作）时归入“更多”菜单并与编辑分隔；当前租户（3 个操作）按全局规则平铺展示
        divided: true,
        onClick: () => openInitConfig(row),
      })
      if (isActive) {
        acts.push({
          key: 'suspend',
          label: t('tenantList.actionSuspend'),
          danger: true,
          divided: true,
          onClick: () => confirmSuspend(row),
        })
      } else {
        acts.push({
          key: 'activate',
          label: t('tenantList.actionResume'),
          divided: true,
          onClick: () => confirmActivate(row),
        })
      }
    }
    return acts
  }

  // ── 批量 / 复制 / 初始化 ─────────────────────────────
  const batchVisible = ref(false)
  const copyVisible = ref(false)
  const initVisible = ref(false)
  const initTargetTenantId = ref('')

  // 创建租户后:刷新列表 + 弹出"去初始化 / 留在列表"引导卡片;编辑只刷新
  // 解决体检"病根 2:做完就完事,没下一步引导"——新租户最关键的下一步就是初始化基础配置
  async function onTenantSaved(payload: { tenantId: string; created: boolean }) {
    await load()
    if (!payload.created) return
    showCreateSuccess({
      title: t('tenantList.createdCardTitle'),
      message: t('tenantList.createdCardMessage', { id: payload.tenantId }),
      primary: {
        label: t('tenantList.createdCardPrimary'),
        onClick: () => {
          initTargetTenantId.value = payload.tenantId
          initVisible.value = true
        },
      },
      secondary: { label: t('tenantList.createdCardSecondary') },
    })
  }

  function openInitConfig(row: Tenant) {
    if (!canManageTenants.value) return
    initTargetTenantId.value = row.tenantId
    initVisible.value = true
  }

  // ── 暂停 / 恢复 ───────────────────────────────────────
  async function confirmSuspend(row: Tenant) {
    if (!canManageTenants.value) return
    try {
      await confirmDanger({
        reversible: true,
        verb: t('tenantList.suspendConfirmVerb'),
        target: t('tenantList.confirmTarget', { id: row.tenantId }),
        consequence: t('tenantList.suspendConfirmConsequence'),
        confirmButtonText: t('tenantList.suspendConfirmButton'),
      })
      await suspendTenant(row.tenantId)
      ElMessage.success(t('tenantList.suspendedToast'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function confirmActivate(row: Tenant) {
    if (!canManageTenants.value) return
    try {
      await confirmDanger({
        reversible: true,
        verb: t('tenantList.activateConfirmVerb'),
        target: t('tenantList.confirmTarget', { id: row.tenantId }),
        consequence: t('tenantList.activateConfirmConsequence'),
        confirmButtonText: t('tenantList.activateConfirmButton'),
      })
      await activateTenant(row.tenantId)
      ElMessage.success(t('tenantList.activatedToast'))
      await load()
    } catch {
      /* cancel */
    }
  }

  function tenantRowClassName({ row }: { row: Record<string, unknown> }) {
    return row.tenantId === tenant.tenantId ? 'current-row' : ''
  }

  async function switchToTenant(row: Tenant) {
    if (!(await switchTenant(row.tenantId))) return
    ElMessage.success(t('tenantList.switchedToast', { id: row.tenantId }))
    // 切租户后必须刷新 auth profile,否则 role/menus/permissions 还是上一个租户的。
    // 同时 await,避免侧边栏 / 路由 guard 在过渡窗口期用旧权限渲染或放行。
    try {
      await auth.fetchMe()
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[tenant-switch] fetchMe failed:', err)
    }
  }

  // ── 结果展示 ─────────────────────────────────────────
  const resultVisible = ref(false)
  const resultJson = ref<unknown>(null)

  function showResult(data: unknown) {
    resultJson.value = data
    resultVisible.value = true
  }

  onMounted(load)
</script>

<style scoped>
  .tenant-status-filter {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    max-width: 100%;
  }

  .tenant-status-filter__advanced {
    width: clamp(140px, 12.5vw, 180px);
    max-width: 100%;
  }

  .result-json {
    margin: 0;
    max-height: 400px;
  }

  /* TENANT 列:mono 主色可点(dump: 12px / accent / IBM Plex Mono / pointer);当前租户不可再切 */
  .tl-code {
    display: inline-block;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    text-align: left;
    font-size: 12px;
    color: var(--color-primary-text);
    font-family: var(--font-mono);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
    border-radius: var(--radius-xs);
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .tl-code:hover:not(:disabled) {
    text-decoration: underline;
  }

  .tl-code:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .tl-code.is-current,
  .tl-code:disabled {
    cursor: default;
    text-decoration: none;
    font-weight: 600;
  }

  /* proto 操作列右对齐:配置 + ⋯ 靠右 */
  .tenant-row-actions {
    justify-content: flex-end;
    flex-wrap: nowrap;
    gap: 6px;
  }

  .tenant-row-actions :deep(.row-actions) {
    flex-wrap: nowrap;
  }
</style>
