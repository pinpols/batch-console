<script setup lang="ts">
  import { computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Handle, Position, type NodeProps } from '@vue-flow/core'
  import { Trash2 } from '@lucide/vue'
  import { WORKFLOW_NODE_ICONS } from '@/constants/workflowDagVisual'
  import { useDesignerStore } from '../../store/useDesignerStore'
  import type { DesignerNode } from '../../types'
  import { FLOW_QUICK_ACTIONS_KEY } from '../flowLayout'

  const props = defineProps<NodeProps<DesignerNode>>()

  const { t } = useI18n()
  const store = useDesignerStore()
  const quickActions = inject(FLOW_QUICK_ACTIONS_KEY, null)

  const liveNode = computed(() => store.nodes.find((n) => n.id === props.id) ?? props.data)
  const displayName = computed(() => {
    const n = liveNode.value
    if (n?.nodeName && n.nodeName !== n.nodeCode) return n.nodeName
    return t('workflowDesignerSpike.nodeEnd')
  })
  const hasError = computed(() => store.errorNodeIds.has(props.id))
  const isSelected = computed(() => props.selected || store.selectedIds.has(props.id))
</script>

<template>
  <div
    class="designer-node wf-pill wf-pill--end"
    :class="{ 'wf-pill--error': hasError, 'wf-pill--selected': isSelected }"
    :data-cell-id="props.id"
    role="img"
    :aria-label="t('workflowDesignerSpike.nodeEnd')"
  >
    <Handle id="top" type="target" :position="Position.Top" class="wf-handle" />
    <Handle id="left" type="target" :position="Position.Left" class="wf-handle" />
    <Handle id="bottom" type="target" :position="Position.Bottom" class="wf-handle" />

    <span class="wf-pill__icon" aria-hidden="true">
      <component :is="WORKFLOW_NODE_ICONS.END" :size="13" />
    </span>
    <span class="wf-pill__text" :title="displayName">
      {{ displayName }}
    </span>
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
  .wf-pill {
    position: relative;
    width: 128px;
    height: 46px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 8px;
    border-radius: 999px;
    background: var(--color-bg-card);
    border: 1.5px solid color-mix(in srgb, var(--wf-node-end) 48%, var(--color-border));
    box-shadow: var(--shadow-sm);
    color: var(--color-text-primary);
    user-select: none;
    transition:
      border-color 0.16s ease,
      box-shadow 0.18s ease;
  }
  .wf-pill:hover {
    border-color: var(--wf-node-end);
    box-shadow: var(--shadow-card);
  }
  .wf-pill--selected {
    border-color: var(--color-primary) !important;
    box-shadow: 0 0 0 3px var(--color-primary-light-8) !important;
  }
  .wf-pill--error {
    border-color: var(--wf-node-error) !important;
    box-shadow: 0 0 0 3px var(--wf-node-error-light);
  }
  .wf-pill__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--wf-node-end) 16%, transparent);
    color: var(--wf-node-end);
  }
  .wf-pill__text {
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
