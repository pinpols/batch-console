<template>
  <span v-if="!normalizedText" class="cell-empty">{{ emptyText }}</span>
  <el-popover
    v-else-if="interactive"
    ref="popoverRef"
    trigger="click"
    placement="top-start"
    :width="resolvedPopoverWidth"
    popper-class="table-text-inspect-popper"
    @before-enter="popoverOpen = true"
    @before-leave="popoverOpen = false"
    @after-enter="onPopoverOpened"
  >
    <template #reference>
      <span
        ref="triggerRef"
        class="table-text-cell table-text-cell--interactive"
        :class="cellClasses"
        :style="clampStyle"
        role="button"
        tabindex="0"
        :aria-expanded="popoverOpen ? 'true' : 'false'"
        :aria-label="resolvedAriaLabel"
        :title="t('common.clickToInspect')"
        @click.stop
        @keydown="onTriggerKeydown"
      >
        <template v-if="effectiveMode === 'middle' && middleParts">
          <span ref="middleHeadRef" class="table-text-cell__start">{{ middleParts.head }}</span>
          <span class="table-text-cell__end">{{ middleParts.tail }}</span>
        </template>
        <template v-else-if="hasInlineStructuredPreview">
          <span v-if="analyzed.errorInfo?.code" class="table-text-cell__code-chip">{{
            analyzed.errorInfo.code
          }}</span>
          <span ref="summaryRef" class="table-text-cell__summary">{{ analyzed.cellSummary }}</span>
          <span v-if="analyzed.extraCount > 0" class="table-text-cell__more">
            +{{ analyzed.extraCount }}
          </span>
        </template>
        <slot v-else>{{ normalizedText }}</slot>
      </span>
    </template>
    <div
      ref="detailsRef"
      @keydown.esc="onEscape"
      @keydown.tab="onDetailsTab"
      @focusout="onDetailsFocusOut"
    >
      <TextInspectCard
        ref="cardRef"
        :text="normalizedText"
        :title="title"
        :copyable="copyable"
        :code="isCodeMode"
      />
    </div>
  </el-popover>
  <span v-else ref="plainRef" class="table-text-cell" :class="cellClasses" :style="clampStyle">
    <template v-if="effectiveMode === 'middle' && middleParts">
      <span ref="middleHeadRef" class="table-text-cell__start">{{ middleParts.head }}</span>
      <span class="table-text-cell__end">{{ middleParts.tail }}</span>
    </template>
    <template v-else-if="hasInlineStructuredPreview">
      <span v-if="analyzed.errorInfo?.code" class="table-text-cell__code-chip">{{
        analyzed.errorInfo.code
      }}</span>
      <span ref="summaryRef" class="table-text-cell__summary">{{ analyzed.cellSummary }}</span>
      <span v-if="analyzed.extraCount > 0" class="table-text-cell__more">
        +{{ analyzed.extraCount }}
      </span>
    </template>
    <slot v-else>{{ normalizedText }}</slot>
  </span>
</template>

<script setup lang="ts">
  import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    onUpdated,
    ref,
    useSlots,
    watch,
  } from 'vue'
  import { isTabbable, tabbable } from 'tabbable'
  import type { PopoverInstance } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import TextInspectCard from './TextInspectCard.vue'
  import { analyzeTextContent, splitMiddleTruncate } from './textOverflow'

  export type TableTextCellMode = 'auto' | 'ellipsis' | 'clamp' | 'middle' | 'code'

  const props = withDefaults(
    defineProps<{
      text?: string | null
      mode?: TableTextCellMode
      lines?: number
      tailChars?: number
      title?: string
      copyable?: boolean
      mono?: boolean
      emptyText?: string
    }>(),
    {
      text: '',
      mode: 'auto',
      lines: 2,
      tailChars: 12,
      title: '',
      copyable: true,
      mono: false,
      emptyText: '—',
    },
  )

  const slots = useSlots()
  const { t } = useI18n({ useScope: 'global' })
  const popoverRef = ref<PopoverInstance>()
  const triggerRef = ref<HTMLElement>()
  const plainRef = ref<HTMLElement>()
  const detailsRef = ref<HTMLElement>()
  const middleHeadRef = ref<HTMLElement>()
  const summaryRef = ref<HTMLElement>()
  const cardRef = ref<{ focusBody: () => void }>()

  const popoverOpen = ref(false)
  const truncated = ref(false)
  let resizeObserver: ResizeObserver | undefined
  let measureRafId: number | null = null

  const normalizedText = computed(() => {
    const raw = props.text
    if (raw == null) return ''
    return String(raw).trim()
  })

  const analyzed = computed(() => analyzeTextContent(normalizedText.value))

  /** auto 模式下按数据语义自动选择最佳展示形态：路径/超长标识走中间省略，其余走结构化或单行省略 */
  const effectiveMode = computed<'ellipsis' | 'clamp' | 'middle' | 'code'>(() => {
    if (props.mode !== 'auto') return props.mode
    if (analyzed.value.kind === 'path') return 'middle'
    return 'ellipsis'
  })

  const hasCustomSlot = computed(() => Boolean(slots.default))

  /** JSON 对象/数组、分隔键值串或带错误码的文本在单元格内启用精简结构化预览 */
  const hasInlineStructuredPreview = computed(() => {
    if (
      hasCustomSlot.value ||
      effectiveMode.value === 'clamp' ||
      effectiveMode.value === 'middle'
    ) {
      return false
    }
    const kind = analyzed.value.kind
    return kind === 'kv-json' || kind === 'kv-pairs' || kind === 'json-array' || kind === 'error'
  })

  const hasHiddenStructuredDetail = computed(
    () =>
      hasInlineStructuredPreview.value &&
      (analyzed.value.extraCount > 0 || Boolean(analyzed.value.errorInfo?.detail)),
  )

  /** 文本实际溢出，或单元格内只展示结构化摘要（隐藏了完整字段/堆栈）时开放点击详情浮层 */
  const interactive = computed(
    () => Boolean(normalizedText.value) && (truncated.value || hasHiddenStructuredDetail.value),
  )

  const middleParts = computed(() => {
    if (effectiveMode.value !== 'middle' || !normalizedText.value) return null
    return splitMiddleTruncate(normalizedText.value, props.tailChars)
  })

  const isCodeMode = computed(() => effectiveMode.value === 'code')
  const clampLines = computed(() => Math.max(2, Math.min(4, Math.floor(props.lines))))

  /** 严格按内容类型与视口宽度限定浮层像素宽（280–500px，绝不吃满整屏） */
  const resolvedPopoverWidth = computed(() => {
    const preferred = analyzed.value.popoverWidth
    if (typeof window === 'undefined') return preferred
    const maxAllowed = Math.max(260, Math.min(520, window.innerWidth - 32))
    return Math.min(preferred, maxAllowed)
  })

  const cellClasses = computed(() => ({
    'table-text-cell--clamp': effectiveMode.value === 'clamp',
    'table-text-cell--middle': effectiveMode.value === 'middle' && Boolean(middleParts.value),
    'table-text-cell--structured': hasInlineStructuredPreview.value,
    'table-text-cell--mono': props.mono || isCodeMode.value || analyzed.value.kind === 'path',
  }))

  const clampStyle = computed(() =>
    effectiveMode.value === 'clamp'
      ? { '--table-text-clamp-lines': String(clampLines.value) }
      : undefined,
  )

  const resolvedAriaLabel = computed(() => {
    const prefix = props.title.trim() ? `${props.title.trim()}：` : ''
    return `${prefix}${t('common.viewFullValue')}`
  })

  function activeHostElement(): HTMLElement | null {
    return triggerRef.value ?? plainRef.value ?? null
  }

  function isElementOverflowing(): boolean {
    if (effectiveMode.value === 'middle' && middleParts.value && middleHeadRef.value) {
      const head = middleHeadRef.value
      return head.clientWidth > 0 && head.scrollWidth - head.clientWidth > 1
    }
    if (hasInlineStructuredPreview.value && summaryRef.value) {
      const summary = summaryRef.value
      return summary.clientWidth > 0 && summary.scrollWidth - summary.clientWidth > 1
    }
    const host = activeHostElement()
    if (!host) return false
    if (effectiveMode.value === 'clamp') {
      return host.clientHeight > 0 && host.scrollHeight - host.clientHeight > 1
    }
    return host.clientWidth > 0 && host.scrollWidth - host.clientWidth > 1
  }

  function measureOverflow() {
    if (!normalizedText.value) {
      truncated.value = false
      return
    }
    const next = isElementOverflowing()
    if (truncated.value !== next) {
      truncated.value = next
    }
  }

  function scheduleMeasure() {
    if (typeof requestAnimationFrame === 'undefined') {
      measureOverflow()
      return
    }
    if (measureRafId !== null) cancelAnimationFrame(measureRafId)
    measureRafId = requestAnimationFrame(() => {
      measureRafId = null
      measureOverflow()
    })
  }

  function observeHost() {
    resizeObserver?.disconnect()
    if (typeof ResizeObserver === 'undefined') return
    const host = activeHostElement()
    const parent = host?.parentElement
    if (!host && !parent) return
    resizeObserver = new ResizeObserver(scheduleMeasure)
    if (host) resizeObserver.observe(host)
    if (parent && parent !== host) resizeObserver.observe(parent)
  }

  const focusScopeSelector =
    '[role="dialog"], [role="alertdialog"], .el-popper, dialog, [aria-modal]'

  function onPopoverOpened() {
    cardRef.value?.focusBody()
  }

  function onDetailsFocusOut(event: FocusEvent) {
    const next = event.relatedTarget
    if (next instanceof Node && next !== triggerRef.value && !detailsRef.value?.contains(next)) {
      popoverRef.value?.hide()
    }
  }

  function findFocusScope(trigger: HTMLElement): HTMLElement | null {
    const scope = trigger.closest<HTMLElement>(focusScopeSelector)
    if (!scope) return document.body
    const knownModal =
      '.el-overlay-dialog[role="dialog"][aria-modal="true"], .el-drawer[role="dialog"][aria-modal="true"]'
    if (!scope.matches(knownModal) || scope.closest('.is-penetrable')) return null
    return scope
  }

  function onDetailsTab(event: KeyboardEvent) {
    const details = detailsRef.value
    const trigger = triggerRef.value
    if (event.altKey || event.ctrlKey || event.metaKey || !details || !trigger) return
    const current = document.activeElement
    const controls = tabbable(details)
    if (event.shiftKey && current !== controls[0]) return
    if (!event.shiftKey && current !== controls.at(-1)) return
    const scope = findFocusScope(trigger)
    if (!scope) return
    let target: HTMLElement | SVGElement | undefined
    if (event.shiftKey) {
      if (!scope.contains(trigger) || !isTabbable(trigger)) return
      target = trigger
    } else {
      const popper = details.closest('.el-popper')
      const targets = tabbable(scope).filter((element) => !popper?.contains(element))
      const index = targets.indexOf(trigger)
      if (index < 0) return
      target = targets[index + 1] ?? (scope !== document.body ? targets[0] : undefined)
    }
    if (!target) return
    const targetScope = target.closest(focusScopeSelector)
    if (scope === document.body ? !!targetScope : targetScope !== scope) return
    event.preventDefault()
    event.stopPropagation()
    popoverRef.value?.hide()
    void nextTick(() => {
      const active = document.activeElement
      if (active !== current && active !== trigger) return
      if (!scope.isConnected || !scope.contains(target) || !isTabbable(target)) return
      const currentScope = target.closest(focusScopeSelector)
      if (scope === document.body ? !!currentScope : currentScope !== scope) return
      target.focus()
    })
  }

  function onEscape(event: KeyboardEvent) {
    if (!popoverOpen.value) return
    event.stopPropagation()
    popoverRef.value?.hide()
    triggerRef.value?.focus()
  }

  function onTriggerKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onEscape(event)
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      triggerRef.value?.click()
    }
  }

  onMounted(() => {
    measureOverflow()
    observeHost()
  })

  onUpdated(measureOverflow)

  watch(
    () => [normalizedText.value, props.mode, props.lines, props.tailChars] as const,
    () => {
      void nextTick(() => {
        measureOverflow()
        observeHost()
      })
    },
  )

  watch(interactive, () => {
    void nextTick(observeHost)
  })

  onBeforeUnmount(() => {
    if (measureRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(measureRafId)
      measureRafId = null
    }
    resizeObserver?.disconnect()
  })
</script>

<style scoped>
  .table-text-cell {
    display: block;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .table-text-cell--clamp {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--table-text-clamp-lines, 2);
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
    line-height: 1.45;
  }

  .table-text-cell--middle,
  .table-text-cell--structured {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }

  .table-text-cell--middle {
    gap: 0;
    align-items: baseline;
  }

  .table-text-cell__start,
  .table-text-cell__summary {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .table-text-cell__end {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .table-text-cell__code-chip {
    flex: 0 0 auto;
    padding: 0 5px;
    border-radius: var(--radius-xs, 4px);
    border: 1px solid color-mix(in srgb, var(--color-danger) 28%, transparent);
    background: color-mix(in srgb, var(--color-danger) 7%, transparent);
    color: var(--color-danger-text);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }

  .table-text-cell__more {
    flex: 0 0 auto;
    padding: 0 5px;
    border-radius: var(--radius-xs, 4px);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }

  .table-text-cell--mono {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
  }

  .table-text-cell--interactive {
    cursor: pointer;
    border-radius: 3px;
    transition: color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .table-text-cell--interactive:hover,
  .table-text-cell--interactive:focus-visible {
    color: var(--color-primary-text);
    text-decoration: underline dotted color-mix(in srgb, var(--color-primary-text) 55%, transparent);
    text-underline-offset: 3px;
  }

  .table-text-cell--interactive:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .table-text-cell--interactive {
      transition: none;
    }
  }
</style>
