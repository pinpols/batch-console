<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import type { Component } from 'vue'
  import { Cpu, Flag, GitFork, PanelLeftClose, PanelLeftOpen, Play } from '@lucide/vue'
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
      icon: Flag,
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
      <div class="node-palette__title" :aria-hidden="collapsed">
        {{ t('workflowDesignerSpike.paletteTitle') }}
      </div>
      <el-button
        text
        circle
        size="small"
        class="node-palette__toggle"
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
    <div class="node-palette__hint-wrap" :aria-hidden="collapsed">
      <div class="node-palette__hint">
        {{ t('workflowDesignerSpike.paletteAddHint') }}
      </div>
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
        <span class="palette-item__label" :aria-hidden="collapsed">{{ t(item.labelKey) }}</span>
      </button>
    </el-tooltip>
  </div>
</template>

<style scoped>
  .node-palette {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    min-width: 0;
    padding: 8px 6px;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: var(--color-bg-card);
    box-shadow: var(--shadow-sm);
    box-sizing: border-box;
    overflow: hidden;
  }
  .node-palette__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 30px;
    padding-left: 4px;
    overflow: hidden;
  }
  .node-palette--collapsed .node-palette__header {
    padding-left: 0;
    justify-content: center;
  }
  .node-palette__title {
    flex: 1 1 auto;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    font-size: 13px;
    font-weight: 700;
    color: var(--color-text-primary);
    margin-bottom: 0;
    transition: opacity var(--motion-duration-fast) var(--motion-collapse-ease);
  }
  .node-palette--collapsed .node-palette__title {
    flex: 0 0 0;
    opacity: 0;
    pointer-events: none;
  }
  .node-palette__toggle {
    flex-shrink: 0;
  }
  /* 使用定宽内容 + grid-template-rows 收折，避免宽度过渡期间文案频繁重排闪烁 */
  .node-palette__hint-wrap {
    display: grid;
    grid-template-rows: 1fr;
    opacity: 1;
    overflow: hidden;
    transition:
      grid-template-rows var(--motion-collapse-duration) var(--motion-collapse-ease),
      opacity var(--motion-duration-fast) var(--motion-collapse-ease),
      margin-top var(--motion-collapse-duration) var(--motion-collapse-ease);
  }
  .node-palette--collapsed .node-palette__hint-wrap {
    grid-template-rows: 0fr;
    opacity: 0;
    margin-top: -6px;
    pointer-events: none;
  }
  .node-palette__hint {
    min-height: 0;
    width: 168px;
    padding: 0 4px 2px;
    font-size: 12px;
    color: var(--color-text-secondary);
    line-height: 1.5;
    overflow: hidden;
  }
  .palette-item {
    --palette-accent: var(--color-text-tertiary);

    position: relative;
    height: 38px;
    padding: 0 8px 0 1px;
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
    display: flex;
    align-items: center;
    gap: 10px;
    overflow: hidden;
    transition:
      border-color 140ms ease,
      background-color 140ms ease,
      transform 140ms ease;
  }

  .node-palette--collapsed .palette-item {
    padding-right: 1px;
    gap: 0;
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
    white-space: nowrap;
    overflow: hidden;
    opacity: 1;
    transition: opacity var(--motion-duration-fast) var(--motion-collapse-ease);
  }
  .node-palette--collapsed .palette-item__label {
    opacity: 0;
    width: 0;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .node-palette__title,
    .node-palette__hint-wrap,
    .palette-item,
    .palette-item__badge,
    .palette-item__label {
      transition: none;
    }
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
