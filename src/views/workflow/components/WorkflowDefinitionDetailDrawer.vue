<template>
  <DetailDrawer
    :visible="visible"
    :title="t('workflowDefinitionList.detailTitle')"
    size="800px"
    @update:visible="(val) => emit('update:visible', val)"
  >
    <el-tabs v-if="detailRow" :model-value="activeTab" @update:model-value="onTabChange">
      <!-- Tab: 概览（含调度配置、版本对比入口与引用作业清单） -->
      <el-tab-pane name="overview" :label="t('workflowDefinitionList.detailTabOverview')">
        <div class="detail-overview-actions">
          <el-button
            v-if="canMutateConfig"
            size="small"
            type="primary"
            plain
            @click="emit('open-schedule', detailRow)"
          >
            {{ t('workflowDefinitionList.actionSchedule') }}
          </el-button>
          <el-button
            v-if="!detailRow.singleJobDefinitionId"
            size="small"
            :icon="Pencil"
            @click="emit('open-designer', detailRow)"
          >
            {{ t('workflowDefinitionList.actionOpenInDesigner') }}
          </el-button>
          <el-button
            v-if="(detailRow.version ?? 1) >= 2"
            size="small"
            @click="emit('open-version-diff', detailRow)"
          >
            {{ t('workflowDesignerPolish.diffViewerTitle') }}
          </el-button>
          <span v-else class="detail-version-hint">
            v{{ detailRow.version ?? 1 }} · {{ t('workflowDefinitionList.detailVersionInitial') }}
          </span>
        </div>

        <el-descriptions :column="isMobile ? 1 : 2" border size="small">
          <el-descriptions-item :label="t('workflowDefinitionList.detailCode')">{{
            detailRow.workflowCode
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailName')">{{
            detailRow.workflowName
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailType')">{{
            resolveEnumLabel('workflowType', detailRow.workflowType)
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailVersion')">
            v{{ detailRow.version }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailEnabled')">
            <StatusTag :value="String(detailRow.enabled)" category="yn" />
          </el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailActiveRunLimit')">
            {{ detailRow.maxActiveRunsPerBizDate ?? 1 }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('common.tenantId')">{{
            detailRow.tenantId
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('common.createdAt')">{{
            fmtDatetime(detailRow.createdAt)
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('common.updatedAt')">{{
            fmtDatetime(detailRow.updatedAt)
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailNodes')">{{
            detailRow.nodes?.length ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailEdges')">{{
            detailRow.edges?.length ?? 0
          }}</el-descriptions-item>
          <el-descriptions-item
            :label="t('workflowDefinitionList.detailDescription')"
            :span="isMobile ? 1 : 2"
          >
            {{ detailRow.description || '—' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="detail-sub-block">
          <h4 class="detail-sub-block__title">
            {{ t('workflowDefinitionList.detailScheduleSection') }}
          </h4>
          <el-descriptions :column="isMobile ? 1 : 2" border size="small">
            <el-descriptions-item :label="t('workflowDefinitionList.scheduleType')">
              {{ resolveEnumLabel('scheduleType', detailRow.scheduleType || 'MANUAL') }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('workflowDefinitionList.scheduleTriggerMode')">
              {{ resolveEnumLabel('triggerMode', detailRow.triggerMode || 'MANUAL') }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('workflowDefinitionList.scheduleExpression')">
              <span class="mono">{{ detailRow.scheduleExpr || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="t('workflowDefinitionList.scheduleTimezone')">
              {{ detailRow.timezone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item :label="t('workflowDefinitionList.scheduleCalendar')">
              <span class="mono">{{ detailRow.calendarCode || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item :label="t('workflowDefinitionList.colSchedule')">
              <StatusTag
                v-if="detailScheduled"
                :value="String(detailScheduleEnabled)"
                category="yn"
              />
              <span v-else class="muted">—</span>
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="detail-sub-block">
          <h4 class="detail-sub-block__title">
            {{ t('workflowDefinitionList.detailJobRefs') }}
          </h4>
          <div v-if="referencedJobs.length > 0" class="detail-job-refs">
            <el-button
              v-for="jobCode in referencedJobs"
              :key="jobCode"
              size="small"
              plain
              @click="emit('open-job', jobCode)"
            >
              <span class="mono">{{ jobCode }}</span>
            </el-button>
          </div>
          <span v-else class="muted">{{ t('workflowDefinitionList.detailJobRefsEmpty') }}</span>
        </div>
      </el-tab-pane>

      <!-- Tab: 最近运行 -->
      <el-tab-pane name="runs" :lazy="true">
        <template #label>
          <span>
            {{ t('workflowDefinitionList.detailTabRuns') }}
            <el-tag v-if="runsRows.length" size="small" round>{{ runsRows.length }}</el-tag>
          </span>
        </template>
        <el-table
          v-loading="runsLoading"
          :data="runsRows"
          class="detail-runs-table"
          size="small"
          empty-text="—"
          @row-click="(row: ConsoleWorkflowRunResponse) => emit('open-run', row)"
        >
          <el-table-column :label="t('runs.colRun')" width="96">
            <template #default="{ row }">
              <span class="cell-link detail-runs-table__id">#{{ row.id }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('runs.colStatus')" width="120">
            <template #default="{ row }">
              <StatusTag :value="String(row.runStatus ?? '')" category="workflow" />
            </template>
          </el-table-column>
          <el-table-column prop="bizDate" :label="t('runs.colBizDate')" width="122" />
          <el-table-column prop="currentNodeCode" :label="t('runs.colCurrentNode')" width="136">
            <template #default="{ row }">
              <WorkflowCurrentNodeCell :code="row.currentNodeCode" />
            </template>
          </el-table-column>
          <el-table-column :label="t('runs.colTimeRange')" width="184" align="right">
            <template #default="{ row }">
              <div class="cell-range">
                <span>{{ fmtDatetime(row.startedAt) }}</span>
                <span class="cell-range__sub">{{
                  row.finishedAt ? fmtDatetime(row.finishedAt) : '—'
                }}</span>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <!-- Tab: DAG 预览 -->
      <el-tab-pane name="dag" :lazy="true">
        <template #label>
          <span>{{ t('workflowDefinitionList.detailTabDag') }}</span>
        </template>
        <div v-if="flowGraph.nodes.length > 0" class="detail-flow-dag">
          <WorkflowExecutionFlowDag
            mode="definition"
            :nodes="flowGraph.nodes"
            :edges="flowGraph.edges"
            :selected-node="selectedDagNodeCode"
            :min-height="360"
            @select-node="selectedDagNodeCode = $event"
          />
          <WorkflowNodeMetaCard
            :node="selectedDagNode"
            @close="selectedDagNodeCode = null"
            @open-job="(jobCode) => emit('open-job', jobCode)"
          />
          <div class="detail-flow-dag__footer">
            <el-button text type="primary" @click="emit('open-full-dag')">
              {{ t('workflowDefinitionList.dagPreviewOpen') }}
            </el-button>
          </div>
        </div>
        <WorkflowMiniDag
          v-else
          :mermaid-text="mermaidText"
          :edge-types="(detailRow?.edges ?? []).map((e) => e.edgeType ?? 'SUCCESS')"
          :loading="mermaidLoading"
          :error-message="mermaidError"
          :empty-text="t('workflowDefinitionList.dagPreviewEmpty')"
          interactive
          :max-height="420"
        >
          <template #footer>
            <el-button text type="primary" @click="emit('open-full-dag')">
              {{ t('workflowDefinitionList.dagPreviewOpen') }}
            </el-button>
          </template>
        </WorkflowMiniDag>
      </el-tab-pane>

      <!-- Tab: DSL -->
      <el-tab-pane name="dsl" :label="t('workflowDefinitionList.detailTabDsl')">
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item :label="t('workflowDefinitionList.detailNodes')">
            <JsonPreview :data="detailRow.nodes ?? []" />
          </el-descriptions-item>
          <el-descriptions-item :label="t('workflowDefinitionList.detailEdges')">
            <JsonPreview :data="detailRow.edges ?? []" />
          </el-descriptions-item>
        </el-descriptions>
      </el-tab-pane>
    </el-tabs>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Pencil } from '@lucide/vue'
  import { useResponsive } from '@/composables/useResponsive'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { fmtDatetime } from '@/utils/datetime'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import WorkflowMiniDag from '@/components/workflow/WorkflowMiniDag.vue'
  import WorkflowExecutionFlowDag from '@/components/workflow/WorkflowExecutionFlowDag.vue'
  import WorkflowNodeMetaCard from '@/components/workflow/WorkflowNodeMetaCard.vue'
  import WorkflowCurrentNodeCell from '@/components/workflow/WorkflowCurrentNodeCell.vue'
  import { workflowDefinitionToFlowGraph } from '@/components/workflow/executionFlowLayout'
  import type {
    ConsoleWorkflowRunResponse,
    WorkflowDefinitionDetailResponse,
  } from '@/types/console-api'

  export type WorkflowDetailTab = 'overview' | 'runs' | 'dag' | 'dsl'

  const props = defineProps<{
    visible: boolean
    detailRow: WorkflowDefinitionDetailResponse | null
    activeTab: WorkflowDetailTab
    canMutateConfig: boolean
    runsRows: ConsoleWorkflowRunResponse[]
    runsLoading: boolean
    mermaidText: string
    mermaidLoading: boolean
    mermaidError: string
  }>()

  const emit = defineEmits<{
    'update:visible': [value: boolean]
    'update:activeTab': [value: WorkflowDetailTab]
    'open-schedule': [row: WorkflowDefinitionDetailResponse]
    'open-designer': [row: WorkflowDefinitionDetailResponse]
    'open-version-diff': [row: WorkflowDefinitionDetailResponse]
    'open-job': [jobCode: string]
    'open-run': [row: ConsoleWorkflowRunResponse]
    'open-full-dag': []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const { resolveEnumLabel } = useEnumLabel()

  const flowGraph = computed(() => workflowDefinitionToFlowGraph(props.detailRow))
  const selectedDagNodeCode = ref<string | null>(null)
  const selectedDagNode = computed(
    () => props.detailRow?.nodes?.find((n) => n.nodeCode === selectedDagNodeCode.value) ?? null,
  )
  watch(
    () => props.detailRow?.id,
    () => {
      selectedDagNodeCode.value = null
    },
  )

  const detailScheduled = computed(() => {
    const type = props.detailRow?.scheduleType
    return type === 'CRON' || type === 'FIXED_RATE'
  })

  const detailScheduleEnabled = computed(() => {
    const row = props.detailRow as
      (WorkflowDefinitionDetailResponse & { scheduleEnabled?: boolean }) | null
    return row?.scheduleEnabled !== false
  })

  const referencedJobs = computed(() => {
    const codes = (props.detailRow?.nodes ?? [])
      .filter((n) => n.nodeType === 'JOB' && n.relatedJobCode)
      .map((n) => String(n.relatedJobCode))
    return Array.from(new Set(codes))
  })

  function onTabChange(val: string | number) {
    emit('update:activeTab', String(val) as WorkflowDetailTab)
  }
</script>

<style scoped>
  .detail-overview-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }

  .detail-version-hint {
    margin-left: auto;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .detail-sub-block {
    margin-top: 14px;
  }

  .detail-sub-block__title {
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .detail-job-refs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .detail-flow-dag {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .detail-flow-dag__footer {
    display: flex;
    justify-content: flex-end;
  }

  .detail-runs-table :deep(.el-table__body tr) {
    cursor: pointer;
  }

  .detail-runs-table__id {
    font-family: var(--font-mono);
    font-weight: 600;
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }
</style>
