<template>
  <el-select
    :model-value="modelValue"
    filterable
    remote
    reserve-keyword
    default-first-option
    :popper-class="resolvedPopperClass"
    :fit-input-width="fitInputWidth"
    clearable
    :remote-method="search"
    :loading="searching"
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
      v-for="tenant in options"
      :key="tenant.tenantId"
      :label="tenant.tenantId"
      :value="tenant.tenantId"
    >
      <div class="tenant-option" :title="optionLabel(tenant)">
        <span class="tenant-option__id">{{ tenant.tenantId }}</span>
        <span v-if="tenant.tenantName" class="tenant-option__name">{{ tenant.tenantName }}</span>
        <span
          v-if="tenant.status && tenant.status !== 'ACTIVE'"
          class="tenant-option__status"
          :data-status="tenant.status"
        >
          {{ resolveEnumLabel('tenantStatus', tenant.status) }}
        </span>
      </div>
    </el-option>
  </el-select>
</template>

<script setup lang="ts">
  import { rankTenantsByKeyword } from './tenantSearchRank'
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { listTenants, type Tenant } from '@/api/tenants'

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
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const emit = defineEmits<{
    'update:modelValue': [value: string]
  }>()

  const hasQuery = ref(false)
  const resolvedSelectClass = computed(() =>
    [props.selectClass?.trim(), !hasQuery.value ? 'tenant-select--idle-caret' : '']
      .filter(Boolean)
      .join(' '),
  )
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

  // 永远从下拉里隐藏的 tenant_id:
  //   - 'default'        配置模板库(V55 seed),新租户初始化时复制 queue/window/calendar
  //   - 'default-tenant' V42 演示账号孤儿;V148 自动清,残留兜底
  //   - 'system'         admin 账号宿主,不是业务工作租户(管理页 /system/* 不依赖切到这里)
  // 后端列表接口若未过滤,前端兜底再过一遍(防御性双层)
  const HIDDEN_TENANTS = new Set(['default', 'default-tenant', 'system'])

  let searchTimer: ReturnType<typeof setTimeout> | null = null
  let fetchSeq = 0

  async function fetchTenants(keyword?: string) {
    const seq = ++fetchSeq
    searching.value = true
    try {
      const res = await listTenants({ keyword, pageNo: 1, pageSize: 50 })
      if (seq !== fetchSeq) return
      const visible = res.items.filter((t) => !HIDDEN_TENANTS.has(t.tenantId))
      options.value = rankTenantsByKeyword(visible, keyword)
    } catch {
      if (seq === fetchSeq) options.value = []
    } finally {
      if (seq === fetchSeq) searching.value = false
    }
  }

  function search(query: string) {
    hasQuery.value = query.length > 0
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      searchTimer = null
      void fetchTenants(query || undefined)
    }, 180)
  }

  function onNativeInput(event: Event) {
    const target = event.target
    if (target instanceof HTMLInputElement) {
      hasQuery.value = target.value.length > 0
    }
  }

  function onVisibleChange(visible: boolean) {
    if (!visible) {
      hasQuery.value = false
    }
  }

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
    void fetchTenants()
  }

  function optionLabel(tenant: Tenant) {
    return tenant.tenantName ? `${tenant.tenantId} ${tenant.tenantName}` : tenant.tenantId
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
    line-height: 1.2;
  }

  .tenant-option__id {
    flex: 0 0 auto;
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    font-weight: 650;
  }

  .tenant-option__name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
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

  :deep(.el-select__selected-item .tenant-option__name),
  :deep(.el-select__selected-item .tenant-option__status) {
    display: none;
  }

  :deep(.el-select__selected-item .tenant-option__id) {
    max-width: 100%;
  }

  /* 仅点击展开尚未输入筛选词时隐藏输入光标，避免光标落在已选租户文本左侧造成错位感 */
  .tenant-select--idle-caret :deep(.el-select__input) {
    caret-color: transparent;
  }

  :global(.tenant-select-popper) {
    min-width: min(240px, calc(100vw - 32px)) !important;
    max-width: min(300px, calc(100vw - 32px));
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
    padding: 0 10px;
    margin: 1px 0;
    border-radius: var(--radius-sm);
  }

  :global(.tenant-select-popper .el-select-dropdown__item.is-selected) {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }

  :global(.tenant-select-popper .el-select-dropdown__item.is-selected .tenant-option__id) {
    color: var(--color-primary-text);
  }
</style>
