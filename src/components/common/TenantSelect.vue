<template>
  <el-select
    ref="selectRef"
    :model-value="modelValue"
    filterable
    remote
    remote-show-suffix
    reserve-keyword
    default-first-option
    :show-arrow="false"
    :offset="6"
    :popper-class="resolvedPopperClass"
    :fit-input-width="fitInputWidth"
    :clearable="clearable"
    :remote-method="search"
    :loading="searching || loading"
    :placeholder="placeholder || t('common.searchTenant')"
    :aria-label="ariaLabel || placeholder || t('common.searchTenant')"
    :size="size"
    :class="resolvedSelectClass"
    :style="selectStyleNormalized"
    :disabled="disabled"
    @update:model-value="onSelectValue"
    @visible-change="onVisibleChange"
    @input="onNativeInput"
    @compositionstart="hasQuery = true"
    @clear="onClear"
  >
    <template v-if="$slots.prefix" #prefix>
      <slot name="prefix" />
    </template>
    <el-option
      v-for="item in displayOptions"
      :key="item.tenant.tenantId"
      :label="optionDisplayLabel(item.tenant)"
      :value="item.tenant.tenantId"
    >
      <div class="tenant-option" :title="optionLabel(item.tenant)">
        <span
          v-if="hasMarkerColumn"
          class="tenant-option__marker"
          :class="item.marker ? `is-${item.marker}` : ''"
          :title="markerTooltip(item.marker)"
          :aria-label="markerTooltip(item.marker) || undefined"
        >
          <Check v-if="item.marker === 'current'" :size="13" aria-hidden="true" />
          <Clock v-else-if="item.marker === 'recent'" :size="12" aria-hidden="true" />
        </span>
        <span v-if="showName && item.tenant.tenantName" class="tenant-option__primary">{{
          item.tenant.tenantName
        }}</span>
        <span
          :class="showName && item.tenant.tenantName ? 'tenant-option__code' : 'tenant-option__id'"
          >{{ item.tenant.tenantId }}</span
        >
        <span
          v-if="item.tenant.status && item.tenant.status !== 'ACTIVE'"
          class="tenant-option__status"
          :data-status="item.tenant.status"
        >
          {{ resolveEnumLabel('tenantStatus', item.tenant.status) }}
        </span>
      </div>
    </el-option>
  </el-select>
</template>

<script setup lang="ts">
  import { rankTenantsByKeyword } from './tenantSearchRank'
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, Clock } from '@lucide/vue'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { listTenants, type Tenant } from '@/api/tenants'
  import { useTenantStore } from '@/stores/tenant'

  const props = withDefaults(
    defineProps<{
      modelValue?: string
      placeholder?: string
      ariaLabel?: string
      size?: 'small' | 'default' | 'large'
      disabled?: boolean
      /** @deprecated 请改用 `selectClass`，例如 `query-w-200` */
      selectStyle?: string
      /** 应用于底层 `el-select` 的工具类 */
      selectClass?: string
      /** 应用于下拉浮层的类名 */
      popperClass?: string
      /** 下拉浮层与输入框严格等宽 */
      fitInputWidth?: boolean
      /** 是否显示清空按钮（顶栏切换器不可置空，关闭可避免悬停抖动） */
      clearable?: boolean
      /** 是否在下拉项中展示租户名称 */
      showName?: boolean
      /** 是否按「当前租户 / 最近使用 / 全部租户」分组（用于顶栏全局切换器） */
      groupRecent?: boolean
      /** 外部加载态（如租户切换刷新权限期间） */
      loading?: boolean
    }>(),
    {
      modelValue: '',
      placeholder: '',
      ariaLabel: '',
      size: 'default',
      disabled: false,
      selectStyle: 'width: 200px',
      selectClass: '',
      popperClass: '',
      fitInputWidth: false,
      clearable: true,
      showName: true,
      groupRecent: false,
      loading: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()
  const tenantStore = useTenantStore()

  const emit = defineEmits<{
    'update:modelValue': [value: string]
  }>()

  interface ElSelectExpose {
    focus?: () => void
    blur?: () => void
    toggleMenu?: () => void
    $el?: HTMLElement
  }

  const selectRef = ref<ElSelectExpose | null>(null)
  const dropdownVisible = ref(false)
  const hasQuery = ref(false)
  const resolvedSelectClass = computed(() => props.selectClass?.trim() || '')
  const resolvedPopperClass = computed(() =>
    ['tenant-select-popper', props.popperClass?.trim()].filter(Boolean).join(' '),
  )

  const selectStyleNormalized = computed(() => {
    // 调用方使用宽度工具类时，内联 `width` 会覆盖类样式，因此这里不再写入内联宽度。
    if (props.selectClass?.trim()) return undefined
    return props.selectStyle?.trim() ? props.selectStyle : undefined
  })

  const searching = ref(false)
  const options = ref<Tenant[]>([])
  const defaultOptions = ref<Tenant[]>([])
  const hasLoadedDefault = ref(false)
  const allTenantsLoaded = ref(false)

  // 永远从下拉里隐藏的 tenant_id:
  //   - 'default'        配置模板库(V55 seed),新租户初始化时复制 queue/window/calendar
  //   - 'default-tenant' V42 演示账号孤儿;V148 自动清,残留兜底
  //   - 'system'         admin 账号宿主,不是业务工作租户(管理页 /system/* 不依赖切到这里)
  // 后端列表接口若未过滤,前端兜底再过一遍(防御性双层)
  const HIDDEN_TENANTS = new Set(['default', 'default-tenant', 'system'])
  const DEFAULT_PAGE_SIZE = 50

  let searchTimer: ReturnType<typeof setTimeout> | null = null
  let fetchSeq = 0

  function filterDefaultLocally(keyword: string): Tenant[] {
    const lower = keyword.toLowerCase()
    const matched = defaultOptions.value.filter(
      (item) =>
        item.tenantId.toLowerCase().includes(lower) ||
        item.tenantName?.toLowerCase().includes(lower),
    )
    return rankTenantsByKeyword(matched, keyword)
  }

  async function fetchTenants(keyword?: string, opts?: { silent?: boolean }) {
    const seq = ++fetchSeq
    // 已有选项时不切入 loading 空态，避免下拉面板先塌缩成“加载中”再撑开造成明显抖动。
    if (!opts?.silent && options.value.length === 0) {
      searching.value = true
    }
    try {
      const res = await listTenants({ keyword, pageNo: 1, pageSize: DEFAULT_PAGE_SIZE })
      if (seq !== fetchSeq) return
      const visible = res.items.filter((t) => !HIDDEN_TENANTS.has(t.tenantId))
      const ranked = rankTenantsByKeyword(visible, keyword)
      options.value = ranked
      if (!keyword) {
        defaultOptions.value = ranked
        hasLoadedDefault.value = true
        allTenantsLoaded.value =
          res.total <= res.items.length || res.items.length < DEFAULT_PAGE_SIZE
      }
    } catch {
      if (seq === fetchSeq && options.value.length === 0) options.value = []
    } finally {
      if (seq === fetchSeq) searching.value = false
    }
  }

  function search(query: string) {
    const trimmed = query.trim()
    hasQuery.value = trimmed.length > 0
    if (searchTimer) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
    // 聚焦展开时 Element Plus 会触发 remoteMethod('')；若默认列表已就绪则直接同步复用，零抖动。
    if (!trimmed) {
      if (hasLoadedDefault.value) {
        options.value = defaultOptions.value
        return
      }
      void fetchTenants()
      return
    }
    if (allTenantsLoaded.value) {
      options.value = filterDefaultLocally(trimmed)
      return
    }
    searchTimer = setTimeout(() => {
      searchTimer = null
      void fetchTenants(trimmed, { silent: options.value.length > 0 })
    }, 180)
  }

  function onNativeInput(event: Event) {
    const target = event.target
    if (target instanceof HTMLInputElement) {
      hasQuery.value = target.value.length > 0
    }
  }

  function onVisibleChange(visible: boolean) {
    dropdownVisible.value = visible
    if (visible) {
      if (hasLoadedDefault.value && !hasQuery.value) {
        options.value = defaultOptions.value
      } else if (!hasLoadedDefault.value && !searching.value) {
        void fetchTenants()
      }
      return
    }
    hasQuery.value = false
    if (searchTimer) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
  }

  function toggle() {
    if (props.disabled) return
    const inst = selectRef.value
    if (!inst) return
    if (dropdownVisible.value) {
      inst.blur?.()
      return
    }
    if (typeof inst.toggleMenu === 'function') {
      inst.toggleMenu()
      inst.focus?.()
      return
    }
    const wrapper = inst.$el?.querySelector<HTMLElement>('.el-select__wrapper')
    if (wrapper) {
      wrapper.click()
      return
    }
    inst.focus?.()
  }

  defineExpose({ toggle })

  function onSelectValue(value: string) {
    hasQuery.value = false
    emit('update:modelValue', value)
  }

  function onClear() {
    hasQuery.value = false
    if (searchTimer) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
    if (hasLoadedDefault.value) {
      options.value = defaultOptions.value
      return
    }
    void fetchTenants()
  }

  function optionLabel(tenant: Tenant) {
    return tenant.tenantName ? `${tenant.tenantName} (${tenant.tenantId})` : tenant.tenantId
  }

  function optionDisplayLabel(tenant: Tenant) {
    if (props.groupRecent && props.showName && tenant.tenantName) {
      return tenant.tenantName
    }
    return tenant.tenantId
  }

  type TenantOptionMarker = 'current' | 'recent' | ''

  const shouldOrderByRecency = computed(
    () => props.groupRecent && !hasQuery.value && options.value.length > 0,
  )

  const displayOptions = computed<Array<{ tenant: Tenant; marker: TenantOptionMarker }>>(() => {
    const currentId = props.modelValue?.trim() || ''
    if (!shouldOrderByRecency.value) {
      return options.value.map((tenant) => ({
        tenant,
        marker: props.groupRecent && currentId && tenant.tenantId === currentId ? 'current' : '',
      }))
    }
    const byId = new Map(options.value.map((item) => [item.tenantId, item]))
    const currentMatch = currentId ? byId.get(currentId) : undefined
    const recentItems: Tenant[] = []
    for (const recentId of tenantStore.recentTenantIds) {
      if (recentId === currentId) continue
      const match = byId.get(recentId)
      if (match) recentItems.push(match)
      if (recentItems.length >= 3) break
    }
    const usedIds = new Set<string>([
      ...(currentMatch ? [currentMatch.tenantId] : []),
      ...recentItems.map((item) => item.tenantId),
    ])
    const restItems = options.value.filter((item) => !usedIds.has(item.tenantId))
    const rows: Array<{ tenant: Tenant; marker: TenantOptionMarker }> = []
    if (currentMatch) rows.push({ tenant: currentMatch, marker: 'current' })
    for (const tenant of recentItems) rows.push({ tenant, marker: 'recent' })
    for (const tenant of restItems) rows.push({ tenant, marker: '' })
    return rows
  })

  const hasMarkerColumn = computed(() => displayOptions.value.some((item) => item.marker !== ''))

  function markerTooltip(marker: TenantOptionMarker): string {
    if (marker === 'current') return t('common.tenantGroupCurrent')
    if (marker === 'recent') return t('common.tenantGroupRecent')
    return ''
  }

  onMounted(() => void fetchTenants())
  onBeforeUnmount(() => {
    if (searchTimer) clearTimeout(searchTimer)
    fetchSeq += 1
  })
</script>

<style scoped>
  .tenant-option {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
    line-height: 1.25;
  }

  .tenant-option__marker {
    flex: 0 0 14px;
    width: 14px;
    height: 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--color-text-tertiary);
  }

  .tenant-option__marker.is-current {
    color: var(--color-primary-text);
  }

  .tenant-option__marker.is-recent {
    color: var(--color-text-tertiary);
  }

  .tenant-option__primary {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .tenant-option__code {
    flex: 0 0 auto;
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  .tenant-option__id {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .tenant-option__name {
    flex: 0 1 auto;
    max-width: 52%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 400;
  }

  .tenant-option__status {
    flex: 0 0 auto;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-warning) 14%, transparent);
    color: var(--color-warning-text);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1.35;
  }

  :deep(.el-select__selected-item .tenant-option__marker),
  :deep(.el-select__selected-item .tenant-option__name),
  :deep(.el-select__selected-item .tenant-option__status) {
    display: none;
  }

  :deep(.el-select__selected-item .tenant-option__id) {
    max-width: 100%;
  }

  :global(.tenant-select-popper) {
    min-width: min(260px, calc(100vw - 32px));
    max-width: min(340px, calc(100vw - 32px));
  }

  :global(.tenant-select-popper .el-select-dropdown__list) {
    padding: 5px;
  }

  :global(.tenant-select-popper .el-select-dropdown__item) {
    display: flex;
    align-items: center;
    height: 32px;
    min-height: 32px;
    line-height: 1.25;
    padding: 0 12px;
    margin: 1px 0;
    border-radius: var(--radius-sm);
  }

  :global(.tenant-select-popper .el-select-dropdown__item .tenant-option__id) {
    font-family: var(--font-mono);
    font-size: 12.5px;
    letter-spacing: 0.015em;
  }

  :global(.tenant-select-popper .el-select-dropdown__item.is-selected) {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  :global(.tenant-select-popper .el-select-dropdown__item.is-selected .tenant-option__primary),
  :global(.tenant-select-popper .el-select-dropdown__item.is-selected .tenant-option__id) {
    color: var(--color-primary-text);
    font-weight: 600;
  }
</style>
