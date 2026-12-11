<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { Component } from 'vue'
  import { Cpu, GitFork, PanelLeftClose, PanelLeftOpen, Play, Square } from '@lucide/vue'
  import type { DesignerNodeType } from '../types'
  import { useDesignerStore } from '../store/useDesignerStore'

  const { t } = useI18n()
  const store = useDesignerStore()

  defineProps<{ collapsed: boolean }>()

  const emit = defineEmits<{
    /** 点击节点库添加节点;父组件负责落点(视口中心 + 偏移)与只读兜底 */
    (e: 'add', type: DesignerNodeType): void
    (e: 'toggle'): void
  }>()

  interface PaletteItem {
    type: DesignerNodeType
    labelKey: string
    styleClass: string
    icon: Component
    filled?: boolean
  }

  const items: PaletteItem[] = [
    {
      type: 'START',
      labelKey: 'workflowDesignerSpike.nodeStart',
      styleClass: 'palette-item--start',
      icon: Play,
      filled: true,
    },
    {
      type: 'JOB',
      labelKey: 'workflowDesignerSpike.nodeJob',
      styleClass: 'palette-item--job',
      icon: Cpu,
    },
    {
      type: 'GATEWAY',
      labelKey: 'workflowDesignerMvp.nodeGateway',
      styleClass: 'palette-item--gateway',
      icon: GitFork,
    },
    {
      type: 'END',
      labelKey: 'workflowDesignerSpike.nodeEnd',
      styleClass: 'palette-item--end',
      icon: Square,
      filled: true,
    },
  ]

  function onClickAdd(type: DesignerNodeType) {
    if (!store.editable) return
    emit('add', type)
  }

  /** 支持直接从左侧节点库拖放到画布任意位置 */
  function onDragStart(ev: DragEvent, type: DesignerNodeType) {
    if (!store.editable || !ev.dataTransfer) {
      ev.preventDefault()
      return
    }
    ev.dataTransfer.setData('application/x-batch-designer-node', type)
    ev.dataTransfer.setData('text/plain', type)
    ev.dataTransfer.effectAllowed = 'copy'
  }
</script>

<template>
  <div
    class="node-palette"
    :class="{ 'node-palette--collapsed': collapsed }"
    :aria-label="t('workflowDesignerSpike.paletteAriaLabel')"
  >
    <div class="node-palette__header">
      <div v-if="!collapsed" class="node-palette__title">
        {{ t('workflowDesignerSpike.paletteTitle') }}
      </div>
      <el-button
        text
        circle
        size="small"
        :icon="collapsed ? PanelLeftOpen : PanelLeftClose"
        :title="
          collapsed
            ? t('workflowDesignerMvp.layout.expandPalette')
            : t('workflowDesignerMvp.layout.collapsePalette')
        "
        :aria-label="
          collapsed
            ? t('workflowDesignerMvp.layout.expandPalette')
            : t('workflowDesignerMvp.layout.collapsePalette')
        "
        @click="emit('toggle')"
      />
    </div>
    <div v-if="!collapsed" class="node-palette__hint">
      {{ t('workflowDesignerSpike.paletteAddHint') }}
    </div>
    <el-tooltip
      v-for="item in items"
      :key="item.type"
      :disabled="!collapsed"
      :content="`${t(item.labelKey)} · ${t('workflowDesignerSpike.paletteAddHint')}`"
      placement="right"
      :trigger-keys="[]"
    >
      <button
        type="button"
        class="palette-item"
        :class="item.styleClass"
        :disabled="!store.editable"
        :draggable="store.editable"
        :aria-label="t(item.labelKey)"
        :title="`${t(item.labelKey)} — ${t('workflowDesignerSpike.paletteAddHint')}`"
        @click="onClickAdd(item.type)"
        @dragstart="onDragStart($event, item.type)"
      >
        <span class="palette-item__badge" aria-hidden="true">
          <component
            :is="item.icon"
            class="palette-item__icon"
            :class="{ 'palette-item__icon--solid': item.filled }"
            :fill="item.filled ? 'currentColor' : 'none'"
          />
        </span>
        <span v-if="!collapsed" class="palette-item__label">{{ t(item.labelKey) }}</span>
      </button>
    </el-tooltip>
  </div>
</template>

<style scoped>
  .node-palette {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    min-width: 0;
    padding: 8px;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: var(--color-bg-card);
    box-shadow: var(--shadow-sm);
  }
  .node-palette--collapsed {
    align-items: center;
    gap: 6px;
    padding: 6px 4px;
  }
  .node-palette__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 28px;
  }
  .node-palette--collapsed .node-palette__header {
    justify-content: center;
  }
  .node-palette__title {
    font-size: 13px;
    font-weight: 700;
    color: var(--color-text-primary);
    margin-bottom: 0;
  }
  .node-palette__hint {
    font-size: 12px;
    color: var(--color-text-secondary);
    line-height: 1.5;
  }
  .palette-item {
    --palette-accent: var(--color-text-tertiary);

    position: relative;
    min-height: 42px;
    padding: 6px 10px 6px 6px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 600;
    text-align: left;
    cursor: grab;
    user-select: none;
    width: 100%;
    font: inherit;
    border: 1px solid transparent;
    background: transparent;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
    display: flex;
    align-items: center;
    gap: 10px;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      transform 140ms ease;
  }

  .node-palette--collapsed .palette-item {
    justify-content: center;
    width: 34px;
    height: 34px;
    min-height: 34px;
    padding: 0;
    border-radius: 9px;
  }

  .palette-item__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--palette-accent) 13%, transparent);
    color: var(--palette-accent);
    transition:
      background-color 140ms ease,
      transform 140ms ease;
  }

  .node-palette--collapsed .palette-item__badge {
    width: 34px;
    height: 34px;
  }

  .palette-item__icon {
    flex: 0 0 auto;
    width: 15px;
    height: 15px;
    color: currentColor;
  }
  .palette-item__icon--solid {
    width: 12px;
    height: 12px;
  }
  .palette-item__label {
    min-width: 0;
  }

  .palette-item:hover {
    border-color: color-mix(in srgb, var(--palette-accent) 28%, transparent);
    background: color-mix(in srgb, var(--palette-accent) 7%, var(--color-bg-card));
  }
  .palette-item:hover .palette-item__badge {
    background: color-mix(in srgb, var(--palette-accent) 20%, transparent);
    transform: scale(1.04);
  }
  .node-palette--collapsed .palette-item:hover {
    border-color: transparent;
    background: transparent;
  }

  .palette-item:active {
    cursor: grabbing;
    transform: scale(0.97);
  }

  .palette-item:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .palette-item:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--palette-accent) 42%, transparent);
    outline-offset: 2px;
  }

  .palette-item--start {
    --palette-accent: var(--wf-node-start);
  }
  .palette-item--end {
    --palette-accent: var(--wf-node-end);
  }
  .palette-item--job {
    --palette-accent: var(--wf-node-job);
  }
  .palette-item--gateway {
    --palette-accent: var(--wf-node-gateway);
  }
  .palette-item--file {
    --palette-accent: var(--wf-node-file-step);
  }
</style>
