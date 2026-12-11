import { computed, type Ref } from 'vue'
import { useAiWorkflowDiagnosis } from '@/composables/useAiWorkflowDiagnosis'
import { useAiJobDiagnosis } from '@/composables/useAiJobDiagnosis'
import { useAiOpsCapacityDiagnosis } from '@/composables/useAiOpsCapacityDiagnosis'
import { useTenantStore } from '@/stores/tenant'
import type { AiObjectReference } from '@/stores/aiAssistant'
import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

export type LinkedDiagnosisTone = 'danger' | 'warn' | 'ok'

/**
 * 为 AI 助手当前引用的系统对象加载对应的实态诊断卡数据（工作流运行 / 作业实例 / 今日容量）。
 * 单点调用以避免顶栏状态条与滚动区内诊断卡重复发起查询。
 */
export function useAiLinkedDiagnosis(reference: Ref<AiObjectReference | null>) {
  const tenant = useTenantStore()
  const tenantIdRef = computed(() => tenant.tenantId ?? '')
  const mobileRef = computed(() => false)

  const workflowRunId = computed(() => {
    if (reference.value?.objectType !== 'WORKFLOW_RUN') return undefined
    const parsed = Number(reference.value.objectId)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
  })

  const jobInstanceId = computed(() => {
    if (reference.value?.objectType !== 'JOB_INSTANCE') return undefined
    const parsed = Number(reference.value.objectId)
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
      !workflowRunId.value && !jobInstanceId.value && reference.value?.pageType === 'ops-summary',
  )

  const {
    loading: opsLoading,
    diagnosis: opsDiagnosis,
    refresh: refreshOps,
  } = useAiOpsCapacityDiagnosis(tenantIdRef, opsEnabled, mobileRef)

  const hasDiagnosis = computed(() =>
    Boolean(workflowDiagnosis.value || jobDiagnosis.value || opsDiagnosis.value),
  )

  const diagnosisTone = computed<LinkedDiagnosisTone>(() => {
    if (workflowDiagnosis.value) {
      const cat = workflowDiagnosis.value.primaryCategory
      if (cat === 'NODE_FAILED') return 'danger'
      if (cat === 'COMPLETED' || cat === 'RUNNING_NORMAL') return 'ok'
      return 'warn'
    }
    if (jobDiagnosis.value) {
      const cat = jobDiagnosis.value.primaryCategory
      if (cat === 'STEP_FAILED') return 'danger'
      if (cat === 'SLA_BREACHED' || cat === 'RETRYING' || cat === 'WAITING_OR_QUEUED') return 'warn'
      return 'ok'
    }
    if (opsDiagnosis.value) {
      const cat = opsDiagnosis.value.primaryCategory
      if (cat === 'FAILURE_SPIKE') return 'danger'
      if (cat === 'HEALTHY') return 'ok'
      return 'warn'
    }
    return 'ok'
  })

  const nextActions = computed<DiagnosisNextAction[] | null>(
    () =>
      workflowDiagnosis.value?.nextActions ??
      jobDiagnosis.value?.nextActions ??
      opsDiagnosis.value?.nextActions ??
      null,
  )

  return {
    workflowDiagnosis,
    workflowLoading,
    refreshWorkflow,
    jobDiagnosis,
    jobLoading,
    refreshJob,
    opsDiagnosis,
    opsLoading,
    refreshOps,
    hasDiagnosis,
    diagnosisTone,
    nextActions,
  }
}
