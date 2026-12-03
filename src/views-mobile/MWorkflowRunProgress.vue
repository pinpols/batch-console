<template>
  <MPullRefresh :on-refresh="refresh">
    <div class="m-page">
      <WorkflowExecutionPanel v-if="validRunId" ref="panel" :run-id="runId" />
      <div v-else class="m-empty">{{ t('mobile.workflowViewer.invalidId') }}</div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import WorkflowExecutionPanel from '@/components/workflow/WorkflowExecutionPanel.vue'

  const { t } = useI18n()
  const route = useRoute()
  const runId = computed(() => Number(route.params.id))
  const validRunId = computed(() => Number.isSafeInteger(runId.value) && runId.value > 0)
  const panel = ref<InstanceType<typeof WorkflowExecutionPanel> | null>(null)
  async function refresh() {
    await panel.value?.refresh()
  }
</script>
