<template>
  <el-tooltip
    v-if="managedSingleJobId != null"
    :content="t('monitor.runManagedSingleJobHint')"
    placement="bottom"
    :trigger-keys="[]"
  >
    <el-tag size="small" type="info" effect="plain">
      {{ t('monitor.runManagedSingleJobBadge') }}
    </el-tag>
  </el-tooltip>
  <el-tag v-else-if="definition" size="small" effect="plain">
    {{ t('monitor.runUserWorkflowBadge') }}
  </el-tag>
  <router-link
    v-if="managedSingleJobId != null"
    class="cell-link"
    :to="`/jobs/definitions/${managedSingleJobId}`"
  >
    {{ t('monitor.openManagedJobDefinition', { id: managedSingleJobId }) }}
  </router-link>
  <router-link
    v-if="run?.relatedJobInstanceId"
    class="cell-link"
    :to="{
      path: `/monitor/job-instances/${run.relatedJobInstanceId}`,
      query: { fromWorkflowRunId: String(run.id) },
    }"
  >
    {{ t('monitor.openRelatedJobWithId', { id: run.relatedJobInstanceId }) }}
  </router-link>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type {
    ConsoleWorkflowRunResponse,
    WorkflowDefinitionDetailResponse,
  } from '@/types/console-api'

  const props = defineProps<{
    run: ConsoleWorkflowRunResponse | null
    definition: WorkflowDefinitionDetailResponse | null
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const managedSingleJobId = computed<number | null>(
    () => props.definition?.singleJobDefinitionId ?? null,
  )
</script>
