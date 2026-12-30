<template>
  <span class="cell-inline-pair">
    <span>{{ triggerLabel }}</span>
    <router-link
      v-if="provenance.workflowRunId"
      class="cell-link cell-inline-pair__sub mono"
      :to="parentWorkflowLink"
      @click.stop
    >
      · WF#{{ provenance.workflowRunId }}
    </router-link>
    <router-link
      v-else-if="provenance.origin === 'workflow' && row.traceId"
      class="cell-link cell-inline-pair__sub"
      :to="{ path: '/monitor/workflow-runs', query: { traceId: row.traceId } }"
      @click.stop
    >
      · {{ t('jobInstanceList.originWorkflowNode') }}
    </router-link>
    <span v-else-if="provenance.origin === 'workflow'" class="cell-inline-pair__sub">
      · {{ t('jobInstanceList.originWorkflowNode') }}
    </span>
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import { jobInstanceTriggerSource } from '@/utils/jobInstanceTrigger'
  import {
    buildParentWorkflowRunLocation,
    extractJobInstanceWorkflowProvenance,
  } from '../jobInstanceProvenance'

  const props = defineProps<{
    row: ConsoleJobInstanceResponse
  }>()

  const { t, te } = useI18n({ useScope: 'global' })

  const triggerLabel = computed(() => {
    const value = jobInstanceTriggerSource(props.row)
    if (!value) return '—'
    const key = `enum.triggerType.${value}`
    return te(key) ? t(key) : value
  })

  const provenance = computed(() => extractJobInstanceWorkflowProvenance(props.row))

  const parentWorkflowLink = computed(() => {
    if (!provenance.value.workflowRunId) return '/monitor/workflow-runs'
    return buildParentWorkflowRunLocation(provenance.value.workflowRunId, provenance.value.nodeCode)
  })
</script>
