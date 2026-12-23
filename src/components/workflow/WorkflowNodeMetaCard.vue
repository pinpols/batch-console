<template>
  <div v-if="node" class="wf-node-meta-card">
    <div class="wf-node-meta-card__head">
      <div class="wf-node-meta-card__title-wrap">
        <span class="wf-node-meta-card__title">
          {{
            node.nodeName && node.nodeName !== node.nodeCode
              ? `${node.nodeName} · ${node.nodeCode}`
              : node.nodeCode
          }}
        </span>
        <el-tag size="small" effect="plain">{{ node.nodeType || 'JOB' }}</el-tag>
      </div>
      <el-button
        text
        circle
        size="small"
        :icon="X"
        :aria-label="t('common.close')"
        @click="emit('close')"
      />
    </div>
    <el-descriptions :column="2" border size="small">
      <el-descriptions-item :label="t('workflowMermaidViewer.fldNodeCode')">
        <code>{{ node.nodeCode }}</code>
      </el-descriptions-item>
      <el-descriptions-item
        v-if="node.relatedJobCode"
        :label="t('workflowMermaidViewer.fldRelatedJob')"
      >
        <el-link type="primary" underline="never" @click="emit('openJob', node.relatedJobCode)">
          {{ node.relatedJobCode }}
        </el-link>
      </el-descriptions-item>
      <el-descriptions-item
        v-if="node.workerGroup"
        :label="t('workflowMermaidViewer.fldWorkerGroup')"
      >
        {{ node.workerGroup }}
      </el-descriptions-item>
      <el-descriptions-item
        v-if="node.retryPolicy"
        :label="t('workflowMermaidViewer.fldRetryPolicy')"
      >
        {{ node.retryPolicy }}
        <span v-if="node.retryMaxCount != null" class="wf-node-meta-card__mute">
          × {{ node.retryMaxCount }}
        </span>
      </el-descriptions-item>
    </el-descriptions>
    <div v-if="crossDayInfo.lines.length > 0" class="wf-node-meta-card__cross-day">
      <span v-for="(line, idx) in crossDayInfo.lines" :key="idx">{{ line }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { X } from '@lucide/vue'
  import { describeCrossDayDeps } from '@/utils/crossDayMermaid'
  import type { WorkflowDefinitionDetailResponse } from '@/types/console-api'

  type WorkflowNodeMeta = NonNullable<WorkflowDefinitionDetailResponse['nodes']>[number]

  const props = defineProps<{
    node: WorkflowNodeMeta | null
  }>()

  const emit = defineEmits<{
    close: []
    openJob: [jobCode: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const crossDayInfo = computed(() =>
    props.node
      ? describeCrossDayDeps(props.node)
      : { count: 0, timeoutSeconds: null, lines: [] as string[] },
  )
</script>

<style scoped>
  .wf-node-meta-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
  }

  .wf-node-meta-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .wf-node-meta-card__title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .wf-node-meta-card__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wf-node-meta-card__mute {
    margin-left: 4px;
    color: var(--color-text-tertiary);
  }

  .wf-node-meta-card__cross-day {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: var(--font-size-xs);
    color: var(--color-warning-text);
  }
</style>
