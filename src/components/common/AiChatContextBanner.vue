<template>
  <div v-if="reference || sourcePath" class="ai-chat-context">
    <div class="ai-chat-context__bar">
      <div class="ai-chat-context__info">
        <Link2 :size="14" class="ai-chat-context__icon" aria-hidden="true" />
        <span class="ai-chat-context__label">
          {{
            reference
              ? t('aiPanel.referencedObject', { label: reference.label })
              : t('aiPanel.handoffSource', { page: sourceLabel || sourcePath })
          }}
        </span>
      </div>
      <div class="ai-chat-context__actions">
        <el-button
          v-if="targetRoute"
          size="small"
          text
          type="primary"
          :icon="ArrowUpRight"
          @click="emit('navigate', targetRoute)"
        >
          {{ t('aiPanel.openTargetObject') }}
        </el-button>
        <el-button
          v-if="sourcePath && sourcePath !== targetRoute"
          size="small"
          text
          :icon="ArrowLeft"
          @click="emit('navigate', sourcePath)"
        >
          {{ t('aiPanel.backToSourcePage') }}
        </el-button>
        <el-button size="small" text @click="emit('clear')">
          {{ t('common.close') }}
        </el-button>
      </div>
    </div>

    <AiWorkflowDiagnosisCard
      v-if="workflowDiagnosis"
      :diagnosis="workflowDiagnosis"
      :loading="workflowLoading"
      @navigate="(to) => emit('navigate', to)"
      @prompt="(prompt) => emit('prompt', prompt)"
      @refresh="refreshWorkflow"
    />

    <AiJobDiagnosisCard
      v-else-if="jobDiagnosis"
      :diagnosis="jobDiagnosis"
      :loading="jobLoading"
      @navigate="(to) => emit('navigate', to)"
      @prompt="(prompt) => emit('prompt', prompt)"
      @refresh="refreshJob"
    />

    <AiOpsCapacityCard
      v-else-if="opsDiagnosis"
      :diagnosis="opsDiagnosis"
      :loading="opsLoading"
      @navigate="(to) => emit('navigate', to)"
      @prompt="(prompt) => emit('prompt', prompt)"
      @select-run="(runId) => emit('select-run', runId)"
      @refresh="refreshOps"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowLeft, ArrowUpRight, Link2 } from '@lucide/vue'
  import AiWorkflowDiagnosisCard from '@/components/common/AiWorkflowDiagnosisCard.vue'
  import AiJobDiagnosisCard from '@/components/common/AiJobDiagnosisCard.vue'
  import AiOpsCapacityCard from '@/components/common/AiOpsCapacityCard.vue'
  import { useAiWorkflowDiagnosis } from '@/composables/useAiWorkflowDiagnosis'
  import { useAiJobDiagnosis } from '@/composables/useAiJobDiagnosis'
  import { useAiOpsCapacityDiagnosis } from '@/composables/useAiOpsCapacityDiagnosis'
  import { useTenantStore } from '@/stores/tenant'
  import { resolveAiReferenceRoute, type AiObjectReference } from '@/stores/aiAssistant'
  import type { DiagnosisNextAction, WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'

  const props = defineProps<{
    reference: AiObjectReference | null
    sourcePath?: string
    sourceLabel?: string
  }>()

  const emit = defineEmits<{
    navigate: [to: string]
    prompt: [value: string]
    'select-run': [runId: number]
    'diagnosis-change': [
      payload: {
        workflowDiagnosis: WorkflowRunDiagnosis | null
        nextActions: DiagnosisNextAction[] | null
      },
    ]
    clear: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const tenantIdRef = computed(() => tenant.tenantId ?? '')
  const mobileRef = computed(() => false)

  const targetRoute = computed(() => resolveAiReferenceRoute(props.reference, false))

  const workflowRunId = computed(() => {
    if (props.reference?.objectType !== 'WORKFLOW_RUN') return undefined
    const parsed = Number(props.reference.objectId)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
  })

  const jobInstanceId = computed(() => {
    if (props.reference?.objectType !== 'JOB_INSTANCE') return undefined
    const parsed = Number(props.reference.objectId)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
  })

  const {
    loading: workflowLoading,
    diagnosis: workflowDiagnosis,
    refresh: refreshWorkflow,
  } = useAiWorkflowDiagnosis(
    workflowRunId,
    tenantIdRef,
    computed(() => Boolean(workflowRunId.value)),
    mobileRef,
  )

  const {
    loading: jobLoading,
    diagnosis: jobDiagnosis,
    refresh: refreshJob,
  } = useAiJobDiagnosis(
    jobInstanceId,
    tenantIdRef,
    computed(() => Boolean(jobInstanceId.value)),
    mobileRef,
  )

  const opsEnabled = computed(
    () =>
      !workflowRunId.value && !jobInstanceId.value && props.reference?.pageType === 'ops-summary',
  )

  const {
    loading: opsLoading,
    diagnosis: opsDiagnosis,
    refresh: refreshOps,
  } = useAiOpsCapacityDiagnosis(tenantIdRef, opsEnabled, mobileRef)

  watch(
    [workflowDiagnosis, jobDiagnosis, opsDiagnosis],
    () => {
      const nextActions =
        workflowDiagnosis.value?.nextActions ??
        jobDiagnosis.value?.nextActions ??
        opsDiagnosis.value?.nextActions ??
        null
      emit('diagnosis-change', {
        workflowDiagnosis: workflowDiagnosis.value,
        nextActions,
      })
    },
    { immediate: true },
  )
</script>

<style scoped>
  .ai-chat-context {
    display: grid;
    gap: 10px;
    padding: 10px 16px 0;
  }

  .ai-chat-context__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 12px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    background: var(--surface-recessed);
    font-size: var(--font-size-xs);
  }

  .ai-chat-context__info {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--color-text-secondary);
  }

  .ai-chat-context__icon {
    flex: none;
    color: var(--color-primary-text);
  }

  .ai-chat-context__label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }

  .ai-chat-context__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }
</style>
