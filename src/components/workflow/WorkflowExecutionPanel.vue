<template>
  <SectionCard>
    <template #header>
      <span>{{ t('workflowProgress.title') }}</span>
      <div class="execution-progress__actions">
        <LiveStatusBadge :status="status" :last-refreshed-at="lastRefreshedAt" />
        <el-button
          v-if="progress?.snapshotAvailable"
          text
          :icon="dagCollapsed ? ChevronDown : ChevronUp"
          :aria-expanded="!dagCollapsed"
          @click="dagCollapsed = !dagCollapsed"
        >
          {{ dagCollapsed ? t('workflowProgress.expandDag') : t('workflowProgress.collapseDag') }}
        </el-button>
        <el-button text :icon="RefreshCw" :loading="loading" @click="refresh">{{
          t('common.refresh')
        }}</el-button>
      </div>
    </template>
    <el-alert
      v-if="error && progress"
      :title="t('workflowProgress.unavailable')"
      type="warning"
      :closable="false"
      show-icon
    />
    <DataState
      :loading="loading"
      :error="progress ? undefined : error"
      :error-text="t('workflowProgress.loadFailed')"
      :on-retry="refresh"
      :has-data="Boolean(progress)"
      :empty-text="t('workflowProgress.empty')"
    >
      <template v-if="progress">
        <el-alert
          v-if="!progress.snapshotAvailable"
          :title="t('workflowProgress.noSnapshot')"
          type="warning"
          :closable="false"
        />
        <template v-else>
          <div class="execution-progress__summary" role="status">
            <span>{{
              t('workflowProgress.rootStatus', { status: statusText(progress.runStatus) })
            }}</span>
            <span>{{
              t('workflowProgress.completed', { done: totals.terminal, total: totals.total })
            }}</span>
            <span>{{ t('workflowProgress.succeeded', { count: totals.succeeded }) }}</span>
            <span>{{ t('workflowProgress.notExecuted', { count: totals.notExecuted }) }}</span>
            <span>{{ t('workflowProgress.active', { count: totals.active }) }}</span>
            <span>{{
              t('workflowProgress.version', { version: progress.workflowVersion ?? '—' })
            }}</span>
          </div>
          <el-progress
            :percentage="totals.percentage"
            :aria-label="t('workflowProgress.completionLabel')"
          />
          <ExecutionAttentionLinks
            :items="attentionNodes"
            :selected="selectedNode"
            @select="selectedNode = $event"
          />
          <WorkflowExecutionFlowDag
            v-if="!dagCollapsed"
            :nodes="progress.nodes"
            :edges="progress.edges"
            :selected-node="selectedNode"
            :status-text="statusText"
            @select-node="selectedNode = $event"
          />
          <p v-if="!dagCollapsed" class="execution-progress__hint">
            {{ t('workflowProgress.selectHint') }}
          </p>
          <p class="execution-progress__hint">{{ t('workflowProgress.denominatorHint') }}</p>
          <div v-if="selectedNode" class="execution-progress__selection">
            <span>{{ t('workflowProgress.selectedNode', { node: selectedNode }) }}</span>
            <el-button text @click="selectedNode = null">{{
              t('workflowProgress.clearSelection')
            }}</el-button>
          </div>
          <el-table
            :data="tableNodes"
            row-key="nodeCode"
            size="small"
            border
            stripe
            class="console-table detail-table"
          >
            <el-table-column :label="t('workflowProgress.node')" min-width="180">
              <template #default="{ row }">
                <span class="wrap-cell">{{ row.nodeName || row.nodeCode }}</span
                ><br />
                <CopyableText
                  v-if="row.nodeCode"
                  class="execution-progress__hint"
                  :text="row.nodeCode"
                />
              </template>
            </el-table-column>
            <el-table-column :label="t('workflowProgress.statusLabel')" width="112">
              <template #default="{ row }">
                <span>{{ statusText(executionNodeDisplayStatus(row as Node)) }}</span>
                <span
                  v-if="executionNodeDisplayStatus(row as Node) !== row.nodeStatus"
                  class="execution-progress__hint"
                >
                  {{
                    t('workflowProgress.workflowNodeState', { status: statusText(row.nodeStatus) })
                  }}
                </span>
              </template>
            </el-table-column>
            <el-table-column :label="t('workflowProgress.steps')" min-width="150">
              <template #default="{ row }"
                ><span class="wrap-cell">{{ row.activeSteps.join(', ') || '—' }}</span></template
              >
            </el-table-column>
            <el-table-column :label="t('workflowProgress.partitions')" width="116">
              <template #default="{ row }">{{ partitionText(row as Node) }}</template>
            </el-table-column>
            <el-table-column :label="t('workflowProgress.createdTasks')" width="116" align="right">
              <template #default="{ row }">{{
                row.jobInstanceId ? `${row.finishedTasks ?? 0} / ${row.createdTasks ?? 0}` : '—'
              }}</template>
            </el-table-column>
            <el-table-column :label="t('workflowProgress.blocker')" min-width="136">
              <template #default="{ row }"
                ><span class="wrap-cell">{{
                  row.errorCode || row.skipReasonCode || '—'
                }}</span></template
              >
            </el-table-column>
            <el-table-column :label="t('workflowProgress.job')" width="124">
              <template #default="{ row }"
                ><router-link
                  v-if="row.jobInstanceId"
                  class="cell-link"
                  :to="`/monitor/job-instances/${row.jobInstanceId}`"
                  >{{ row.jobInstanceId }}</router-link
                ><span v-else class="cell-empty">—</span></template
              >
            </el-table-column>
          </el-table>
        </template>
      </template>
    </DataState>
  </SectionCard>
</template>

<script setup lang="ts">
  import { computed, ref, watch, type DeepReadonly } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ChevronDown, ChevronUp, RefreshCw } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import SectionCard from '@/components/common/SectionCard.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'
  import DataState from '@/components/common/DataState.vue'
  import WorkflowExecutionFlowDag from './WorkflowExecutionFlowDag.vue'
  import ExecutionAttentionLinks from './ExecutionAttentionLinks.vue'
  import { useWorkflowExecutionProgress } from '@/composables/useWorkflowExecutionProgress'
  import { executionNodeDisplayStatus, executionTotals } from '@/utils/workflowExecutionGraph'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import type { components } from '@/types/api.generated'
  type Node = components['schemas']['WorkflowExecutionNodeProgress']
  const props = defineProps<{ runId: number }>()
  const emit = defineEmits<{
    snapshot: [value: DeepReadonly<components['schemas']['WorkflowExecutionProgress']>]
  }>()
  const tenant = useTenantStore()
  const { t, te } = useI18n()
  const selectedNode = ref<string | null>(null)
  const dagCollapsed = useLocalBooleanPreference(STORAGE_KEYS.workflowRunDagCollapsed, false)
  const { progress, status, error, loading, lastRefreshedAt, refresh } =
    useWorkflowExecutionProgress(
      () => tenant.tenantId,
      () => props.runId,
    )
  defineExpose({ refresh })
  watch(progress, (value) => {
    if (value) emit('snapshot', value)
    if (
      selectedNode.value &&
      (!value?.snapshotAvailable ||
        !value.nodes.some((node) => node.nodeCode === selectedNode.value))
    )
      selectedNode.value = null
  })
  watch([() => tenant.tenantId, () => props.runId], () => {
    selectedNode.value = null
  })
  const totals = computed(() => executionTotals(progress.value?.nodes ?? []))
  const attentionNodes = computed(() =>
    (progress.value?.nodes ?? []).map((node) => {
      const state = executionNodeDisplayStatus(node)
      return {
        code: node.nodeCode,
        name: node.nodeName || node.nodeCode,
        state,
        stateLabel: statusText(state),
      }
    }),
  )
  const tableNodes = computed(() =>
    (progress.value?.nodes ?? [])
      .filter((n) => !selectedNode.value || n.nodeCode === selectedNode.value)
      .map((n) => ({ ...n, activeSteps: [...n.activeSteps] })),
  )
  function statusText(value: string) {
    return te(`workflowProgress.states.${value}`) ? t(`workflowProgress.states.${value}`) : value
  }
  function partitionText(node: DeepReadonly<Node>) {
    return node.expectedPartitions != null && node.expectedPartitions > 0
      ? `${node.completedPartitions ?? 0} / ${node.expectedPartitions}`
      : t('workflowProgress.unknownTotal')
  }
</script>

<style scoped>
  .execution-progress__actions,
  .execution-progress__selection,
  .execution-progress__summary {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-md);
  }
  .execution-progress__summary {
    margin-block: var(--space-md);
  }
  .execution-progress__selection span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .execution-progress__hint {
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }
</style>
