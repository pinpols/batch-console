<script setup lang="ts">
  /**
   * 存量 WAIT / 历史 TASK 节点只读属性面板。
   * 仅展示已持久化字段并确保保存时原样无损回传，不提供表单改写。
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { DesignerNode } from '../types'

  const props = defineProps<{ node: DesignerNode; readonly: boolean }>()
  const { t } = useI18n()

  const persistedEntries = computed<Array<{ key: string; value: string }>>(() => {
    const attrs = props.node.attrs ?? {}
    const ignored = new Set(['nodeCode', 'nodeName', 'nodeType', 'x', 'y'])
    const rows: Array<{ key: string; value: string }> = []
    for (const [key, value] of Object.entries(attrs)) {
      if (ignored.has(key) || value === undefined || value === null || value === '') continue
      const formatted =
        typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : JSON.stringify(value)
      rows.push({ key, value: formatted })
    }
    return rows
  })

  defineExpose({
    hasDraft: () => false,
    flushDraft: () => {},
  })
</script>

<template>
  <div class="passthrough-inspector" data-testid="passthrough-node-form">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      :title="t('workflowDesignerMvp.passthroughNodeNotice', { type: props.node.nodeType })"
    />
    <el-form label-position="top" size="small">
      <el-form-item :label="t('workflowDesignerMvp.field.nodeType')">
        <el-input :model-value="props.node.nodeType" readonly />
      </el-form-item>
      <el-form-item :label="t('workflowDesignerMvp.field.nodeName')">
        <el-input :model-value="props.node.nodeName" readonly />
      </el-form-item>
    </el-form>
    <div v-if="persistedEntries.length > 0" class="passthrough-inspector__params">
      <div class="passthrough-inspector__section-title">
        {{ t('workflowDesignerMvp.passthroughPreservedFields') }}
      </div>
      <dl class="passthrough-inspector__list">
        <div v-for="entry in persistedEntries" :key="entry.key" class="passthrough-inspector__row">
          <dt class="passthrough-inspector__key">{{ entry.key }}</dt>
          <dd class="passthrough-inspector__val">{{ entry.value }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<style scoped>
  .passthrough-inspector {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .passthrough-inspector__section-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    margin-bottom: 6px;
  }
  .passthrough-inspector__list {
    margin: 0;
    padding: 8px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .passthrough-inspector__row {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .passthrough-inspector__key {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }
  .passthrough-inspector__val {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
