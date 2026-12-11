import { computed, ref, watch, type Ref } from 'vue'
import { getWorkflowExecutionProgress, type WorkflowExecutionProgress } from '@/api/workflowRuns'
import {
  listCalendarDependencyWaits,
  listJobDependencyWaits,
  type CalendarDependencyWait,
  type JobDependencyWait,
} from '@/api/dependencyWaits'
import { buildWorkflowRunDiagnosis, type WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'

/**
 * 为工作流运行详情页（桌面 `/monitor/workflow-runs/:id` 与移动 `/m/workflow/run/:id`）
 * 读取后端已授权的实时执行快照与依赖等待记录，生成零幻觉诊断视图。
 */
export function useAiWorkflowDiagnosis(
  runId: Ref<number | undefined>,
  tenantId: Ref<string>,
  enabled: Ref<boolean>,
  mobile: Ref<boolean>,
) {
  const loading = ref(false)
  const loadFailed = ref(false)
  const progress = ref<WorkflowExecutionProgress | null>(null)
  const jobWaits = ref<JobDependencyWait[]>([])
  const calendarWaits = ref<CalendarDependencyWait[]>([])
  let seq = 0

  function reset() {
    ++seq
    loading.value = false
    loadFailed.value = false
    progress.value = null
    jobWaits.value = []
    calendarWaits.value = []
  }

  async function load() {
    const id = runId.value
    const tenant = tenantId.value
    if (!enabled.value || !id || !tenant) {
      reset()
      return
    }
    const current = ++seq
    loading.value = true
    loadFailed.value = false
    try {
      const [progressRes, jobWaitRes, calWaitRes] = await Promise.allSettled([
        getWorkflowExecutionProgress(id, tenant),
        listJobDependencyWaits({ tenantId: tenant, waitStatus: 'WAITING', limit: 20 }),
        listCalendarDependencyWaits({ tenantId: tenant, waitStatus: 'WAITING', limit: 20 }),
      ])
      if (current !== seq) return
      if (progressRes.status === 'fulfilled' && progressRes.value) {
        progress.value = progressRes.value
        jobWaits.value = jobWaitRes.status === 'fulfilled' ? (jobWaitRes.value ?? []) : []
        calendarWaits.value = calWaitRes.status === 'fulfilled' ? (calWaitRes.value ?? []) : []
      } else {
        progress.value = null
        loadFailed.value = true
      }
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch(
    () => [runId.value, tenantId.value, enabled.value] as const,
    ([id, tenant, active]) => {
      if (!active || !id || !tenant) {
        reset()
        return
      }
      void load()
    },
    { immediate: true },
  )

  const diagnosis = computed<WorkflowRunDiagnosis | null>(() => {
    if (!progress.value) return null
    return buildWorkflowRunDiagnosis(progress.value, jobWaits.value, calendarWaits.value, {
      mobile: mobile.value,
    })
  })

  return {
    loading,
    loadFailed,
    diagnosis,
    refresh: load,
    reset,
  }
}
