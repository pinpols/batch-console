<script setup lang="ts">
  /**
   * Ctrl+K 快速节点 palette(Polish 阶段)。
   *
   * 触发:Ctrl+K(Mac Cmd+K)+ toolbar 按钮(父组件控制 visible)。
   * 行为:
   * - 模态浮窗 + 输入框 → 模糊匹配 START/END/JOB/GATEWAY；业务执行统一使用 Job 节点
   * - ↑↓ 切换高亮、Enter 触发结构化添加、Esc 关闭
   *
   * 不直接操作 X6；和左侧节点库共用自动连线规则，父组件在创建后触发自动布局。
   */
  import { computed, nextTick, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { useTenantStore } from '@/stores/tenant'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { useJobCodeOptions } from '@/composables/useJobCodeOptions'
  import type { DesignerNodeType } from '../types'
  import { findVacantNodePosition } from '../canvas/nodePlacement'
  import {
    automaticNodeCenter,
    createUniqueNodeCode,
    resolveAutomaticPlacement,
  } from '../canvas/automaticConnection'

  const props = defineProps<{
    visible: boolean
    centerX: number
    centerY: number
    layoutDirection: 'TB' | 'LR'
  }>()
  const emit = defineEmits<{
    (e: 'update:visible', v: boolean): void
    (e: 'created', nodeCode: string): void
  }>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const tenant = useTenantStore()
  const jobCodeOpts = useJobCodeOptions()

  interface PaletteRow {
    key: string
    nodeType: DesignerNodeType
    display: string
    related?: string
  }

  const NODE_TYPE_ROWS: PaletteRow[] = [
    { key: 'START', nodeType: 'START', display: 'START' },
    { key: 'JOB', nodeType: 'JOB', display: 'JOB' },
    { key: 'GATEWAY', nodeType: 'GATEWAY', display: 'GATEWAY' },
    { key: 'END', nodeType: 'END', display: 'END' },
  ]

  const query = ref('')
  const highlight = ref(0)
  const inputRef = ref<HTMLInputElement | null>(null)

  const filteredRows = computed<PaletteRow[]>(() => {
    const trimmedQuery = query.value.trim()
    const q = trimmedQuery.toLowerCase()
    const rows: PaletteRow[] = []
    for (const r of NODE_TYPE_ROWS) {
      if (!q || r.display.toLowerCase().includes(q)) rows.push(r)
    }
    for (const code of jobCodeOpts.options.value) {
      if (!q || code.toLowerCase().includes(q)) {
        rows.push({ key: `JOB:${code}`, nodeType: 'JOB', display: `JOB · ${code}`, related: code })
      }
    }
    return rows
  })

  watch(
    () => props.visible,
    async (v) => {
      if (!v) return
      query.value = ''
      highlight.value = 0
      if (tenant.tenantId) {
        void jobCodeOpts.load(tenant.tenantId)
      }
      await nextTick()
      inputRef.value?.focus()
    },
  )

  watch(filteredRows, () => {
    highlight.value = 0
  })

  function close() {
    emit('update:visible', false)
  }

  function commit(row: PaletteRow) {
    if (store.lock !== null && !store.editable) {
      close()
      return
    }
    const code = createUniqueNodeCode(row.nodeType, store.nodes, row.related)
    const attrs: Record<string, unknown> = {}
    if (row.nodeType === 'JOB' && row.related) attrs.jobCode = row.related
    const resolution = resolveAutomaticPlacement(
      store.nodes,
      store.edges,
      store.selectedIds,
      row.nodeType,
    )
    if (!resolution.ok) {
      ElMessage.warning(t(`workflowDesignerMvp.autoConnect.${resolution.reason}`))
      return
    }
    const preferredCenter = automaticNodeCenter(
      resolution.placement,
      store.nodes,
      store.edges,
      { x: props.centerX, y: props.centerY },
      props.layoutDirection,
    )
    const position = findVacantNodePosition(row.nodeType, preferredCenter, store.nodes)
    const added = store.addConnectedNode(
      {
        nodeCode: code,
        nodeName: row.display,
        nodeType: row.nodeType,
        x: position.x,
        y: position.y,
        attrs,
      },
      resolution.placement,
    )
    if (!added) {
      ElMessage.warning(t('workflowDesignerMvp.autoConnect.invalidPlacement'))
      return
    }
    emit('created', code)
    close()
  }

  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === 'Escape') {
      ev.preventDefault()
      close()
      return
    }
    if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      if (filteredRows.value.length === 0) return
      highlight.value = (highlight.value + 1) % filteredRows.value.length
      return
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      if (filteredRows.value.length === 0) return
      highlight.value =
        (highlight.value - 1 + filteredRows.value.length) % filteredRows.value.length
      return
    }
    if (ev.key === 'Enter') {
      ev.preventDefault()
      const row = filteredRows.value[highlight.value]
      if (row) commit(row)
    }
  }

  defineExpose({
    __commitForTest: commit,
  })
</script>

<template>
  <div
    v-if="visible"
    class="quick-palette__mask"
    role="dialog"
    aria-modal="true"
    :aria-label="t('workflowDesignerPolish.quickPaletteTitle')"
    @click.self="close"
  >
    <div class="quick-palette__panel" @keydown="onKeyDown">
      <div class="quick-palette__title">{{ t('workflowDesignerPolish.quickPaletteTitle') }}</div>
      <input
        ref="inputRef"
        v-model="query"
        type="text"
        class="quick-palette__input"
        :placeholder="t('workflowDesignerPolish.searchPlaceholder')"
        :aria-label="t('workflowDesignerPolish.searchPlaceholder')"
      />
      <div v-if="filteredRows.length === 0" class="quick-palette__empty">
        {{ t('workflowDesignerPolish.noResults') }}
      </div>
      <ul v-else class="quick-palette__list" role="listbox">
        <li
          v-for="(row, idx) in filteredRows"
          :key="row.key"
          class="quick-palette__item"
          :class="{ 'is-active': idx === highlight }"
          role="option"
          :aria-selected="idx === highlight"
          @mouseenter="highlight = idx"
          @click="commit(row)"
        >
          <span class="quick-palette__item-type">{{ row.nodeType }}</span>
          <span class="quick-palette__item-display">{{ row.display }}</span>
        </li>
      </ul>
      <div class="quick-palette__hint">{{ t('workflowDesignerPolish.quickPaletteHint') }}</div>
    </div>
  </div>
</template>

<style scoped>
  .quick-palette__mask {
    position: fixed;
    inset: 0;
    background: rgb(15 23 42 / 28%);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 12dvh;
    z-index: var(--z-modal);
  }
  html.dark .quick-palette__mask {
    background: rgb(2 6 23 / 54%);
  }
  .quick-palette__panel {
    width: var(--dialog-w-sm);
    max-width: calc(100vw - 32px);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-pop);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .quick-palette__title {
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }
  .quick-palette__input {
    width: 100%;
    padding: 9px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    background: var(--input-bg);
    color: var(--color-text-primary);
    font-size: var(--font-size-md);
    font-family: inherit;
    outline: none;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }
  .quick-palette__input::placeholder {
    color: var(--color-text-placeholder);
  }
  .quick-palette__input:focus {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
  }
  .quick-palette__list {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: min(360px, 50dvh);
    overflow-y: auto;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-input);
  }
  .quick-palette__item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    font-size: var(--font-size-sm);
    color: var(--color-text-primary);
    cursor: pointer;
    border-bottom: 1px solid var(--color-border-light);
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .quick-palette__item:last-child {
    border-bottom: none;
  }
  .quick-palette__item.is-active {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }
  .quick-palette__item-type {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    padding: 2px 6px;
    border-radius: var(--radius-badge);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    min-width: 72px;
    text-align: center;
  }
  .quick-palette__empty {
    padding: 12px;
    text-align: center;
    font-size: 12px;
    color: var(--color-text-secondary);
  }
  .quick-palette__hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    text-align: right;
  }
</style>
