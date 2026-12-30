<template>
  <SectionCard class="pipeline-focus ops-surface-card">
    <template #header>
      <div class="pipeline-focus__header">
        <span>{{ t('filePipelineObservability.selectedRun', { id: pipeline.id }) }}</span>
        <StatusTag :value="String(pipeline.runStatus ?? '')" category="workflow" />
      </div>
    </template>
    <div class="pipeline-focus__meta">
      <code v-if="pipeline.jobCode" class="pipeline-focus__code">{{ pipeline.jobCode }}</code>
      <el-tag v-if="pipeline.pipelineType" size="small" type="info" effect="plain">
        <span class="pipeline-focus__type-inner">
          <component
            :is="resolveWorkerTypeIcon(pipeline.pipelineType)"
            :size="12"
            aria-hidden="true"
          />
          <span>{{ pipeline.pipelineType }}</span>
        </span>
      </el-tag>
    </div>
    <div class="pipeline-focus__links">
      <router-link
        v-if="pipeline.fileId"
        class="pipeline-focus__link"
        :to="`/files/list?fileId=${pipeline.fileId}`"
      >
        {{ t('filePipelineObservability.relatedFile', { id: pipeline.fileId }) }}
      </router-link>
      <router-link
        v-if="pipeline.relatedJobInstanceId"
        class="pipeline-focus__link"
        :to="`/monitor/job-instances/${pipeline.relatedJobInstanceId}`"
      >
        {{ t('filePipelineObservability.relatedInstance', { id: pipeline.relatedJobInstanceId }) }}
      </router-link>
      <router-link
        v-if="pipeline.traceId"
        class="pipeline-focus__link"
        :to="`/observability/trace?traceId=${pipeline.traceId}`"
      >
        {{ t('filePipelineObservability.relatedTrace') }}
      </router-link>
      <button
        type="button"
        class="pipeline-focus__link pipeline-focus__link--button"
        @click="emit('openTab', 'dispatches')"
      >
        {{ t('filePipelineObservability.tabDispatches') }}
      </button>
      <button
        type="button"
        class="pipeline-focus__link pipeline-focus__link--button"
        @click="emit('openTab', 'errors')"
      >
        {{ t('filePipelineObservability.tabErrors') }}
      </button>
    </div>
    <el-alert
      v-if="loadError"
      class="pipeline-stage-error"
      type="error"
      show-icon
      :closable="false"
      :title="t('filePipelineObservability.stageLoadError')"
    >
      <template #default>
        <el-button link type="primary" @click="emit('retry')">
          {{ t('common.retry') }}
        </el-button>
      </template>
    </el-alert>
    <div
      v-else
      v-loading="loading"
      class="pipeline-stages"
      :aria-label="t('filePipelineObservability.stageOverview')"
    >
      <button
        v-for="stage in stages"
        :key="stage.code"
        type="button"
        class="pipeline-stage"
        :class="[
          `pipeline-stage--${stage.tone}`,
          { 'pipeline-stage--selected': selectedCode === stage.code },
        ]"
        :aria-pressed="selectedCode === stage.code"
        @click="emit('stageClick', stage.code)"
      >
        <span class="pipeline-stage__index" :title="`#${stage.index}`">
          <component
            :is="resolveExecutionStepIcon('STAGE', stage.code)"
            :size="13"
            aria-hidden="true"
          />
        </span>
        <span class="pipeline-stage__body">
          <strong>{{ stage.label }}</strong>
          <span class="pipeline-stage__status">{{ stage.status }}</span>
          <span v-if="stage.error" class="pipeline-stage__error" :title="stage.error">
            {{ stage.error }}
          </span>
        </span>
      </button>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import SectionCard from '@/components/common/SectionCard.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import { resolveExecutionStepIcon, resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import type { ConsoleFilePipelineResponse } from '@/types/console-api'

  defineProps<{
    pipeline: ConsoleFilePipelineResponse
    stages: Array<{
      code: string
      index: number
      label: string
      status: string
      error: string
      tone: 'success' | 'danger' | 'active' | 'pending'
    }>
    selectedCode: string | null
    loading: boolean
    loadError: boolean
  }>()

  const emit = defineEmits<{
    stageClick: [code: string]
    openTab: [tab: 'dispatches' | 'errors']
    retry: []
  }>()
  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .pipeline-focus__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .pipeline-focus {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .pipeline-focus :deep(.el-card__header) {
    flex: 0 0 auto;
    padding: 12px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .pipeline-focus :deep(.el-card__body) {
    flex: 1 1 auto;
    min-height: 0;
    padding: 12px 14px;
    overflow-y: auto;
  }

  .pipeline-focus__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
    min-width: 0;
  }

  .pipeline-focus__type-inner {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .pipeline-focus__code {
    padding: 2px 7px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  /* 长作业编码和链接在窄列内换行，避免溢出卡片右侧被截断 */
  .pipeline-focus__links {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
    font-size: var(--font-size-xs);
  }

  .pipeline-focus__link {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
    color: var(--color-primary-text);
    font-weight: 500;
    text-decoration: none;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .pipeline-focus__link--button {
    border: 0;
    font-family: inherit;
    font-size: inherit;
    cursor: pointer;
  }

  .pipeline-focus__link:hover {
    background: color-mix(in srgb, var(--color-primary) 15%, transparent);
  }

  .pipeline-stages {
    display: grid;
    grid-template-columns: 1fr;
    gap: 4px;
  }

  .pipeline-stage {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    width: 100%;
    padding: 8px 8px;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    text-align: left;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .pipeline-stage:hover {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-light);
  }

  .pipeline-stage--selected {
    background: color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-subtle));
    border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-border-light));
  }

  .pipeline-stage:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .pipeline-stage__index {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }

  .pipeline-stage__body {
    display: grid;
    min-width: 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  .pipeline-stage__body strong {
    color: var(--color-text-primary);
  }

  .pipeline-stage__error {
    display: -webkit-box;
    overflow: hidden;
    color: var(--color-danger-text);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .pipeline-stage--success .pipeline-stage__index,
  .pipeline-stage--success .pipeline-stage__status {
    color: var(--color-success-text);
  }

  .pipeline-stage--success .pipeline-stage__index {
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
  }

  .pipeline-stage--active .pipeline-stage__index,
  .pipeline-stage--active .pipeline-stage__status {
    color: var(--color-primary-text);
  }

  .pipeline-stage--active .pipeline-stage__index {
    background: var(--color-bg-info);
  }

  .pipeline-stage--danger .pipeline-stage__index,
  .pipeline-stage--danger .pipeline-stage__status {
    color: var(--color-danger-text);
  }

  .pipeline-stage--danger .pipeline-stage__index {
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }

  .pipeline-stage--pending .pipeline-stage__status {
    color: var(--color-text-secondary);
  }
</style>
