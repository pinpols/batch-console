<script setup lang="ts">
  /**
   * 右侧节点 Inspector 容器(MVP 阶段)。
   *
   * 行为:
   *  - 监听 store.selectedIds 取第一个节点 → 按 nodeType 分发到子表单
   *  - 多选 / 无选 → 显示提示空态
   *  - 只读态(store.editable=false)→ 所有子表单 readonly,UI 提示
   */
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowRightLeft, Clock, Cpu, Flag, GitFork, Layers, Play, X } from '@lucide/vue'
  import { ElMessageBox } from 'element-plus'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { useDesignerStore, type InspectorDraft } from '../store/useDesignerStore'
  import { nodeDisplayName } from '../nodeDisplay'
  import StartNodeForm from './StartNodeForm.vue'
  import EndNodeForm from './EndNodeForm.vue'
  import JobNodeForm from './JobNodeForm.vue'
  import GatewayNodeForm from './GatewayNodeForm.vue'
  import PassthroughNodeForm from './PassthroughNodeForm.vue'
  import EdgeInspector from './EdgeInspector.vue'
  import { edgeTypeOf, isEdgeEnabled } from '../canvas/edgePresentation'

  const { t } = useI18n()
  const store = useDesignerStore()
  const emit = defineEmits<{
    (e: 'close'): void
    (e: 'topology-changed'): void
  }>()

  const selectedNode = computed(() => {
    const ids = Array.from(store.selectedIds)
    if (ids.length !== 1) return null
    return store.nodes.find((n) => n.id === ids[0]) ?? null
  })

  const selectedEdge = computed(() => {
    const ids = Array.from(store.selectedIds)
    if (ids.length !== 1) return null
    return store.edges.find((edge) => edge.id === ids[0]) ?? null
  })

  const readonly = computed(() => !store.editable)
  const formRef = ref<{
    hasDraft: () => boolean
    flushDraft: () => void
    getDraftState?: () => unknown
  } | null>(null)

  function hasDraft() {
    return store.inspectorDrafts.length > 0 || (formRef.value?.hasDraft() ?? false)
  }

  function flushDraft() {
    if (!readonly.value) formRef.value?.flushDraft()
  }
  defineExpose({
    hasDraft,
    flushDraft,
    getDraftState: () => [store.inspectorDrafts, formRef.value?.getDraftState?.()],
  })

  async function discardDraft(draft: InspectorDraft) {
    const scope = store.inspectorScope
    try {
      await ElMessageBox.confirm(t('workflowDesignerMvp.drafts.discardConfirm'), undefined, {
        type: 'warning',
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
      if (
        store.inspectorScope === scope &&
        store.getInspectorDraft(draft.field, draft.elementId) === draft
      ) {
        store.resolveInspectorDraft(draft.field, draft.elementId, 'discard')
      }
    } catch {
      // 取消时继续保留草稿。
    }
  }

  function useDraft(draft: InspectorDraft) {
    store.resolveInspectorDraft(draft.field, draft.elementId, 'apply')
  }

  const selectedEdgeMeta = computed(() => {
    const edge = selectedEdge.value
    if (!edge) return null
    const type = edgeTypeOf(edge)
    const enabled = isEdgeEnabled(edge)
    const tone = !enabled
      ? 'disabled'
      : type === 'FAILURE'
        ? 'end'
        : type === 'CONDITION'
          ? 'gateway'
          : type === 'ALWAYS'
            ? 'job'
            : 'start'
    return {
      tone,
      subtitle: enabled
        ? t(`enum.edgeType.${type}`)
        : `${t(`enum.edgeType.${type}`)} · ${t('common.disabled')}`,
    }
  })

  const selectedNodeMeta = computed(() => {
    const node = selectedNode.value
    if (!node) return null
    if (node.nodeType === 'START') {
      return {
        label: t('workflowDesignerSpike.nodeStart'),
        tone: 'start',
        icon: Play,
        filled: true,
      }
    }
    if (node.nodeType === 'END') {
      return {
        label: t('workflowDesignerSpike.nodeEnd'),
        tone: 'end',
        icon: Flag,
        filled: true,
      }
    }
    if (node.nodeType === 'GATEWAY') {
      return {
        label: t('workflowDesignerMvp.nodeGateway'),
        tone: 'gateway',
        icon: GitFork,
        filled: false,
      }
    }
    if (node.nodeType === 'WAIT' || node.nodeType === 'TASK') {
      return {
        label: `${node.nodeType} · ${t('workflowDesignerMvp.passthroughReadonlyBadge')}`,
        tone: 'disabled',
        icon: node.nodeType === 'WAIT' ? Clock : Layers,
        filled: false,
      }
    }
    return {
      label: nodeDisplayName(node),
      tone: 'job',
      icon: Cpu,
      filled: false,
    }
  })
</script>

<template>
  <aside class="node-inspector" :aria-label="t('workflowDesignerMvp.inspectorAriaLabel')">
    <div class="node-inspector__header">
      <div v-if="selectedNode && selectedNodeMeta" class="node-inspector__identity">
        <span
          class="node-inspector__badge"
          :class="`node-inspector__badge--${selectedNodeMeta.tone}`"
          aria-hidden="true"
        >
          <component
            :is="selectedNodeMeta.icon"
            :size="selectedNodeMeta.filled ? 11 : 14"
            :fill="selectedNodeMeta.filled ? 'currentColor' : 'none'"
          />
        </span>
        <div class="node-inspector__identity-text">
          <span class="node-inspector__title">{{ selectedNodeMeta.label }}</span>
          <CopyableText
            class="node-inspector__code"
            :text="selectedNode.nodeCode"
            data-testid="inspector-node-code"
          />
        </div>
      </div>
      <div v-else-if="selectedEdge && selectedEdgeMeta" class="node-inspector__identity">
        <span
          class="node-inspector__badge"
          :class="`node-inspector__badge--${selectedEdgeMeta.tone}`"
          aria-hidden="true"
        >
          <ArrowRightLeft :size="14" />
        </span>
        <div class="node-inspector__identity-text">
          <span class="node-inspector__title">{{ t('workflowDesignerMvp.edgeRoute') }}</span>
          <span class="node-inspector__code">{{ selectedEdgeMeta.subtitle }}</span>
        </div>
      </div>
      <span v-else class="node-inspector__title">{{
        t('workflowDesignerMvp.inspectorTitle')
      }}</span>
      <div class="node-inspector__header-actions">
        <el-tag v-if="readonly" type="info" size="small">
          {{ t('workflowDesignerMvp.readonlyTag') }}
        </el-tag>
        <el-button
          text
          circle
          size="small"
          :icon="X"
          :title="t('workflowDesignerMvp.layout.closeInspector')"
          :aria-label="t('workflowDesignerMvp.layout.closeInspector')"
          @click="emit('close')"
        />
      </div>
    </div>
    <div v-if="store.inspectorDrafts.length" class="node-inspector__drafts" role="status">
      <strong>{{
        t('workflowDesignerMvp.drafts.pending', { count: store.inspectorDrafts.length })
      }}</strong>
      <div
        v-for="draft in store.inspectorDraftConflicts"
        :key="`${draft.field}:${draft.elementId}`"
        class="node-inspector__draft"
      >
        <div>
          {{ draft.elementId }} · {{ t(`workflowDesignerMvp.drafts.fields.${draft.field}`) }}
        </div>
        <div>
          {{ t('workflowDesignerMvp.drafts.current') }}:
          {{
            store.inspectorValue(draft.field, draft.elementId) ??
            t('workflowDesignerMvp.drafts.missing')
          }}
        </div>
        <div>{{ t('workflowDesignerMvp.drafts.proposed') }}: {{ draft.value }}</div>
        <el-button
          size="small"
          :disabled="
            readonly ||
            store.inspectorValue(draft.field, draft.elementId) === null ||
            !store.validInspectorDraft(draft)
          "
          @click="useDraft(draft)"
          >{{ t('workflowDesignerMvp.drafts.useDraft') }}</el-button
        >
        <el-button size="small" @click="discardDraft(draft)">{{
          t('workflowDesignerMvp.drafts.discard')
        }}</el-button>
      </div>
    </div>
    <div v-if="!selectedNode && !selectedEdge" class="node-inspector__empty">
      <div class="node-inspector__overview">
        <div class="node-inspector__overview-code">
          {{ store.meta.workflowCode || t('workflowDesignerMvp.untitledWorkflow') }}
        </div>
        <div class="node-inspector__overview-stats">
          {{
            t('workflowDesignerMvp.graphStats', {
              nodes: store.nodes.length,
              edges: store.edges.length,
            })
          }}
        </div>
      </div>
      <p class="node-inspector__empty-tip">
        {{
          Array.from(store.selectedIds).length > 1
            ? t('workflowDesignerMvp.multiSelectNotice')
            : t('workflowDesignerMvp.noSelectNotice')
        }}
      </p>
    </div>
    <EdgeInspector
      v-else-if="selectedEdge"
      :key="selectedEdge.id"
      ref="formRef"
      :edge="selectedEdge"
      :readonly="readonly"
      @topology-changed="emit('topology-changed')"
    />
    <template v-else-if="selectedNode">
      <StartNodeForm
        v-if="selectedNode.nodeType === 'START'"
        :key="selectedNode.id"
        ref="formRef"
        :node="selectedNode"
        :readonly="readonly"
      />
      <EndNodeForm
        v-else-if="selectedNode.nodeType === 'END'"
        :key="selectedNode.id"
        ref="formRef"
        :node="selectedNode"
        :readonly="readonly"
      />
      <JobNodeForm
        v-else-if="selectedNode.nodeType === 'JOB'"
        :key="selectedNode.id"
        ref="formRef"
        :node="selectedNode"
        :readonly="readonly"
      />
      <GatewayNodeForm
        v-else-if="selectedNode.nodeType === 'GATEWAY'"
        :key="selectedNode.id"
        ref="formRef"
        :node="selectedNode"
        :readonly="readonly"
      />
      <PassthroughNodeForm
        v-else-if="selectedNode.nodeType === 'WAIT' || selectedNode.nodeType === 'TASK'"
        :key="selectedNode.id"
        ref="formRef"
        :node="selectedNode"
        :readonly="true"
      />
    </template>
  </aside>
</template>

<style scoped>
  .node-inspector {
    width: 100%;
    min-width: 0;
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: var(--color-bg-card);
    padding: 14px 16px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    box-shadow: var(--shadow-sm);
  }
  .node-inspector :deep(.el-form-item) {
    margin-bottom: 14px;
  }
  .node-inspector :deep(.el-form-item:last-child) {
    margin-bottom: 0;
  }
  .node-inspector :deep(.el-form-item__label) {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    line-height: 1.4;
    padding-bottom: 4px;
  }
  .node-inspector__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--color-border-light);
  }
  .node-inspector__title {
    font-size: 13px;
    font-weight: 700;
    color: var(--color-text-primary);
  }
  .node-inspector__identity {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .node-inspector__badge {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .node-inspector__badge--start {
    background: color-mix(in srgb, var(--wf-node-start) 14%, transparent);
    color: var(--wf-node-start);
  }
  .node-inspector__badge--end {
    background: color-mix(in srgb, var(--wf-node-end) 14%, transparent);
    color: var(--wf-node-end);
  }
  .node-inspector__badge--job {
    background: color-mix(in srgb, var(--wf-node-job) 14%, transparent);
    color: var(--wf-node-job);
  }
  .node-inspector__badge--gateway {
    background: color-mix(in srgb, var(--wf-node-gateway) 14%, transparent);
    color: var(--wf-node-gateway);
  }
  .node-inspector__badge--disabled {
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
  }
  .node-inspector__identity-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }
  .node-inspector__code {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--color-text-secondary);
  }
  .node-inspector__header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .node-inspector__empty {
    display: flex;
    flex-direction: column;
    gap: 10px;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    padding: 8px 0;
    line-height: 1.6;
  }
  .node-inspector__overview {
    padding: 10px 12px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }
  .node-inspector__overview-code {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
  }
  .node-inspector__overview-stats {
    margin-top: 4px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }
  .node-inspector__empty-tip {
    margin: 0;
    padding: 8px 4px;
    text-align: center;
  }
  .node-inspector__drafts {
    color: var(--color-warning-text);
    font-size: 12px;
    overflow-wrap: anywhere;
  }
  .node-inspector__draft {
    margin-top: 8px;
    line-height: 1.5;
    white-space: pre-wrap;
  }
  .node-inspector__dependency-picker {
    width: 100%;
  }
  .node-inspector__delete {
    width: 100%;
    margin-top: auto;
  }
</style>
