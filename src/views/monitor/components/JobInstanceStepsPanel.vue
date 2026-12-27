<template>
  <div class="steps-panel">
    <div class="steps-section-header">
      <span class="steps-section-header__title">{{ t('monitor.detailTabSteps') }}</span>
      <div class="steps-section-header__actions">
        <el-button
          text
          size="small"
          :icon="stepsTableView ? GitBranch : List"
          :aria-pressed="stepsTableView"
          @click="emit('update:stepsTableView', !stepsTableView)"
        >
          {{
            stepsTableView
              ? t('jobInstanceDetail.stepsTimelineView')
              : t('jobInstanceDetail.stepsTableView')
          }}
        </el-button>
        <el-button text size="small" type="primary" @click="emit('open-standalone')">
          {{ t('monitor.detailOpenStandalone') }}
        </el-button>
      </div>
    </div>
    <el-alert
      v-if="stepsLoadError"
      type="error"
      show-icon
      :closable="false"
      :title="t('jobInstanceDetail.stepsLoadFailed')"
    >
      <template #default>
        <el-button link type="primary" @click="emit('retry')">{{ t('common.retry') }}</el-button>
      </template>
    </el-alert>
    <div v-else-if="showInitialStepsLoading" v-loading="true" class="steps-loading" />
    <template v-else-if="!stepsTableView && orderedSteps.length">
      <StepTimelineStrip :steps="orderedSteps" :now-ms="stepsNowMs" />
      <el-timeline class="steps-timeline">
        <el-timeline-item
          v-for="step in orderedSteps"
          :key="step.id"
          :type="stepTimelineTone(step.stepStatus)"
          :timestamp="fmtDatetime(step.startedAt)"
          :hollow="!step.finishedAt"
        >
          <div class="step-event">
            <div class="step-event__heading">
              <strong>{{ step.stepCode }}</strong>
              <StatusTag :value="String(step.stepStatus ?? '')" category="partition" />
            </div>
            <div class="step-event__meta">
              <span>{{ step.stepType }}</span>
              <span>{{ t('monitor.stepColRetry') }}: {{ step.retryCount ?? 0 }}</span>
              <span v-if="stepDuration(step)">{{ stepDuration(step) }}</span>
              <span v-if="step.finishedAt">{{ fmtDatetime(step.finishedAt) }}</span>
            </div>
            <div v-if="step.errorCode || step.errorMessage" class="step-event__error">
              <code v-if="step.errorCode">{{ step.errorCode }}</code>
              <span v-if="step.errorCode === 'EXTERNAL_OUTCOME_UNKNOWN'">
                {{ t('filePipelineObservability.externalOutcomeUnknown') }}
              </span>
              <span v-if="step.errorMessage">{{ step.errorMessage }}</span>
            </div>
            <router-link
              v-if="step.relatedPipelineInstanceId"
              class="cell-link"
              :to="`/files/pipeline-obs?pipelineInstanceId=${step.relatedPipelineInstanceId}`"
            >
              {{ t('monitor.stepViewPipelineProgress') }}
            </router-link>
          </div>
        </el-timeline-item>
      </el-timeline>
    </template>
    <EmptyState
      v-else-if="!stepsTableView && !stepsLoading"
      :description="t('common.noData')"
      :image-size="56"
    />
    <div v-else-if="stepsTableView" class="detail-table-wrap">
      <el-table
        v-loading="stepsLoading"
        :data="stepsRows"
        size="small"
        empty-text="—"
        stripe
        table-layout="fixed"
        class="console-table detail-table detail-table--steps"
      >
        <el-table-column prop="stepCode" :label="t('monitor.stepColStep')" min-width="180">
          <template #default="{ row: step }">
            <CopyableText v-if="step.stepCode" :text="String(step.stepCode)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('monitor.stepColStatus')" width="120">
          <template #default="{ row: s }">
            <StatusTag :value="String(s.stepStatus ?? '')" category="partition" />
          </template>
        </el-table-column>
        <el-table-column
          prop="retryCount"
          :label="t('monitor.stepColRetry')"
          width="80"
          align="right"
        />
        <el-table-column :label="t('monitor.stepColPipelineProgress')" width="180">
          <template #default="{ row: s }">
            <router-link
              v-if="s.relatedPipelineInstanceId"
              class="cell-link"
              :to="`/files/pipeline-obs?pipelineInstanceId=${s.relatedPipelineInstanceId}`"
            >
              {{ t('monitor.stepViewPipelineProgress') }}
            </router-link>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('monitor.stepColStarted')" width="170">
          <template #default="{ row: s }">{{ fmtDatetime(s.startedAt) }}</template>
        </el-table-column>
        <el-table-column :label="t('monitor.stepColFinished')" width="170">
          <template #default="{ row: s }">{{ fmtDatetime(s.finishedAt) }}</template>
        </el-table-column>
        <el-table-column prop="errorMessage" :label="t('monitor.stepColError')">
          <template #default="{ row }">
            <CopyableText
              v-if="row.errorMessage"
              :text="String(row.errorMessage)"
              :copyable="false"
            />
            <span v-else>{{ row.errorMessage }}</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { GitBranch, List } from '@lucide/vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StepTimelineStrip from './StepTimelineStrip.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import type { ConsoleJobStepInstanceResponse } from '@/types/console-api'

  defineProps<{
    stepsTableView: boolean
    stepsLoadError: boolean
    showInitialStepsLoading: boolean
    stepsLoading: boolean
    orderedSteps: ConsoleJobStepInstanceResponse[]
    stepsRows: ConsoleJobStepInstanceResponse[]
    stepsNowMs: number
    stepTimelineTone: (
      status: string | null | undefined,
    ) => 'primary' | 'success' | 'warning' | 'danger' | 'info'
    stepDuration: (step: ConsoleJobStepInstanceResponse) => string
  }>()

  const emit = defineEmits<{
    (e: 'update:stepsTableView', value: boolean): void
    (e: 'open-standalone'): void
    (e: 'retry'): void
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .steps-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .steps-section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-width: 0;
  }

  .steps-section-header__title {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .steps-section-header__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  .steps-loading {
    min-height: 8rem;
  }

  .steps-timeline {
    max-width: 58rem;
    padding: 4px 0 0 4px;
  }

  .step-event {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding-bottom: 10px;
  }

  .step-event__heading {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .step-event__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }

  .step-event__meta > span + span::before {
    content: '·';
    margin-right: 8px;
    color: var(--color-text-tertiary);
  }

  .step-event__error {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 6%, var(--color-bg-card));
    color: var(--color-danger-text);
    font-size: 12.5px;
    overflow-wrap: anywhere;
  }

  .step-event__error code {
    font-family: var(--font-mono);
    font-weight: 600;
  }

  .detail-table-wrap {
    width: 100%;
    overflow-x: auto;
    border-radius: var(--radius-content);
  }
</style>
