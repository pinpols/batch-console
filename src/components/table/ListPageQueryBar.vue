<template>
  <el-form
    ref="formRef"
    inline
    class="query-form"
    :class="[
      `query-form--cols-${cols}`,
      { 'query-form--label-left': labelLeft, 'query-form--single-row': overflowCount > 0 },
    ]"
    v-bind="attrs"
    @submit.prevent="onFormSubmit"
  >
    <slot name="leading" />
    <slot />
    <el-form-item
      v-if="showTrailing || overflowCount > 0"
      ref="actionsRef"
      class="query-actions button-row--gap"
    >
      <!-- prepend(已保存筛选等辅助控件)与操作按钮同行,不再占字段格(label 上置布局下孤格突兀) -->
      <slot name="prepend" />
      <el-button
        v-if="overflowCount > 0"
        ref="moreTriggerRef"
        native-type="button"
        class="query-more-trigger"
        :class="{ 'is-active': moreOpen || overflowActiveCount > 0 }"
        :aria-expanded="moreOpen"
        aria-haspopup="dialog"
        @click="toggleMorePopover"
      >
        <SlidersHorizontal :size="13" aria-hidden="true" />
        <span>{{ t('common.moreFilters') }}</span>
        <span class="query-more-trigger__badge" :class="{ 'is-filled': overflowActiveCount > 0 }">
          {{ overflowActiveCount > 0 ? overflowActiveCount : `+${overflowCount}` }}
        </span>
      </el-button>
      <el-button
        v-if="showSearch"
        type="primary"
        native-type="submit"
        :icon="Search"
        :loading="filterBusy"
        :disabled="disabled"
      >
        {{ t('common.search') }}
      </el-button>
      <el-button
        v-if="showReset"
        native-type="button"
        :disabled="disabled || filterBusy"
        @click="onResetClick"
      >
        {{ t('common.reset') }}
      </el-button>
      <span
        v-if="showQueryActions && showToolActions"
        class="query-actions__sep toolbar-divider toolbar-divider--inline"
        aria-hidden="true"
      />
      <el-button
        v-if="showRefresh"
        native-type="button"
        class="query-icon-btn"
        :class="{ 'is-refresh-spinning': refreshSpinning }"
        :icon="Refresh"
        :title="t('common.refresh')"
        :aria-label="t('common.refresh')"
        :aria-busy="refreshSpinning"
        :disabled="disabled"
        @click="onRefreshClick"
      >
        <span class="sr-only">{{ t('common.refresh') }}</span>
      </el-button>
      <!-- ProTable 无独立 toolbar 时，把“列设置”图标按钮内联挂载于此，不另起一行 -->
      <span ref="tailRef" class="query-actions__tail" />
    </el-form-item>

    <!-- 方案 A：窄屏溢出筛选项统一收进悬浮 Popover，主行永远保持单行不折行 -->
    <Teleport to="body">
      <div
        v-show="moreOpen && overflowCount > 0"
        ref="popoverRef"
        class="query-more-popover"
        role="dialog"
        :aria-label="t('common.moreFiltersTitle')"
        :style="popoverStyle"
      >
        <div class="query-more-popover__head">
          <span class="query-more-popover__title">{{ t('common.moreFiltersTitle') }}</span>
          <button
            type="button"
            class="query-more-popover__close"
            :aria-label="t('common.close')"
            @click="closeMorePopover(true)"
          >
            <X :size="14" aria-hidden="true" />
          </button>
        </div>
        <div
          ref="overflowHostRef"
          class="query-more-popover__body"
          @input="refreshActiveCount"
          @change="refreshActiveCount"
          @click="scheduleRefreshActiveCount"
        />
        <div v-if="overflowCount > 0 && showQueryActions" class="query-more-popover__foot">
          <el-button
            v-if="showReset"
            size="small"
            native-type="button"
            :disabled="disabled || filterBusy"
            @click="onResetClick"
          >
            {{ t('common.reset') }}
          </el-button>
          <el-button
            v-if="showSearch"
            size="small"
            type="primary"
            native-type="button"
            :icon="Search"
            :loading="filterBusy"
            :disabled="disabled"
            @click="onPopoverSearch"
          >
            {{ t('common.search') }}
          </el-button>
        </div>
      </div>
    </Teleport>
  </el-form>
</template>

<script setup lang="ts">
  import {
    computed,
    inject,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    useAttrs,
    useSlots,
  } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Search, SlidersHorizontal, X } from '@lucide/vue'
  import { useRefreshSpin } from '@/composables/useRefreshSpin'
  import { PRO_TABLE_QUERY_TAIL_KEY } from './proTableContext'
  import { computeQueryBarKeepCount, countActiveOverflowFilters } from './queryBarOverflow'
  const { t } = useI18n({ useScope: 'global' })

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      /** 查询 / 重置按钮 loading */
      filterBusy?: boolean
      /** 刷新按钮 loading；不传则与 filterBusy 相同 */
      refreshBusy?: boolean
      disabled?: boolean
      showSearch?: boolean
      showReset?: boolean
      showRefresh?: boolean
      /** 网格列数 2/3/4 三档,默认 3。字段少用 2,字段多用 4 */
      cols?: 2 | 3 | 4
      /** 保留 prop 兼容既有调用方；桌面筛选栏已统一为紧凑单行，不再渲染收缩开关 */
      collapsible?: boolean
      /**
       * 桌面端默认左置单行（'auto' / 'left'），大幅压缩首屏筛选高度；
       * 仅在明确需要上下堆叠时传入 'top'，窄屏（<= 720px）自动回落上置。
       */
      labelPosition?: 'auto' | 'top' | 'left'
    }>(),
    {
      filterBusy: false,
      refreshBusy: undefined,
      disabled: false,
      showSearch: true,
      showReset: true,
      showRefresh: true,
      cols: 3,
      collapsible: false,
      labelPosition: 'auto',
    },
  )

  const emit = defineEmits<{
    search: []
    reset: []
    refresh: []
  }>()

  const attrs = useAttrs()
  const slots = useSlots()

  const labelLeft = computed(() => props.labelPosition !== 'top')

  const refreshLoading = computed(() =>
    props.refreshBusy === undefined ? props.filterBusy : props.refreshBusy,
  )
  const { spinning: refreshSpinning, triggerSpin: triggerRefreshSpin } = useRefreshSpin(
    () => refreshLoading.value,
  )
  function onRefreshClick() {
    triggerRefreshSpin()
    emit('refresh')
  }

  const tailRef = ref<HTMLElement | null>(null)
  const formRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
  const actionsRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
  const moreTriggerRef = ref<{ $el?: HTMLElement } | HTMLElement | null>(null)
  const popoverRef = ref<HTMLElement | null>(null)
  const overflowHostRef = ref<HTMLElement | null>(null)
  const proTableTail = inject(PRO_TABLE_QUERY_TAIL_KEY, null)
  const showTrailing = computed(
    () =>
      props.showSearch ||
      props.showReset ||
      props.showRefresh ||
      Boolean(slots.prepend) ||
      Boolean(proTableTail),
  )
  const showQueryActions = computed(() => props.showSearch || props.showReset)
  const showToolActions = computed(() => props.showRefresh)

  const overflowCount = ref(0)
  const overflowActiveCount = ref(0)
  const moreOpen = ref(false)
  const popoverPos = ref({ top: 0, left: 0 })
  const popoverStyle = computed(() => ({
    top: `${popoverPos.value.top}px`,
    left: `${popoverPos.value.left}px`,
  }))

  let movedItems: HTMLElement[] = []
  let recomputing = false
  let rafId = 0
  let resizeObserver: ResizeObserver | null = null
  let mutationObserver: MutationObserver | null = null

  function resolveEl(target: { $el?: HTMLElement } | HTMLElement | null): HTMLElement | null {
    if (!target) return null
    return target instanceof HTMLElement ? target : (target.$el ?? null)
  }

  function restoreMovedItems(formEl: HTMLElement | null) {
    if (!formEl || !movedItems.length) {
      movedItems = []
      return
    }
    const actionsEl = resolveEl(actionsRef.value)
    for (const item of movedItems) {
      if (actionsEl && actionsEl.parentElement === formEl) {
        formEl.insertBefore(item, actionsEl)
      } else {
        formEl.appendChild(item)
      }
    }
    movedItems = []
  }

  function refreshActiveCount() {
    overflowActiveCount.value = countActiveOverflowFilters(overflowHostRef.value)
  }

  function scheduleRefreshActiveCount() {
    window.setTimeout(refreshActiveCount, 60)
  }

  function updatePopoverPosition() {
    const triggerEl = resolveEl(moreTriggerRef.value)
    if (!triggerEl) return
    const rect = triggerEl.getBoundingClientRect()
    const panelWidth = Math.min(360, window.innerWidth - 24)
    const left = Math.max(
      12,
      Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - 12),
    )
    const top = Math.min(rect.bottom + 6, window.innerHeight - 120)
    popoverPos.value = { top: Math.round(top), left: Math.round(left) }
  }

  function closeMorePopover(returnFocus = false) {
    moreOpen.value = false
    if (returnFocus) resolveEl(moreTriggerRef.value)?.focus()
  }

  function toggleMorePopover() {
    moreOpen.value = !moreOpen.value
    if (moreOpen.value) {
      void nextTick(() => {
        updatePopoverPosition()
        refreshActiveCount()
      })
    }
  }

  function onFormSubmit() {
    if (moreOpen.value) moreOpen.value = false
    emit('search')
  }

  function onPopoverSearch() {
    moreOpen.value = false
    emit('search')
  }

  function onResetClick() {
    emit('reset')
    scheduleRefreshActiveCount()
  }

  function recomputeOverflow() {
    if (recomputing) return
    const formEl = resolveEl(formRef.value)
    const hostEl = overflowHostRef.value
    if (!formEl || !hostEl) return

    recomputing = true
    try {
      restoreMovedItems(formEl)
      const formWidth = formEl.clientWidth
      if (formWidth <= 640) {
        overflowCount.value = 0
        overflowActiveCount.value = 0
        moreOpen.value = false
        return
      }

      const style = getComputedStyle(formEl)
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
      const gap = parseFloat(style.columnGap) || 8
      const availableWidth = Math.max(0, formWidth - padX)

      const actionsEl = resolveEl(actionsRef.value)
      const triggerEl = resolveEl(moreTriggerRef.value)
      const triggerW = triggerEl ? triggerEl.getBoundingClientRect().width + gap : 0
      const actionsWidth = actionsEl
        ? Math.max(0, actionsEl.getBoundingClientRect().width - triggerW)
        : 0

      const filterItems = Array.from(formEl.children).filter(
        (child): child is HTMLElement =>
          child instanceof HTMLElement &&
          child.classList.contains('el-form-item') &&
          !child.classList.contains('query-actions') &&
          child.getBoundingClientRect().width > 0,
      )

      const itemWidths = filterItems.map((el) => Math.ceil(el.getBoundingClientRect().width))
      const keepCount = computeQueryBarKeepCount({
        availableWidth,
        actionsWidth,
        itemWidths,
        gap,
      })

      if (keepCount >= filterItems.length) {
        overflowCount.value = 0
        overflowActiveCount.value = 0
        moreOpen.value = false
        return
      }

      const overflowItems = filterItems.slice(keepCount)
      for (const item of overflowItems) {
        hostEl.appendChild(item)
      }
      movedItems = overflowItems
      overflowCount.value = overflowItems.length
      refreshActiveCount()
      if (moreOpen.value) {
        void nextTick(updatePopoverPosition)
      }
    } finally {
      recomputing = false
    }
  }

  function scheduleRecompute() {
    if (rafId) cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(() => {
      rafId = 0
      recomputeOverflow()
    })
  }

  function onGlobalPointerDown(event: PointerEvent) {
    if (!moreOpen.value) return
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    if (popoverRef.value?.contains(target)) return
    if (resolveEl(moreTriggerRef.value)?.contains(target)) return
    // Element Plus 下拉/日期弹层挂载在 body 下，操作内部选项时不关闭「更多筛选」
    if (target.closest('.el-popper, .el-select-dropdown, .el-picker-panel')) return
    closeMorePopover(false)
  }

  function onGlobalKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && moreOpen.value) {
      closeMorePopover(true)
    }
  }

  onMounted(() => {
    if (proTableTail) proTableTail.value = tailRef.value
    const formEl = resolveEl(formRef.value)
    if (formEl && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleRecompute)
      resizeObserver.observe(formEl)
    }
    if (formEl && typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        if (!recomputing) scheduleRecompute()
      })
      mutationObserver.observe(formEl, { childList: true })
    }
    window.addEventListener('pointerdown', onGlobalPointerDown, true)
    window.addEventListener('keydown', onGlobalKeyDown)
    scheduleRecompute()
  })

  onBeforeUnmount(() => {
    if (rafId) cancelAnimationFrame(rafId)
    resizeObserver?.disconnect()
    mutationObserver?.disconnect()
    window.removeEventListener('pointerdown', onGlobalPointerDown, true)
    window.removeEventListener('keydown', onGlobalKeyDown)
    restoreMovedItems(resolveEl(formRef.value))
    if (proTableTail && proTableTail.value === tailRef.value) {
      proTableTail.value = null
    }
  })
</script>

<style scoped>
  /* 自管 margin-bottom:让裸用 ListPageQueryBar(不套 ProTable)的页面也跟下方表格
     有标准间距。ProTable 那边把 .pro-table__query 的 margin 清 0 避免叠加 */
  .query-form {
    margin-bottom: var(--page-block-gap, 6px);
  }

  /* ──────────────────────────────────────────────
   * Redesign filter bar:去冗余卡片壳(无边框/阴影/大内边距),拍扁贴页背景,
   * 提升信息密度、缩短到表格的距离(用户要求主数据默认一页不下滑)。
   * 字段仍是自适应网格,窄屏自动折行。
   * ────────────────────────────────────────────── */
  .query-form.el-form--inline {
    /* 按筛选条自身可用宽度驱动流体缩放，侧栏展开/收起与浏览器缩放均连续自适应 */
    container-type: inline-size;
    container-name: query-bar;
    display: flex;
    flex-wrap: wrap;
    align-items: start;
    gap: var(--query-gap-y) var(--query-gap-x);
    padding: var(--query-pad-y) var(--query-pad-x);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    box-shadow: none;
    box-sizing: border-box;
    width: 100%;
  }

  /* 仅有刷新按钮、无任何筛选输入项时（如变更日志/Secrets），不渲染空浅灰条 */
  .query-form.el-form--inline:not(:has(.el-form-item:not(.query-actions))) {
    padding: 0;
    background: transparent;
    border-color: transparent;
  }

  .query-form--cols-2.el-form--inline,
  .query-form--cols-3.el-form--inline,
  .query-form--cols-4.el-form--inline {
    width: 100%;
  }

  @container query-bar (max-width: 640px) {
    .query-form--label-left :deep(.el-form-item:not(.query-actions)) {
      flex-direction: column;
      align-items: stretch;
      flex: 1 1 100%;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__label) {
      margin-bottom: 4px;
      margin-right: 0;
      line-height: 1.25;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__content) {
      width: 100%;
    }

    .query-actions :deep(.el-form-item__content) {
      flex-wrap: wrap;
    }
  }

  @media (max-width: 720px) {
    .query-form.el-form--inline {
      padding: 6px 8px;
    }
  }

  /* 筛选区采用紧凑字号与内边距：让常规 1–5 项筛选在笔电至 4K 屏均尽量单行呈现，仅超宽/窄屏折行 */
  .query-form :deep(.el-input),
  .query-form :deep(.el-select),
  .query-form :deep(.el-date-editor),
  .query-form :deep(.el-input__inner),
  .query-form :deep(.el-select__selected-item),
  .query-form :deep(.el-range-input),
  .query-form :deep(.el-range-separator) {
    font-size: var(--query-font-size);
  }

  .query-form :deep(.el-input__wrapper),
  .query-form :deep(.el-select__wrapper),
  .query-form :deep(.el-date-editor.el-input__wrapper) {
    padding-inline: var(--query-input-px);
  }

  .query-form :deep(.el-input__prefix-inner > :last-child) {
    margin-right: 4px;
  }

  .query-form :deep(.el-input__suffix-inner > :first-child) {
    margin-left: 4px;
  }

  .query-form :deep(.el-date-editor .el-range-input) {
    font-variant-numeric: tabular-nums;
  }

  .query-form :deep(.el-date-editor .el-range-separator) {
    padding: 0 3px;
    flex: 0 0 auto;
  }

  /* 单独日期 / 日期范围 / 预设组合控件按内容可读底线流体缩放。 */
  .query-form :deep(.el-form-item:has(.el-date-editor--date)) {
    --query-field-width: var(--query-w-140);
  }

  .query-form :deep(.el-form-item.query-span-2) {
    --query-field-width: var(--query-w-320);
  }

  .query-form :deep(.el-form-item:has(.el-date-editor--daterange)),
  .query-form :deep(.el-form-item:has(.el-date-editor--monthrange)) {
    --query-field-width: var(--query-dr-range-only-w);
  }

  .query-form :deep(.el-form-item:has(.el-date-editor--datetimerange)) {
    --query-field-width: var(--query-dr-datetime-viewport-min);
  }

  .query-form :deep(.el-form-item.query-span-3),
  .query-form :deep(.el-form-item:has(.dr-preset)) {
    --query-field-width: var(--query-dr-preset-w);
  }

  .query-form :deep(.el-form-item:has(.dr-preset--range-only)) {
    --query-field-width: var(--query-dr-range-only-w);
  }

  .query-form
    :deep(
      .el-form-item:has(.dr-preset:not(.dr-preset--range-only) .el-date-editor--datetimerange)
    ) {
    --query-field-width: var(--query-dr-datetime-w);
  }

  .query-form :deep(.el-form-item:has(.dr-preset--range-only .el-date-editor--datetimerange)) {
    --query-field-width: var(--query-dr-datetime-range-only-w);
  }

  /* 已选下拉值保持清晰主色与正文字号，仅空占位态用占位色与略小字号 */
  .query-form :deep(.el-select__placeholder:not(.is-transparent)) {
    font-size: var(--query-font-size);
    color: var(--color-text-primary);
  }

  .query-form :deep(.el-input__inner::placeholder),
  .query-form :deep(.el-textarea__inner::placeholder),
  .query-form :deep(.el-select__placeholder.is-transparent),
  .query-form :deep(.el-range-input::placeholder) {
    font-size: var(--query-placeholder-size);
    color: var(--color-text-placeholder);
    opacity: 1;
  }

  /* DateRangePresetPicker(preset + range 复合)给 range 控件留弹性收缩并默认单行不折裂 */
  .query-form :deep(.dr-preset) {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 4px;
    width: 100%;
  }

  .query-form :deep(.dr-preset__select) {
    flex: 0 0 var(--query-dr-select-w);
    width: var(--query-dr-select-w);
  }

  .query-form :deep(.dr-preset__range) {
    flex: 1 1 var(--query-dr-viewport-min);
    min-width: 0;
  }

  .query-form :deep(.dr-preset__range:has(.el-date-editor--datetimerange)) {
    flex-basis: var(--query-dr-datetime-viewport-min);
  }

  .query-form :deep(.dr-preset__viewport) {
    flex: 1 1 auto;
    min-width: min(100%, var(--query-dr-viewport-min));
  }

  .query-form :deep(.dr-preset__viewport:has(.el-date-editor--datetimerange)) {
    min-width: min(100%, var(--query-dr-datetime-viewport-min));
  }

  .query-form :deep(.dr-preset .el-date-editor) {
    width: 100% !important;
    min-width: 0;
    max-width: 100%;
    flex: 1 1 100%;
  }

  .query-form :deep(.dr-preset__timezone-hint) {
    flex: 0 0 18px;
    width: 18px;
    height: 18px;
  }

  @container query-bar (max-width: 640px) {
    .query-form--label-left :deep(.el-form-item:not(.query-actions)) {
      flex-direction: column;
      align-items: stretch;
      flex: 1 1 100%;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__label) {
      margin-bottom: 4px;
      margin-right: 0;
      line-height: 1.25;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__content) {
      width: 100%;
    }

    .query-actions :deep(.el-form-item__content) {
      flex-wrap: wrap;
    }
  }

  @media (max-width: 720px) {
    .query-form :deep(.dr-preset) {
      flex-wrap: wrap;
    }

    .query-form :deep(.dr-preset__select),
    .query-form :deep(.dr-preset__range) {
      flex: 1 1 100%;
    }
  }

  /* 目标宽度随容器流体缩放决定字段折行，常规筛选优先同排，超宽组合自然折行。 */
  .query-form :deep(.el-form-item) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    margin: 0;
    flex: 0 1 var(--query-field-width, var(--query-w-200));
    min-width: min(100%, var(--query-field-width, var(--query-w-200)));
    max-width: 100%;
  }

  .query-form :deep(.el-form-item.query-size-short) {
    --query-field-width: var(--query-w-140);
  }
  .query-form :deep(.el-form-item.query-size-medium) {
    --query-field-width: var(--query-w-240);
  }
  .query-form :deep(.el-form-item.query-size-long) {
    --query-field-width: var(--query-w-360);
  }
  .query-form :deep(.el-form-item.query-size-range) {
    --query-field-width: var(--query-size-range-w);
  }

  /* 下拉选择框未声明显式宽度时默认给流体短档，避免在左置 flex 布局下塌缩成仅剩箭头 */
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.el-select))) {
    --query-field-width: var(--query-w-140);
  }

  /* 显式语义尺寸优先；旧 query-w-* 全部映射为流体 token，按查询条宽度平滑伸缩。 */
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-120))) {
    --query-field-width: var(--query-w-120);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-140))) {
    --query-field-width: var(--query-w-140);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-150))) {
    --query-field-width: var(--query-w-150);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-160))) {
    --query-field-width: var(--query-w-160);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-168))) {
    --query-field-width: var(--query-w-168);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-180))) {
    --query-field-width: var(--query-w-180);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-190))) {
    --query-field-width: var(--query-w-190);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-200))) {
    --query-field-width: var(--query-w-200);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-220))) {
    --query-field-width: var(--query-w-220);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-240))) {
    --query-field-width: var(--query-w-240);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-260))) {
    --query-field-width: var(--query-w-260);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-280))) {
    --query-field-width: var(--query-w-280);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-300))) {
    --query-field-width: var(--query-w-300);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-320))) {
    --query-field-width: var(--query-w-320);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-340))) {
    --query-field-width: var(--query-w-340);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-360))) {
    --query-field-width: var(--query-w-360);
  }
  .query-form :deep(.el-form-item:has(> :where(.el-form-item__content) > :where(.query-w-full))) {
    --query-field-width: 100%;
  }

  .query-form :deep(.el-form-item__label) {
    height: auto;
    margin-bottom: 6px;
    padding: 0;
    color: var(--color-text-secondary);
    font-size: var(--query-font-size);
    line-height: 1.2;
    justify-content: flex-start;
    text-align: left;
    width: auto;
    max-width: none;
    white-space: nowrap;
  }

  .query-form :deep(.el-form-item__content) {
    display: flex;
    flex: 1;
    width: 100%;
    min-width: 0;
  }

  /* 控件填满字段，复合控件内部宽度由其自身维护。 */
  .query-form :deep(.el-form-item__content > .el-input),
  .query-form :deep(.el-form-item__content > .el-select),
  .query-form :deep(.el-form-item__content > .el-date-editor),
  .query-form :deep(.el-form-item__content > .el-cascader),
  .query-form :deep(.el-form-item__content > .el-input-number),
  .query-form :deep(.el-form-item__content > .el-autocomplete),
  .query-form :deep(.el-autocomplete .el-input) {
    width: 100% !important;
    max-width: none !important;
  }

  /* 桌面默认单行左置模式：标签与控件同行居中，高度与全局 --control-height-md 同步 */
  .query-form--label-left.el-form--inline {
    align-items: center;
    gap: var(--query-gap-y) var(--query-gap-x);
  }

  .query-form--label-left :deep(.el-form-item:not(.query-actions)) {
    flex-direction: row;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
  }

  .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__label) {
    margin-bottom: 0;
    margin-right: 4px;
    font-size: var(--query-font-size);
    line-height: var(--control-height-md);
    color: var(--color-text-secondary);
    flex-shrink: 0;
  }

  .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__content) {
    flex: 0 1 auto;
    /* 避免在 auto 宽父级内写 min(..., 100%) 造成百分比循环，导致 el-select 塌缩成仅剩下拉箭头 */
    width: calc(var(--query-field-width, var(--query-w-168)) * var(--query-w-scale, 1));
    max-width: 100%;
  }

  /* TraceIdInput 内含前后图标（搜索 + 粘贴/清除），保底最小可用文本宽，避免小屏 placeholder 仅露两字 */
  .query-form :deep(.el-form-item:has(.trace-id-input)) {
    --query-field-width: clamp(184px, 17cqi, 228px);
  }

  /* 4 个及以上筛选字段且查询条偏窄时（如 1280–1440px 笔电或浏览器放大），常规文本/下拉微收一档保持单行；日期范围与 Trace 输入框保底不截断 */
  @container query-bar (max-width: 1180px) {
    .query-form--label-left:has(.el-form-item:not(.query-actions):nth-of-type(4))
      :deep(.el-form-item:not(.query-actions)) {
      --query-w-scale: 0.92;
    }

    .query-form--label-left:has(.el-form-item:not(.query-actions):nth-of-type(4))
      :deep(
        .el-form-item:not(.query-actions):has(
            .dr-preset,
            .trace-id-input,
            .el-date-editor--daterange,
            .el-date-editor--datetimerange,
            .el-date-editor--monthrange
          )
      ) {
      --query-w-scale: 1;
    }
  }

  /* 分段选择器 / 状态分段 / 单选组 / 复选框 / 开关按内容自适应单行展开（含外包容器），绝不强行限宽造成空洞或折行 */
  .query-form--label-left
    :deep(
      .el-form-item:not(.query-actions):has(
          .status-segment,
          .el-segmented,
          .el-radio-group,
          .el-checkbox,
          .el-switch
        )
        .el-form-item__content
    ) {
    width: auto;
  }

  .query-form--label-left .query-actions {
    align-self: center;
  }

  @container query-bar (max-width: 640px) {
    .query-form--label-left :deep(.el-form-item:not(.query-actions)) {
      flex-direction: column;
      align-items: stretch;
      flex: 1 1 100%;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__label) {
      margin-bottom: 4px;
      margin-right: 0;
      line-height: 1.25;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__content) {
      width: 100%;
    }

    .query-actions :deep(.el-form-item__content) {
      flex-wrap: wrap;
    }
  }

  @media (max-width: 720px) {
    .query-form--label-left :deep(.el-form-item:not(.query-actions)) {
      flex-direction: column;
      align-items: stretch;
      flex: 1 1 100%;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__label) {
      margin-bottom: 4px;
      margin-right: 0;
      line-height: 1.25;
    }

    .query-form--label-left :deep(.el-form-item:not(.query-actions) .el-form-item__content) {
      width: 100%;
    }

    .query-actions :deep(.el-form-item__content) {
      flex-wrap: wrap;
    }
  }

  /* 操作按钮组:尺寸自适应内容 + margin-left:auto 塞进当前行右侧空位;有空同行、
     没空才折行(省行、修此前独占整行/溢出两种毛病)。覆盖字段的 flex 弹性。
     margin 需 !important:上方 :deep(.el-form-item) 的 margin:0 特异度更高,否则靠右失效。 */
  .query-actions {
    flex: 0 0 auto !important;
    min-width: 0 !important;
    max-width: 100% !important;
    margin: 0 0 0 auto !important;
    align-self: end;
  }

  .query-actions :deep(.el-form-item__label) {
    display: none;
  }

  .query-actions :deep(.el-form-item__content) {
    display: flex;
    align-items: center;
    gap: var(--query-actions-gap);
    flex-wrap: nowrap;
  }

  .query-actions :deep(.el-button:not(.query-icon-btn):not(.pro-table__col-trigger)) {
    font-size: var(--query-font-size);
    padding-inline: var(--query-btn-px);
  }

  .query-actions__sep {
    height: 16px;
  }

  .query-actions__tail {
    display: inline-flex;
    align-items: center;
  }

  .query-actions__tail:empty {
    display: none;
  }

  .query-icon-btn {
    width: var(--control-height-md);
    min-width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0 !important;
    justify-content: center;
  }

  .query-icon-btn :deep(> span) {
    margin-left: 0 !important;
  }

  .query-icon-btn .query-collapse-toggle__chev {
    margin-left: 0;
  }

  .query-more-trigger {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .query-more-trigger.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .query-more-trigger__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 16px;
    padding: 0 5px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  .query-more-trigger__badge.is-filled {
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
    color: var(--color-primary-text);
  }
</style>

<style>
  .query-more-popover {
    position: fixed;
    z-index: 2050;
    width: min(360px, calc(100vw - 24px));
    max-height: min(70dvh, 460px);
    display: flex;
    flex-direction: column;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-lg, var(--shadow-card));
    overflow: hidden;
  }

  .query-more-popover__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 55%, var(--color-bg-card));
  }

  .query-more-popover__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .query-more-popover__close {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }

  .query-more-popover__close:hover {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }

  .query-more-popover__close:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .query-more-popover__body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .query-more-popover__body .el-form-item {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    margin: 0 !important;
    width: 100%;
  }

  .query-more-popover__body .el-form-item__label {
    justify-content: flex-start;
    height: auto;
    line-height: 1.35;
    padding: 0 0 4px;
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-secondary);
  }

  .query-more-popover__body .el-form-item__content,
  .query-more-popover__body .el-input,
  .query-more-popover__body .el-select,
  .query-more-popover__body .el-date-editor {
    width: 100% !important;
    max-width: 100% !important;
  }

  .query-more-popover__foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 40%, var(--color-bg-card));
  }
</style>
