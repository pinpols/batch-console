<script setup lang="ts">
  /**
   * 模板库(Polish 阶段)。
   *
   * - 4 个内置模板(templates.ts 定义),纯前端不接 BE
   * - 用户选中后替换当前画布;未保存内容需要确认
   * - 不调任何 BE API
   */
  import { useI18n } from 'vue-i18n'
  import { watch } from 'vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useDesignerStore } from '../store/useDesignerStore'
  import { definitionToGraph } from '../codec/definitionToGraph'
  import { BUILTIN_TEMPLATES, type DesignerTemplate } from './templates'

  const props = defineProps<{
    visible: boolean
    hasUnsavedChanges: () => boolean
    getOverwriteState: () => string
  }>()
  const emit = defineEmits<{
    (e: 'update:visible', v: boolean): void
    (e: 'applied', key: string): void
  }>()

  const { t } = useI18n()
  const store = useDesignerStore()

  function close() {
    emit('update:visible', false)
  }

  async function apply(tpl: DesignerTemplate) {
    // 只读模式 / 未持有编辑锁:禁止套模板
    if (!store.editable) {
      ElMessage.warning(t('workflowDesignerMvp.lock.readonlyGuard'))
      return
    }
    if (props.hasUnsavedChanges()) {
      let changed = false
      const stop = watch(
        [
          () => store.inspectorScope,
          () => store.editable,
          () => store.lock?.lockedBy,
          props.getOverwriteState,
        ],
        () => {
          changed = true
        },
        { flush: 'sync' },
      )
      try {
        await confirmDanger({
          verb: t('workflowDesignerPolish.templateOverwriteTitle'),
          target: '',
          consequence: t('workflowDesignerPolish.templateOverwriteConfirm'),
          irreversible: true,
        })
      } catch {
        return
      } finally {
        stop()
      }
      if (changed || !store.editable) {
        ElMessage.warning(t('workflowDesignerPolish.templateOverwriteChanged'))
        return
      }
    }
    // 套模板 = 加载新内容,必须标脏(reset 会把 dirty 置 false,这里补回)
    const graph = definitionToGraph(tpl.definition)
    store.reset(graph)
    store.markDirty()
    emit('applied', tpl.key)
    close()
  }

  defineExpose({ templates: BUILTIN_TEMPLATES, __applyForTest: apply })
</script>

<template>
  <el-dialog
    :model-value="props.visible"
    :title="t('workflowDesignerPolish.templateLibraryTitle')"
    width="var(--dialog-w-md)"
    @update:model-value="(v: boolean) => emit('update:visible', v)"
    @close="close"
  >
    <div class="template-library">
      <div
        v-for="tpl in BUILTIN_TEMPLATES"
        :key="tpl.key"
        class="template-library__card"
        role="button"
        tabindex="0"
        :aria-label="t(tpl.labelKey)"
        @click="apply(tpl)"
        @keydown.enter.prevent="apply(tpl)"
        @keydown.space.prevent="apply(tpl)"
      >
        <div class="template-library__card-title">{{ t(tpl.labelKey) }}</div>
        <div class="template-library__card-desc">{{ t(tpl.descKey) }}</div>
        <div class="template-library__card-stats">
          {{
            t('workflowDesignerPolish.templateStats', {
              nodes: tpl.definition.nodes.length,
              edges: tpl.definition.edges.length,
            })
          }}
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
  .template-library {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .template-library__card {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    padding: 16px;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }
  .template-library__card:hover {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }
  .template-library__card:focus-visible {
    border-color: var(--color-primary);
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
  .template-library__card-title {
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
    margin-bottom: 8px;
  }
  .template-library__card-desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    margin-bottom: 12px;
    min-height: 32px;
  }
  .template-library__card-stats {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
  }
  @media (max-width: 560px) {
    .template-library {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .template-library__card {
      transition: none;
    }
  }
</style>
