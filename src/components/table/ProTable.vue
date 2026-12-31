<template>
  <div ref="rootRef" class="pro-table">
    <div v-if="$slots.query" class="pro-table__query">
      <slot name="query" />
    </div>
    <div
      v-if="$slots.toolbar || (showColumnSettingsControl && !inlineColSettings)"
      class="pro-table__toolbar"
      :class="{ 'pro-table__toolbar--col-only': !$slots.toolbar && showColumnSettingsControl }"
    >
      <slot name="toolbar" />
      <!-- 列设置:有自定义 toolbar 时留在右侧；无 toolbar 且存在 ListPageQueryBar 时内联挂载进筛选操作组尾部，不另起一行 -->
      <div v-if="showColumnSettingsControl && !inlineColSettings" class="pro-table__col-settings">
        <el-popover
          placement="bottom-end"
          trigger="click"
          :width="240"
          popper-class="pro-table__col-popover"
        >
          <template #reference>
            <el-button
              size="small"
              text
              class="pro-table__col-trigger"
              :icon="Operation"
              :title="t('proTable.columnSettings.trigger')"
              :aria-label="t('proTable.columnSettings.trigger')"
            >
              <span class="sr-only">{{ t('proTable.columnSettings.trigger') }}</span>
            </el-button>
          </template>
          <div class="pro-table__col-panel">
            <div class="pro-table__col-panel-head">
              <span class="pro-table__col-panel-title">{{
                t('proTable.columnSettings.title')
              }}</span>
              <div class="pro-table__col-panel-ops">
                <el-button link size="small" @click="selectAllColumns">{{
                  t('proTable.columnSettings.selectAll')
                }}</el-button>
                <el-button link size="small" @click="invertColumns">{{
                  t('proTable.columnSettings.invert')
                }}</el-button>
                <el-button link size="small" @click="resetColumns">{{
                  t('proTable.columnSettings.reset')
                }}</el-button>
              </div>
            </div>
            <div class="pro-table__col-list">
              <el-checkbox
                v-for="def in columnDefs"
                :key="def.key"
                :model-value="isColVisible(def.key)"
                :disabled="def.hideable === false"
                :title="def.hideable === false ? t('proTable.columnSettings.required') : ''"
                @update:model-value="(v: unknown) => toggleColumn(def.key, v === true)"
              >
                {{ def.label }}
              </el-checkbox>
            </div>
          </div>
        </el-popover>
      </div>
    </div>
    <Teleport v-if="inlineColSettings && queryTailTarget" :to="queryTailTarget">
      <div class="pro-table__col-settings pro-table__col-settings--inline">
        <el-popover
          placement="bottom-end"
          trigger="click"
          :width="240"
          popper-class="pro-table__col-popover"
        >
          <template #reference>
            <el-button
              class="pro-table__col-trigger pro-table__col-trigger--inline"
              :icon="Operation"
              :title="t('proTable.columnSettings.trigger')"
              :aria-label="t('proTable.columnSettings.trigger')"
            >
              <span class="sr-only">{{ t('proTable.columnSettings.trigger') }}</span>
            </el-button>
          </template>
          <div class="pro-table__col-panel">
            <div class="pro-table__col-panel-head">
              <span class="pro-table__col-panel-title">{{
                t('proTable.columnSettings.title')
              }}</span>
              <div class="pro-table__col-panel-ops">
                <el-button link size="small" @click="selectAllColumns">{{
                  t('proTable.columnSettings.selectAll')
                }}</el-button>
                <el-button link size="small" @click="invertColumns">{{
                  t('proTable.columnSettings.invert')
                }}</el-button>
                <el-button link size="small" @click="resetColumns">{{
                  t('proTable.columnSettings.reset')
                }}</el-button>
              </div>
            </div>
            <div class="pro-table__col-list">
              <el-checkbox
                v-for="def in columnDefs"
                :key="def.key"
                :model-value="isColVisible(def.key)"
                :disabled="def.hideable === false"
                :title="def.hideable === false ? t('proTable.columnSettings.required') : ''"
                @update:model-value="(v: unknown) => toggleColumn(def.key, v === true)"
              >
                {{ def.label }}
              </el-checkbox>
            </div>
          </div>
        </el-popover>
      </div>
    </Teleport>
    <TableSkeleton v-if="loading && !data.length" :rows="skeletonRows" />
    <!-- 加载失败 + 没有历史数据时,展示错误态(可选 retry CTA);避免和"暂无数据"混淆 -->
    <EmptyState v-else-if="error && !data.length" variant="error" :description="resolvedErrorText">
      <template v-if="onRetry" #action>
        <el-button type="primary" :icon="Refresh" @click="onRetry">{{
          t('common.retry')
        }}</el-button>
      </template>
    </EmptyState>
    <template v-else>
      <div
        class="pro-table__body"
        :class="{ 'is-refreshing': loading }"
        :style="autoFillHeight && fillMaxHeight ? { maxHeight: `${fillMaxHeight}px` } : undefined"
        :aria-busy="loading"
      >
        <div v-if="showProgressSweep" class="pro-table__progress" aria-hidden="true" />
        <el-table
          ref="tableRef"
          :data="data as Record<PropertyKey, unknown>[]"
          :max-height="autoFillHeight ? fillMaxHeight : undefined"
          stripe
          size="small"
          highlight-current-row
          :border="border"
          class="pro-table__table console-table"
          v-bind="$attrs"
          @header-dragend="onHeaderDragend"
        >
          <!-- 默认插槽透出 isColVisible:接入列设置的页面用它给每列加 v-if;
             不读这两个 slot prop 的旧页面行为完全不变(向后兼容) -->
          <slot :is-col-visible="isColVisible" :visible-keys="visibleKeys" />
          <!-- 空态留在表体内，列头保留。有筛选时统一「筛选无结果 + 重置」，
             不用页面的新建引导；无筛选时才用 #empty。 -->
          <template #empty>
            <ListEmptyState
              v-if="hasActiveFilters"
              filtered
              :filtered-description="resolvedFilteredEmpty"
              @reset="emit('reset')"
            />
            <slot v-else-if="$slots.empty" name="empty" />
            <EmptyState v-else variant="empty" :description="resolvedEmpty" :image-size="80" />
          </template>
        </el-table>
      </div>
      <ProPagination
        v-if="showPager && paginationMode === 'cursor'"
        class="pro-table__pager"
        mode="cursor"
        :page-size="pageSize"
        :has-more="hasMore"
        :has-prev="hasPrev"
        :page-sizes="pageSizes"
        @next="emit('cursorNext')"
        @prev="emit('cursorPrev')"
        @size-change="onSizeChange"
      />
      <TablePagerBar
        v-if="showPager && paginationMode === 'page'"
        class="pro-table__pager"
        :page="page"
        :page-size="pageSize"
        :total="total"
        :page-sizes="pageSizes"
        :hide-when-single-page="hidePagerWhenSinglePage"
        @update:page="onPageChange"
        @update:page-size="onSizeChange"
      />
      <FloatingBulkBar
        v-if="$slots['bulk-actions']"
        :selected-count="selectedCount"
        @clear="onClearBulkSelection"
      >
        <slot name="bulk-actions" />
      </FloatingBulkBar>
    </template>
  </div>
</template>

<script setup lang="ts">
  import {
    computed,
    nextTick,
    onActivated,
    onBeforeUnmount,
    onMounted,
    provide,
    ref,
    useSlots,
    watch,
  } from 'vue'
  import type { TableInstance } from 'element-plus'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import { RefreshCw as Refresh, SlidersHorizontal as Operation } from '@lucide/vue'
  import type { PaginationMode } from '@/api/pagination'
  import { PRO_TABLE_QUERY_TAIL_KEY } from './proTableContext'
  import { resolveProTableBottomGap, resolveProTableFillHeight } from './proTableLayout'
  import {
    collectTableColumnMeasurements,
    computeAutoFitPlan,
    snapshotOriginalColumnSpec,
    type ElTableColumnLike,
  } from './proTableAutoFit'
  import { useResponsive } from '@/composables/useResponsive'
  import { useRefreshSpin } from '@/composables/useRefreshSpin'
  import { STORAGE_KEYS } from '@/constants/storageKeys'

  /**
   * 列设置的列描述。key 与页面里 el-table-column 的标识一一对应。
   * - hideable:false → 必选列(状态/操作等),checkbox 灰显不可取消
   * - defaultHidden:true → 默认隐藏的工程字段(instanceNo/queue/trace 等)
   * - hideBelow:'compact'|'tablet' → 窄屏（≤1024px / ≤1280px）自动收起次要列，用户手动调整后优先尊重用户选择
   * - showAbove:'xl'|'xxl' → 宽屏（容器宽 ≥1320px / ≥1560px，避开 1440×900 基准）自动展开高价值工程列，填补大屏留白
   */
  interface ProTableColumnDef {
    key: string
    label: string
    hideable?: boolean
    defaultHidden?: boolean
    hideBelow?: 'compact' | 'tablet'
    showAbove?: 'xl' | 'xxl'
  }

  const { t, locale } = useI18n({ useScope: 'global' })
  import TableSkeleton from '@/components/table/TableSkeleton.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import FloatingBulkBar from '@/components/table/FloatingBulkBar.vue'
  import ProPagination from '@/components/common/ProPagination.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import { DEFAULT_PAGE_SIZES } from '@/constants/pagination'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      // el-table `data` 要求 mutable any[]。这里用 unknown[](非 readonly)既兼容
      // el-table 内部赋值,也保留对调用方"传 RemoteData<T>[] 等子集"的接纳。
      data: unknown[]
      loading?: boolean
      total: number
      /** 1-based，与 OpenAPI PageRequest.pageNo 一致 */
      page: number
      pageSize: number
      /** 单元格线框表格 */
      border?: boolean
      /** 空数据文案;不传则用 i18n proTable.empty */
      emptyText?: string
      /** 有筛选条件时的空数据文案;不传则用 i18n proTable.filteredEmpty */
      filteredEmptyText?: string
      /** 当前是否有筛选条件激活 */
      hasActiveFilters?: boolean
      showPager?: boolean
      /** 仅一页数据时隐藏分页条 */
      hidePagerWhenSinglePage?: boolean
      pageSizes?: number[]
      paginationMode?: PaginationMode
      hasMore?: boolean
      hasPrev?: boolean
      /** 启用列显隐逻辑时是否展示列设置入口;设计还原页可关闭入口但保留默认列集 */
      showColumnSettings?: boolean
      /** 骨架屏行数（首次加载时显示） */
      skeletonRows?: number
      /** 加载失败状态(优先于 emptyText 展示);传 Error 或任意 truthy 值 */
      error?: unknown
      /** 错误态文案;不传则取 error.message 或"加载失败,请重试" */
      errorText?: string
      /** 可选重试回调,传了就在错误态渲染"重试"按钮 */
      onRetry?: () => unknown
      /** pageSize 持久化到 localStorage(默认开,opt-out 用 false) */
      persistPageSize?: boolean
      /** 持久化 key 后缀;不传则自动用 route.path,确保每页独立 */
      persistKey?: string
      /**
       * 列设置能力开关:传入唯一 id(如 'job-instances')即启用列显隐工具,
       * 选择持久化到 localStorage('protable-cols:<id>')。不传则该能力完全关闭,行为不变。
       */
      columnConfigId?: string
      /** 列描述(配合 columnConfigId);声明每列 key/label/可隐藏性/默认隐藏 */
      columnDefs?: ProTableColumnDef[]
      /** 表格自适应视口高度 */
      autoFillHeight?: boolean
      /** 是否启用全局智能列宽（按表头与采样行内容动态防截断、防大屏空白拉伸，默认开启） */
      autoFitColumns?: boolean
      /** 已勾选行数（配合 #bulk-actions 插槽展示底部悬浮批量操作条） */
      selectedCount?: number
    }>(),
    {
      loading: false,
      border: true,
      hasActiveFilters: false,
      showPager: true,
      hidePagerWhenSinglePage: false,
      pageSizes: () => [...DEFAULT_PAGE_SIZES],
      paginationMode: 'page',
      hasMore: false,
      hasPrev: false,
      showColumnSettings: true,
      skeletonRows: 6,
      error: undefined,
      persistPageSize: false,
      autoFillHeight: false,
      autoFitColumns: true,
      selectedCount: 0,
    },
  )

  // pageSize 持久化:用户在 A 页选 50,刷新或 B 页回 A 页应该还是 50,而不是掉回 20
  // key:'pro-table:pageSize:' + (显式传的 persistKey ?? 当前路由 path)
  const route = useRoute()
  const storageKey = computed(
    () => STORAGE_KEYS.proTablePageSizePrefix + (props.persistKey || route.path || 'global'),
  )

  onMounted(() => {
    if (!props.persistPageSize) return
    try {
      const saved = Number(localStorage.getItem(storageKey.value))
      const savedPageSizeCanBeRestored =
        saved > 0 && saved !== props.pageSize && (props.pageSizes ?? []).includes(saved)
      if (savedPageSizeCanBeRestored) {
        emit('update:pageSize', saved)
      }
    } catch {
      /* localStorage 不可用(隐身模式 / quota) — 忽略 */
    }
  })

  const slots = useSlots()
  const queryTailTarget = ref<HTMLElement | null>(null)
  provide(PRO_TABLE_QUERY_TAIL_KEY, queryTailTarget)

  // ── 列显隐(column settings)──────────────────────────────────────────────
  // 仅当同时传入 columnConfigId + 非空 columnDefs 时启用;否则整套能力关闭。
  const hasColumnSettings = computed(
    () => !!props.columnConfigId && (props.columnDefs?.length ?? 0) > 0,
  )
  const showColumnSettingsControl = computed(
    () => props.showColumnSettings && hasColumnSettings.value,
  )
  const inlineColSettings = computed(
    () => !slots.toolbar && showColumnSettingsControl.value && Boolean(queryTailTarget.value),
  )
  const colStorageKey = computed(
    () => STORAGE_KEYS.proTableColumnsPrefix + (props.columnConfigId ?? ''),
  )

  // 用"隐藏 key 集合"建模:默认值 = 声明了 defaultHidden 的列。
  const hiddenKeys = ref<Set<string>>(new Set())

  function defaultHiddenSet(): Set<string> {
    const defaultHiddenColumns = (props.columnDefs ?? []).filter((column) => column.defaultHidden)
    const defaultHiddenKeys = defaultHiddenColumns.map((column) => column.key)
    return new Set(defaultHiddenKeys)
  }

  function loadHiddenFromStorage() {
    if (!hasColumnSettings.value) return
    hasUserColumnOverride.value = false
    let next = defaultHiddenSet()
    try {
      const raw = localStorage.getItem(colStorageKey.value)
      if (raw) {
        const saved = JSON.parse(raw) as string[]
        if (Array.isArray(saved)) {
          const knownColumnKeys = (props.columnDefs ?? []).map((column) => column.key)
          const known = new Set(knownColumnKeys)
          // 必选列(hideable:false)永不隐藏,过滤掉脏数据
          const requiredColumns = (props.columnDefs ?? []).filter(
            (column) => column.hideable === false,
          )
          const requiredColumnKeys = requiredColumns.map((column) => column.key)
          const required = new Set(requiredColumnKeys)
          const validSavedKeys = saved.filter((key) => known.has(key) && !required.has(key))
          next = new Set(validSavedKeys)
          hasUserColumnOverride.value = true
        }
      }
    } catch {
      /* localStorage 不可用 / JSON 坏 — 回退默认 */
    }
    hiddenKeys.value = next
  }

  function persistHidden() {
    if (!hasColumnSettings.value) return
    try {
      localStorage.setItem(colStorageKey.value, JSON.stringify([...hiddenKeys.value]))
    } catch {
      /* localStorage 不可用 — 忽略 */
    }
  }

  const { isCompact, isDesktop } = useResponsive()
  const hasUserColumnOverride = ref(false)
  const tableContainerWidth = ref(0)
  const columnDefMap = computed(() => {
    const map = new Map<string, ProTableColumnDef>()
    for (const def of props.columnDefs ?? []) {
      map.set(def.key, def)
    }
    return map
  })

  function isAutoHiddenByViewport(key: string): boolean {
    if (hasUserColumnOverride.value) return false
    const rule = columnDefMap.value.get(key)?.hideBelow
    if (rule === 'compact') return isCompact.value
    if (rule === 'tablet') return !isDesktop.value
    return false
  }

  function isAutoShownByViewport(key: string): boolean {
    if (hasUserColumnOverride.value) return false
    const rule = columnDefMap.value.get(key)?.showAbove
    if (!rule) return false
    const width = tableContainerWidth.value
    if (rule === 'xl') return width >= 1320
    if (rule === 'xxl') return width >= 1560
    return false
  }

  function isColVisible(key: string): boolean {
    // 没启用列设置时一律可见,保证不接入的页面零影响
    if (!hasColumnSettings.value) return true
    if (hiddenKeys.value.has(key)) return isAutoShownByViewport(key)
    return !isAutoHiddenByViewport(key)
  }

  const visibleKeys = computed(() =>
    (props.columnDefs ?? []).map((d) => d.key).filter((k) => isColVisible(k)),
  )

  function toggleColumn(key: string, visible: boolean) {
    const def = (props.columnDefs ?? []).find((d) => d.key === key)
    if (def?.hideable === false) return // 必选列不可隐藏
    const next = new Set(hiddenKeys.value)
    if (!hasUserColumnOverride.value) {
      for (const item of props.columnDefs ?? []) {
        if (isAutoHiddenByViewport(item.key)) next.add(item.key)
        if (isAutoShownByViewport(item.key)) next.delete(item.key)
      }
      hasUserColumnOverride.value = true
    }
    if (visible) next.delete(key)
    else next.add(key)
    hiddenKeys.value = next
    persistHidden()
  }

  function selectAllColumns() {
    hasUserColumnOverride.value = true
    hiddenKeys.value = new Set()
    persistHidden()
  }

  function invertColumns() {
    const next = new Set<string>()
    for (const def of props.columnDefs ?? []) {
      // 必选列保持可见;其余按当前实际显隐取反
      if (def.hideable === false) continue
      if (isColVisible(def.key)) next.add(def.key)
    }
    hasUserColumnOverride.value = true
    hiddenKeys.value = next
    persistHidden()
  }

  function resetColumns() {
    hasUserColumnOverride.value = false
    hiddenKeys.value = defaultHiddenSet()
    try {
      localStorage.removeItem(colStorageKey.value)
    } catch {
      /* localStorage 不可用 — 忽略 */
    }
    clearPersistedColumnWidths()
    scheduleAutoFit(true)
  }

  onMounted(loadHiddenFromStorage)
  // columnConfigId 切换(如同组件复用到不同页面)时重载持久化选择
  watch(() => props.columnConfigId, loadHiddenFromStorage)

  // ── 列宽拖拽持久化(header-dragend) + 全局智能列宽(autoFitColumns)───────────
  // 用户拖拽表头调整列宽后按页面/表标识持久化，刷新不重置；列设置点击「重置」时同步清空。
  type DraggedTableColumn = ElTableColumnLike

  const colWidthStorageKey = computed(
    () =>
      STORAGE_KEYS.proTableColumnWidthsPrefix +
      (props.columnConfigId || props.persistKey || route.path || 'global'),
  )

  function columnWidthKey(col: DraggedTableColumn): string {
    return (col.columnKey || col.property || col.label || '').trim()
  }

  function loadPersistedColumnWidths(): Record<string, number> {
    try {
      const raw = localStorage.getItem(colWidthStorageKey.value)
      if (!raw) return {}
      /* json-parse-safe: 仅包含本地持久化的列名->整数像素宽映射，无大整数 */
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      const result: Record<string, number> = {}
      for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 48 && val <= 800) {
          result[key] = Math.round(val)
        }
      }
      return result
    } catch {
      return {}
    }
  }

  let lastAutoFitWidth = 0
  let autoFitFrame: number | undefined

  function applyPersistedAndAutoFitWidths(force = false) {
    const table = tableRef.value as unknown as {
      $el?: HTMLElement
      store?: { states?: { columns?: { value?: DraggedTableColumn[] } } }
      doLayout?: () => void
    }
    const cols = table?.store?.states?.columns?.value
    if (!Array.isArray(cols) || cols.length === 0) return

    const saved = props.border ? loadPersistedColumnWidths() : {}
    const tableEl =
      table.$el ?? (rootRef.value?.querySelector('.pro-table__table') as HTMLElement | null)

    if (!props.autoFitColumns || !tableEl) {
      let changed = false
      for (const col of cols) {
        const key = columnWidthKey(col)
        const width = key ? saved[key] : undefined
        if (width && col.width !== width) {
          col.width = width
          col.realWidth = width
          changed = true
        }
      }
      if (changed) table.doLayout?.()
      return
    }

    const measured = collectTableColumnMeasurements(tableEl, cols, saved, columnWidthKey)
    if (!measured || measured.containerWidth <= 0) return
    if (!force && Math.abs(measured.containerWidth - lastAutoFitWidth) < 2) return
    lastAutoFitWidth = measured.containerWidth

    const plan = computeAutoFitPlan(measured.containerWidth, measured.inputs)
    if (plan.items.length !== cols.length) return

    let changed = false
    for (let i = 0; i < cols.length; i += 1) {
      const col = cols[i]
      const item = plan.items[i]
      const spec = snapshotOriginalColumnSpec(col)
      if (item.isPrimaryFlex) {
        if (col.width !== undefined || col.minWidth !== spec.origMinWidth) {
          col.width = undefined
          col.minWidth = spec.origMinWidth
          changed = true
        }
      } else if (col.width !== item.width) {
        col.width = item.width
        col.realWidth = item.width
        changed = true
      }
    }
    if (changed) {
      table.doLayout?.()
    }
  }

  function scheduleAutoFit(force = false) {
    if (force) lastAutoFitWidth = 0
    if (typeof requestAnimationFrame !== 'function') {
      void nextTick(() => applyPersistedAndAutoFitWidths(force))
      return
    }
    if (autoFitFrame !== undefined) cancelAnimationFrame(autoFitFrame)
    autoFitFrame = requestAnimationFrame(() => {
      autoFitFrame = undefined
      applyPersistedAndAutoFitWidths(force)
    })
  }

  function onHeaderDragend(newWidth: number, _oldWidth: number, column: DraggedTableColumn) {
    if (!props.border || !Number.isFinite(newWidth)) return
    const key = columnWidthKey(column)
    if (!key) return
    const clamped = Math.min(800, Math.max(48, Math.round(newWidth)))
    const saved = loadPersistedColumnWidths()
    saved[key] = clamped
    try {
      localStorage.setItem(colWidthStorageKey.value, JSON.stringify(saved))
    } catch {
      /* localStorage 不可用 — 忽略 */
    }
  }

  function clearPersistedColumnWidths() {
    try {
      localStorage.removeItem(colWidthStorageKey.value)
    } catch {
      /* localStorage 不可用 — 忽略 */
    }
  }

  onMounted(() => {
    void nextTick(() => scheduleAutoFit(true))
  })
  watch(colWidthStorageKey, () => {
    void nextTick(() => scheduleAutoFit(true))
  })

  const resolvedEmpty = computed(() => props.emptyText?.trim() || t('proTable.empty'))
  const resolvedFilteredEmpty = computed(
    () => props.filteredEmptyText?.trim() || t('proTable.filteredEmpty'),
  )

  const resolvedErrorText = computed(() => {
    if (props.errorText?.trim()) return props.errorText.trim()
    if (props.error instanceof Error && props.error.message) {
      const error = props.error
      const fallbackMessage = t('empty.error')
      return userErrorMessage(error, fallbackMessage)
    }
    return t('proTable.loadFailed')
  })

  const emit = defineEmits<{
    (e: 'update:page', v: number): void
    (e: 'update:pageSize', v: number): void
    (e: 'change'): void
    (e: 'cursorNext'): void
    (e: 'cursorPrev'): void
    (e: 'reset'): void
    (e: 'clearSelection'): void
  }>()

  function onClearBulkSelection() {
    tableRef.value?.clearSelection()
    emit('clearSelection')
  }

  // 暴露内部 el-table 句柄,供批量选择场景清空勾选(useBulkSelection.bindTable 用)
  const tableRef = ref<TableInstance>()
  defineExpose({
    clearSelection: () => tableRef.value?.clearSelection(),
    toggleRowSelection: (row: unknown, selected?: boolean) =>
      tableRef.value?.toggleRowSelection(row as Record<string, unknown>, selected),
  })

  // ── 自适应视口高度:表体内滚、表头/分页钉住、页面不滚(笔记本首屏零滚) ──────────
  const rootRef = ref<HTMLElement>()
  const fillMaxHeight = ref<number | undefined>(undefined)
  // 极速刷新（<50ms）时保证表顶 2px 轻光条平滑扫过至少 360ms，不拦截点击，提供明确“已更新”视觉确认
  const { spinning: showProgressSweep } = useRefreshSpin(() => Boolean(props.loading), 360)

  function recomputeFillHeight() {
    if (!props.autoFillHeight) {
      fillMaxHeight.value = undefined
      return
    }
    // 弹层(抽屉/对话框)内的表格不按视口算高:那里由弹层自身滚动,视口高度会算错。
    if (rootRef.value?.closest('.el-drawer__body, .el-dialog__body')) {
      fillMaxHeight.value = undefined
      return
    }
    // 首屏骨架期间表体尚未挂载，先借 .table-skeleton 的顶边预算出准确高度，避免表格初挂时先无上限撑开再缩回闪烁
    const anchorEl = rootRef.value?.querySelector(
      '.pro-table__table, .table-skeleton',
    ) as HTMLElement | null
    if (!anchorEl) return
    const rect = anchorEl.getBoundingClientRect()
    // KeepAlive 离页或非活动 Tab 隐藏时宽高为 0，不能用 top=0 污染 fillMaxHeight 导致切回时跳闪
    if (rect.width === 0 && rect.height === 0) return
    const scrollWrap = rootRef.value?.closest('.layout-main__body-wrap') as HTMLElement | null
    const scrollTop = scrollWrap?.scrollTop ?? 0
    const viewportBottom = scrollWrap
      ? Math.min(window.innerHeight, scrollWrap.getBoundingClientRect().bottom)
      : window.innerHeight
    // 补偿滚动偏移，确保即使容器曾轻微滚动也能按首屏未滚动位置算出准确一屏表高
    const top = rect.top + scrollTop
    const pagerEl = rootRef.value?.querySelector('.pro-table__pager') as HTMLElement | null
    const pagerMounted = Boolean(pagerEl)
    const pagerVisible = pagerMounted && (pagerEl?.getClientRects().length ?? 0) > 0
    const pagerH = pagerVisible ? (pagerEl?.getBoundingClientRect().height ?? 0) : 0
    const bottomGap = resolveProTableBottomGap(
      rootRef.value,
      scrollWrap,
      pagerVisible ? pagerEl : null,
    )
    const next = resolveProTableFillHeight({
      top,
      viewportBottom,
      pagerHeight: pagerH,
      // 已挂载但被 v-show 隐藏时不扣占位；尚未挂载时才按默认高度预估
      showPager: props.showPager && (!pagerMounted || pagerVisible),
      bottomGap,
    })
    if (next !== fillMaxHeight.value) {
      fillMaxHeight.value = next
    }
  }

  function syncHorizontalScrollRegion() {
    const wrap = rootRef.value?.querySelector(
      '.el-table__body-wrapper .el-scrollbar__wrap',
    ) as HTMLElement | null
    if (!wrap) return
    const scrollable = wrap.scrollWidth > wrap.clientWidth + 1
    if (scrollable) {
      wrap.setAttribute('role', 'region')
      wrap.tabIndex = 0
      wrap.setAttribute('aria-label', t('proTable.scrollRegion'))
    } else if (wrap.getAttribute('role') === 'region') {
      wrap.removeAttribute('role')
      wrap.removeAttribute('tabindex')
      wrap.removeAttribute('aria-label')
    }
  }

  let scrollRegionFrame: number | undefined

  function scheduleScrollRegionSync() {
    if (typeof requestAnimationFrame !== 'function') return
    if (scrollRegionFrame !== undefined) cancelAnimationFrame(scrollRegionFrame)
    scrollRegionFrame = requestAnimationFrame(() => {
      scrollRegionFrame = undefined
      syncHorizontalScrollRegion()
    })
  }

  function syncContainerWidth() {
    const w = Math.floor(rootRef.value?.clientWidth ?? 0)
    if (w > 0 && w !== tableContainerWidth.value) {
      tableContainerWidth.value = w
    }
  }

  const scheduleRecompute = () =>
    nextTick(() => {
      syncContainerWidth()
      recomputeFillHeight()
      syncHorizontalScrollRegion()
      scheduleAutoFit(true)
      // 列布局/字体落位后宽度可能再变化，补一帧同步横向滚动区域语义。
      scheduleScrollRegionSync()
    })
  let ro: ResizeObserver | undefined
  onMounted(() => {
    scheduleRecompute()
    if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
      ro = new ResizeObserver(() => {
        syncContainerWidth()
        recomputeFillHeight()
        syncHorizontalScrollRegion()
        scheduleAutoFit(false)
      })
      ro.observe(rootRef.value)
      // 同步观察直接父级与 Tab/工作卡容器：上方异步摘要条（如 AI 治理概览卡）加载撑高时自动重算表高，消除外层滚动条
      const layoutHost = rootRef.value.closest(
        '.embedded-tab-pane, .workspace-card__body, .layout-main__content',
      ) as HTMLElement | null
      if (layoutHost && layoutHost !== rootRef.value) {
        ro.observe(layoutHost)
      } else if (rootRef.value.parentElement) {
        ro.observe(rootRef.value.parentElement)
      }
      const queryEl = rootRef.value.querySelector('.pro-table__query')
      if (queryEl) ro.observe(queryEl)
      const toolbarEl = rootRef.value.querySelector('.pro-table__toolbar')
      if (toolbarEl) ro.observe(toolbarEl)
      const pagerEl = rootRef.value.querySelector('.pro-table__pager')
      if (pagerEl) ro.observe(pagerEl)
      const scrollWrap = rootRef.value.querySelector('.el-table__body-wrapper .el-scrollbar__wrap')
      if (scrollWrap) ro.observe(scrollWrap)
    }
    window.addEventListener('resize', scheduleRecompute)
  })
  onActivated(scheduleRecompute)
  onBeforeUnmount(() => {
    ro?.disconnect()
    if (scrollRegionFrame !== undefined) {
      cancelAnimationFrame(scrollRegionFrame)
      scrollRegionFrame = undefined
    }
    if (autoFitFrame !== undefined) {
      cancelAnimationFrame(autoFitFrame)
      autoFitFrame = undefined
    }
    window.removeEventListener('resize', scheduleRecompute)
  })
  // 数据/加载态变化(行数变了、筛选收起展开导致表格上移)后重算；列显隐/语言/分页变化时同步重测
  watch(
    () => [
      props.data,
      props.data?.length,
      props.loading,
      props.autoFillHeight,
      props.total,
      props.pageSize,
      visibleKeys.value.join('|'),
      locale?.value,
    ],
    scheduleRecompute,
  )

  function onPageChange(p: number) {
    emit('update:page', p)
    emit('change')
  }

  function onSizeChange(s: number) {
    if (props.persistPageSize) {
      try {
        localStorage.setItem(storageKey.value, String(s))
      } catch {
        /* localStorage 不可用 — 忽略 */
      }
    }
    emit('update:pageSize', s)
    emit('update:page', 1)
    emit('change')
  }
</script>

<style scoped>
  .pro-table {
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    align-self: stretch;
  }

  /* query slot 内的 ListPageQueryBar 自管 margin-bottom,这里清 0 避免叠加;
     非 ListPageQueryBar 内容(自定义 toolbar 之类)需要自己加 margin */
  .pro-table__query {
    margin-bottom: 0;
  }

  /* 工具行:实时状态/批量条在左、列设置在右,正常文档流一行。
     此前 height:0 + 绝对定位把内容叠进表头(「●实时」压住「状态」列),已废弃该 hack。 */
  .pro-table__toolbar {
    min-height: 0;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pro-table__toolbar:has(> *) {
    margin-bottom: var(--page-block-gap);
  }

  .pro-table__toolbar--col-only:has(> *) {
    margin-top: -4px;
    margin-bottom: var(--page-block-gap);
  }

  /* button-height-ok: 仅含列设置按钮的紧凑工具条 */
  .pro-table__toolbar--col-only :deep(.el-button--small) {
    min-height: 24px;
    padding: 3px 9px;
    font-size: var(--font-size-xs);
  }

  .pro-table__col-settings {
    margin-left: auto;
  }

  .pro-table__col-settings--inline {
    margin-left: 0;
    display: inline-flex;
    align-items: center;
  }

  .pro-table__col-trigger {
    width: var(--control-height-sm);
    min-width: var(--control-height-sm);
    height: var(--control-height-sm);
    padding: 0 !important;
    justify-content: center;
    color: var(--color-text-secondary);
  }

  .pro-table__col-trigger--inline {
    width: var(--control-height-md, 30px);
    min-width: var(--control-height-md, 30px);
    height: var(--control-height-md, 30px);
  }

  .pro-table__col-trigger :deep(> span) {
    margin-left: 0 !important;
  }

  .pro-table__col-panel-head {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 8px;
  }

  .pro-table__col-panel-title {
    font-weight: 600;
    font-size: 13px;
  }

  .pro-table__col-panel-ops {
    display: flex;
    gap: 8px;
  }

  .pro-table__col-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 320px;
    overflow-y: auto;
  }

  .pro-table__body {
    position: relative;
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-height: 0;
    animation: pro-table-enter var(--motion-duration-fast) var(--motion-ease-standard);
  }

  @keyframes pro-table-enter {
    from {
      opacity: 0.86;
    }
    to {
      opacity: 1;
    }
  }

  .pro-table__body > :deep(.console-table) {
    flex: 1 1 auto;
  }

  .pro-table__body.is-refreshing :deep(.el-table__body-wrapper) {
    opacity: 0.58;
    transition: opacity 0.16s ease;
    pointer-events: none;
  }

  .pro-table__progress {
    position: absolute;
    inset: 0 0 auto 0;
    height: 2px;
    z-index: 5;
    overflow: hidden;
    border-radius: var(--radius-content) var(--radius-content) 0 0;
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
  }

  .pro-table__progress::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 36%;
    background: var(--color-primary);
    animation: pro-table-progress-slide 1.1s ease-in-out infinite;
  }

  @keyframes pro-table-progress-slide {
    0% {
      transform: translateX(-100%);
    }
    100% {
      transform: translateX(380%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pro-table__body {
      animation: none;
    }

    .pro-table__body.is-refreshing :deep(.el-table__body-wrapper) {
      transition: none;
    }

    .pro-table__progress::after {
      animation: none;
      width: 100%;
      opacity: 0.65;
    }
  }

  .pro-table__pager {
    width: 100%;
    min-width: 0;
  }
</style>
