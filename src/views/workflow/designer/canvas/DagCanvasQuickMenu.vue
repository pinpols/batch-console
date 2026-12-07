<template>
  <div class="dag-canvas__quick-menu" :style="{ left: `${x}px`, top: `${y}px` }" role="menu">
    <div class="dag-canvas__quick-menu-title">
      {{
        mode === 'insert'
          ? t('workflowDesignerMvp.quickAdd.insertTitle')
          : t('workflowDesignerMvp.quickAdd.title')
      }}
    </div>
    <button
      type="button"
      class="dag-canvas__quick-menu-item"
      role="menuitem"
      @click="emit('select', 'JOB')"
    >
      <Cpu :size="15" class="dag-canvas__quick-icon--job" aria-hidden="true" />
      <span>{{ t('workflowDesignerSpike.nodeJob') }}</span>
    </button>
    <button
      type="button"
      class="dag-canvas__quick-menu-item"
      role="menuitem"
      @click="emit('select', 'GATEWAY')"
    >
      <GitFork :size="15" class="dag-canvas__quick-icon--gateway" aria-hidden="true" />
      <span>{{ t('workflowDesignerMvp.nodeGateway') }}</span>
    </button>
    <button
      v-if="canAddEnd"
      type="button"
      class="dag-canvas__quick-menu-item"
      role="menuitem"
      @click="emit('select', 'END')"
    >
      <Square
        :size="12"
        fill="currentColor"
        class="dag-canvas__quick-icon--end"
        aria-hidden="true"
      />
      <span>{{ t('workflowDesignerSpike.nodeEnd') }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Cpu, GitFork, Square } from '@lucide/vue'
  import type { DesignerNodeType } from '../types'

  /** 拖线到空白处 / 点击节点 + / 点击连线 + 共用的轻量快捷建节点浮层。 */
  defineProps<{
    x: number
    y: number
    mode: 'append' | 'insert' | 'blank-drop'
    canAddEnd: boolean
  }>()

  const emit = defineEmits<{
    select: [type: Exclude<DesignerNodeType, 'START'>]
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .dag-canvas__quick-menu {
    position: absolute;
    z-index: 8;
    min-width: 176px;
    padding: 6px;
    border: 1px solid var(--color-border);
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-bg-card) 96%, transparent);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    box-shadow: var(--shadow-pop);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .dag-canvas__quick-menu-title {
    padding: 4px 8px 6px;
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-tertiary);
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 2px;
  }
  .dag-canvas__quick-menu-item {
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: background-color 0.12s ease;
  }
  .dag-canvas__quick-menu-item:hover {
    background: var(--color-bg-hover);
  }
  .dag-canvas__quick-icon--job {
    color: var(--color-primary);
  }
  .dag-canvas__quick-icon--gateway {
    color: var(--color-warning);
  }
  .dag-canvas__quick-icon--end {
    color: var(--color-danger);
  }
</style>
