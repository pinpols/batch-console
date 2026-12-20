<template>
  <el-popover
    ref="popoverRef"
    :width="`min(${popoverWidth}px, calc(100vw - 24px))`"
    :placement="resolvedPlacement"
    :popper-options="viewportPopperOptions"
    trigger="click"
    :focus-on-target="true"
    :teleported="true"
    popper-class="json-preview-popover"
    @before-enter="onOpen"
    @before-leave="popoverOpen = false"
    @after-leave="onClose"
  >
    <template #reference>
      <button
        ref="triggerRef"
        class="json-preview-popover__trigger"
        type="button"
        :title="inlineSummary"
        :aria-label="t('common.viewJson')"
        @keydown.esc="onEscape"
      >
        <span class="json-preview-popover__summary">{{ inlineSummary }}</span>
      </button>
    </template>
    <div class="json-preview-popover__content" @keydown.esc="onEscape">
      <JsonPreview :data="data" />
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { ElPopover, type PopoverInstance } from 'element-plus'
  import { computed, onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { BP } from '@/constants/breakpoints'
  import { safeParseJson } from '@/utils/safeJson'
  import JsonPreview from './JsonPreview.vue'

  const props = withDefaults(
    defineProps<{
      data: unknown
      popoverWidth?: number
      placement?:
        | 'top'
        | 'top-start'
        | 'top-end'
        | 'bottom'
        | 'bottom-start'
        | 'bottom-end'
        | 'left'
        | 'right'
    }>(),
    { popoverWidth: 560, placement: 'left' },
  )

  const { t } = useI18n({ useScope: 'global' })
  const popoverRef = ref<PopoverInstance>()
  const triggerRef = ref<HTMLButtonElement>()
  const popoverOpen = ref(false)
  const resolvedPlacement = ref(props.placement)
  const viewportPopperOptions = {
    modifiers: [{ name: 'preventOverflow', options: { padding: 12 } }],
  }

  function formatScalar(val: unknown): string {
    if (val === null) return 'null'
    if (val === undefined) return '—'
    if (typeof val === 'string') return val.replace(/\s+/g, ' ').trim()
    if (typeof val === 'number' || typeof val === 'boolean') return String(val)
    if (Array.isArray(val)) return `[${val.length}]`
    return '{…}'
  }

  /** 将 JSON/文本提炼为单行可读摘要，单元格直接展示内容，点击展开完整结构树（不再使用小眼睛图标）。 */
  const inlineSummary = computed(() => {
    const raw = props.data
    if (raw == null || raw === '') return '—'
    const parsed = typeof raw === 'string' ? safeParseJson(raw) : raw
    if (Array.isArray(parsed)) {
      return `[${parsed.length}]`
    }
    if (parsed && typeof parsed === 'object') {
      const entries = Object.entries(parsed as Record<string, unknown>)
      if (!entries.length) return '{}'
      const head = entries
        .slice(0, 2)
        .map(([k, v]) => `${k}=${formatScalar(v)}`)
        .join(', ')
      return entries.length > 2 ? `${head} +${entries.length - 2}` : head
    }
    const text = String(raw).replace(/\s+/g, ' ').trim()
    return text || '—'
  })

  function updatePlacement() {
    resolvedPlacement.value = window.innerWidth <= BP.sm ? 'bottom' : props.placement
  }

  function onOpen() {
    popoverOpen.value = true
    updatePlacement()
    window.addEventListener('resize', updatePlacement, { passive: true })
  }

  function onClose() {
    window.removeEventListener('resize', updatePlacement)
  }

  function onEscape(event: KeyboardEvent) {
    if (!popoverOpen.value) return
    event.stopPropagation()
    popoverRef.value?.hide()
    triggerRef.value?.focus()
  }

  onBeforeUnmount(onClose)
</script>

<style scoped>
  .json-preview-popover__trigger {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    height: 24px;
    padding: 0 7px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.3;
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .json-preview-popover__summary {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .json-preview-popover__trigger:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: var(--color-bg-card);
    color: var(--color-primary-text);
  }

  .json-preview-popover__trigger:focus-visible {
    border-color: var(--color-primary);
    color: var(--color-primary-text);
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
</style>
