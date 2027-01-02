<script setup lang="ts">
  /**
   * 存量 WAIT / 历史 TASK 节点只读透传卡片：
   * 允许在画布上查看、连线/重连与删除，保留全部持久化配置无损回传。
   */
  import { computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Handle, Position, type NodeProps } from '@vue-flow/core'
  import { Plus, Trash2 } from '@lucide/vue'
  import { WORKFLOW_NODE_ICONS } from '@/constants/workflowDagVisual'
  import { useDesignerStore } from '../../store/useDesignerStore'
  import type { DesignerNode } from '../../types'
  import { FLOW_QUICK_ACTIONS_KEY } from '../flowLayout'
  import { usePlusAppendDrag } from './usePlusAppendDrag'

  const props = defineProps<NodeProps<DesignerNode>>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const quickActions = inject(FLOW_QUICK_ACTIONS_KEY, null)

  const liveNode = computed(() => store.nodes.find((n) => n.id === props.id) ?? props.data)
  const hasError = computed(() => store.errorNodeIds.has(props.id))
  const isSelected = computed(() => props.selected || store.selectedIds.has(props.id))
  const nodeType = computed(() => liveNode.value?.nodeType ?? 'WAIT')
  const nodeIcon = computed(() =>
    nodeType.value === 'TASK' ? WORKFLOW_NODE_ICONS.TASK : WORKFLOW_NODE_ICONS.WAIT,
  )
  const displayName = computed(() => {
    const n = liveNode.value
    if (n?.nodeName?.trim()) return n.nodeName.trim()
    return n?.nodeCode || nodeType.value
  })
  const isVertical = computed(() => quickActions?.getLayoutDirection() === 'TB')

  const { onPlusPointerDown, onPlusClick } = usePlusAppendDrag({
    editable: () => store.editable,
    append: (ev) => quickActions?.openNodeAppend(props.id, ev),
  })
</script>

<template>
  <div
    class="designer-node wf-card wf-card--passthrough"
    :class="{ 'wf-card--error': hasError, 'wf-card--selected': isSelected }"
    :data-cell-id="props.id"
    role="img"
    :aria-label="`${nodeType} · ${displayName}`"
  >
    <Handle id="top" type="source" :position="Position.Top" class="wf-handle" />
    <Handle
      id="right"
      type="source"
      :position="Position.Right"
      :class="['wf-handle', { 'wf-handle--plus': !isVertical }]"
      :title="!isVertical ? t('workflowDesignerMvp.quickAdd.appendAria') : undefined"
      @pointerdown="onPlusPointerDown"
      @click.stop="!isVertical && onPlusClick($event)"
    >
      <Plus
        v-if="!isVertical"
        :size="11"
        :stroke-width="2.6"
        class="wf-handle__plus"
        aria-hidden="true"
      />
    </Handle>
    <Handle
      id="bottom"
      type="source"
      :position="Position.Bottom"
      :class="['wf-handle', { 'wf-handle--plus': isVertical }]"
      :title="isVertical ? t('workflowDesignerMvp.quickAdd.appendAria') : undefined"
      @pointerdown="onPlusPointerDown"
      @click.stop="isVertical && onPlusClick($event)"
    >
      <Plus
        v-if="isVertical"
        :size="11"
        :stroke-width="2.6"
        class="wf-handle__plus"
        aria-hidden="true"
      />
    </Handle>
    <Handle id="left" type="source" :position="Position.Left" class="wf-handle" />

    <span class="wf-card__icon" aria-hidden="true">
      <component :is="nodeIcon" :size="16" />
    </span>
    <div class="wf-card__content">
      <div class="wf-card__top">
        <span class="wf-card__title" :title="displayName">{{ displayName }}</span>
        <span v-if="hasError" class="wf-card__err-dot" aria-hidden="true" />
      </div>
      <div class="wf-card__sub">
        <span class="wf-card__code">
          {{ nodeType }} · {{ t('workflowDesignerMvp.passthroughReadonlyBadge') }}
        </span>
      </div>
    </div>
    <button
      v-if="isSelected && store.editable"
      type="button"
      class="wf-node-delete nodrag nopan"
      :title="t('workflowDesignerMvp.deleteNodeAction')"
      :aria-label="t('workflowDesignerMvp.deleteNodeAction')"
      @click.stop="quickActions?.deleteNode(props.id, $event)"
    >
      <Trash2 :size="12" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
  .wf-card {
    position: relative;
    width: 220px;
    height: 68px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--color-bg-card);
    border: 1.5px dashed var(--color-border-strong);
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    user-select: none;
    transition:
      border-color 0.16s ease,
      box-shadow 0.18s ease;
  }
  .wf-card--passthrough:hover {
    border-color: var(--color-text-secondary);
    box-shadow: var(--shadow-card);
  }
  .wf-card--selected {
    border-style: solid;
    border-color: var(--color-primary) !important;
    box-shadow:
      0 0 0 3px var(--color-primary-light-8),
      var(--shadow-card) !important;
  }
  .wf-card--error {
    border-style: solid;
    border-color: var(--wf-node-error) !important;
    background: color-mix(in srgb, var(--wf-node-error) 6%, var(--color-bg-card)) !important;
  }
  .wf-card__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    flex-shrink: 0;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }
  .wf-card__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .wf-card__top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .wf-card__title {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .wf-card__err-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--wf-node-error);
    flex-shrink: 0;
  }
  .wf-card__sub {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  .wf-card__code {
    display: inline-block;
    max-width: 100%;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
