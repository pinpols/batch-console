<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { nodeDisplayName } from '../nodeDisplay'
  import { useI18n } from 'vue-i18n'
  import { ArrowRight } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { useDesignerStore } from '../store/useDesignerStore'
  import type { DesignerEdge } from '../types'
  import { usesConditionTemplateWrapper } from '../validators/dagValidators'
  import { useInspectorTextDraft } from './useInspectorTextDraft'

  const props = defineProps<{ edge: DesignerEdge; readonly: boolean }>()
  const { t } = useI18n()
  const store = useDesignerStore()

  type EdgeType = 'SUCCESS' | 'FAILURE' | 'CONDITION' | 'ALWAYS'

  interface EdgeAttrs {
    edgeType: EdgeType
    conditionExpr: string
    enabled: boolean
  }

  function readAttrs(edge: DesignerEdge): EdgeAttrs {
    const attrs = edge.attrs ?? {}
    const edgeType = attrs.edgeType
    return {
      edgeType:
        edgeType === 'FAILURE' || edgeType === 'CONDITION' || edgeType === 'ALWAYS'
          ? edgeType
          : 'SUCCESS',
      conditionExpr: edge.label ?? '',
      enabled: attrs.enabled !== false,
    }
  }

  const local = ref<EdgeAttrs>(readAttrs(props.edge))
  const {
    value: localCondition,
    update: updateCondition,
    captureInput: captureCondition,
    isCurrent,
  } = useInspectorTextDraft(
    'edgeCondition',
    () => props.edge.id,
    () => props.edge.label ?? '',
    () => props.readonly,
  )

  function endpointLabel(nodeId: string): string {
    const node = store.nodes.find((item) => item.id === nodeId)
    if (!node) return nodeId
    return nodeDisplayName(node)
  }

  const conditionError = computed(() => {
    if (local.value.edgeType !== 'CONDITION') return ''
    if (!localCondition.value.trim()) {
      return t('workflowDesignerMvp.validation.conditionExprRequired', {
        source: props.edge.source,
        target: props.edge.target,
      })
    }
    if (Array.from(localCondition.value).length > 1024) {
      return t('workflowDesignerMvp.validation.conditionExprTooLong')
    }
    if (usesConditionTemplateWrapper(localCondition.value)) {
      return t('workflowDesignerMvp.validation.conditionExprTemplateWrapper')
    }
    return ''
  })
  const edgeTypeDescription = computed(() =>
    t(`workflowDesignerMvp.edgeTypeDescription.${local.value.edgeType}`),
  )

  watch(
    () => [props.edge.id, props.edge.label, JSON.stringify(props.edge.attrs ?? {})],
    () => {
      local.value = readAttrs(props.edge)
    },
  )

  function hasDraft() {
    const current = readAttrs(props.edge)
    const expressionChanged = !!store.getInspectorDraft('edgeCondition', props.edge.id)
    return (
      current.edgeType !== local.value.edgeType ||
      expressionChanged ||
      current.enabled !== local.value.enabled
    )
  }

  function commit() {
    if (!isCurrent() || props.readonly || !store.editable || !hasDraft()) return
    if (!store.applyInspectorDrafts(props.edge.id)) {
      local.value = readAttrs(props.edge)
      ElMessage.warning(t('workflowDesignerMvp.drafts.resolveBeforeSave'))
      return
    }
    const current = readAttrs(props.edge)
    if (current.edgeType === local.value.edgeType && current.enabled === local.value.enabled) return
    store.updateEdge(props.edge.id, {
      label: localCondition.value.trim() || undefined,
      attrs: {
        edgeType: local.value.edgeType,
        enabled: local.value.enabled,
      },
    })
  }
  defineExpose({ hasDraft, flushDraft: commit, getDraftState: () => local.value })

  function onEdgeTypeChange(value: EdgeType) {
    if (!isCurrent() || props.readonly || !store.editable) return
    if (
      store.getInspectorDraft('edgeCondition', props.edge.id) &&
      !store.applyInspectorDrafts(props.edge.id)
    ) {
      local.value = readAttrs(props.edge)
      ElMessage.warning(t('workflowDesignerMvp.drafts.resolveBeforeSave'))
      return
    }
    local.value.edgeType = value
    if (value !== 'CONDITION') {
      updateCondition('')
    }
    commit()
  }
</script>

<template>
  <el-form class="edge-inspector" label-position="top" size="small">
    <div class="edge-inspector__route-section">
      <div class="edge-inspector__route-label">{{ t('workflowDesignerMvp.edgeRoute') }}</div>
      <div class="edge-inspector__route" data-testid="edge-route">
        <span class="edge-inspector__endpoint" data-testid="edge-source">
          {{ endpointLabel(props.edge.source) }}
        </span>
        <ArrowRight :size="14" class="edge-inspector__arrow" aria-hidden="true" />
        <span class="edge-inspector__endpoint" data-testid="edge-target">
          {{ endpointLabel(props.edge.target) }}
        </span>
      </div>
    </div>
    <el-form-item :label="t('workflowDesignerMvp.field.edgeType')">
      <el-select
        v-model="local.edgeType"
        :disabled="props.readonly"
        @change="onEdgeTypeChange($event as EdgeType)"
      >
        <el-option :label="t('enum.edgeType.SUCCESS')" value="SUCCESS" />
        <el-option :label="t('enum.edgeType.FAILURE')" value="FAILURE" />
        <el-option :label="t('enum.edgeType.CONDITION')" value="CONDITION" />
        <el-option :label="t('enum.edgeType.ALWAYS')" value="ALWAYS" />
      </el-select>
      <div class="edge-inspector__hint">{{ edgeTypeDescription }}</div>
    </el-form-item>
    <el-form-item
      v-if="local.edgeType === 'CONDITION'"
      :label="t('workflowDesignerMvp.field.conditionExpr')"
      :error="conditionError"
      required
      @input.capture="captureCondition"
    >
      <el-input
        :model-value="localCondition"
        type="textarea"
        :rows="3"
        :readonly="props.readonly"
        :placeholder="t('workflowDesignerMvp.field.conditionExprPlaceholder')"
        @update:model-value="updateCondition"
        @blur="commit"
      />
      <div class="edge-inspector__hint">
        {{ t('workflowDesignerMvp.conditionExprHelp') }}
      </div>
    </el-form-item>
    <div class="edge-inspector__enabled">
      <span>{{ t('workflowDesignerMvp.field.edgeEnabled') }}</span>
      <el-switch
        v-model="local.enabled"
        :aria-label="t('workflowDesignerMvp.field.edgeEnabled')"
        :disabled="props.readonly"
        @change="commit"
      />
    </div>
    <span v-if="!local.enabled" class="edge-inspector__disabled-hint">
      {{ t('workflowDesignerMvp.disabledEdgeHint') }}
    </span>
  </el-form>
</template>

<style scoped>
  .edge-inspector__route-section {
    margin-bottom: 14px;
  }
  .edge-inspector__route-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    margin-bottom: 6px;
  }
  .edge-inspector__route {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 9px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }
  .edge-inspector__enabled {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    min-height: var(--control-height-sm, 32px);
    padding: 0 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-input);
    background: var(--input-bg, var(--color-bg-card));
    font-size: var(--font-size-sm);
    font-weight: 400;
    color: var(--color-text-primary);
    transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }
  .edge-inspector__enabled:hover {
    border-color: var(--color-border-strong);
  }
  .edge-inspector__endpoint {
    text-align: center;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }
  .edge-inspector__arrow {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }
  .edge-inspector :deep(.el-form-item__error) {
    position: static;
    width: 100%;
    overflow-wrap: anywhere;
    line-height: 1.4;
  }

  .edge-inspector__hint {
    width: 100%;
    margin-top: 6px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }

  .edge-inspector__disabled-hint {
    display: block;
    margin-top: 6px;
    padding-left: 2px;
    color: var(--color-warning-text);
    font-size: var(--font-size-xs);
    line-height: 1.5;
  }
</style>
