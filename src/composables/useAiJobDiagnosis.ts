import { computed, ref, watch, type Ref } from 'vue'
import { instanceApi } from '@/api/instance'
import type {
  ConsoleJobInstanceResponse,
  ConsoleJobStepInstanceResponse,
} from '@/types/console-api'
import { buildJobInstanceDiagnosis, type JobInstanceDiagnosis } from '@/utils/aiJobDiagnosis'

/**
 * 为作业实例详情页（桌面 `/monitor/job-instances/:id` 与移动 `/m/jobs/:id`）
 * 读取已授权的作业详情与步骤/分片明细，输出 P1 故障诊断与耗时/重试对比视图。
 */
export function useAiJobDiagnosis(
  jobId: Ref<number | undefined>,
  tenantId: Ref<string>,
  enabled: Ref<boolean>,
  mobile: Ref<boolean>,
) {
  const loading = ref(false)
  const instance = ref<ConsoleJobInstanceResponse | null>(null)
  const steps = ref<ConsoleJobStepInstanceResponse[]>([])
  const collectedAt = ref('')
  let seq = 0

  function reset() {
    ++seq
    loading.value = false
    instance.value = null
    steps.value = []
    collectedAt.value = ''
  }

  async function load() {
    const id = jobId.value
    const tenant = tenantId.value
    if (!enabled.value || !id || !tenant) {
      reset()
      return
    }
    const current = ++seq
    loading.value = true
    try {
      const [detailRes, stepsRes] = await Promise.allSettled([
        instanceApi.detail(id, tenant),
        instanceApi.partitions(id, tenant),
      ])
      if (current !== seq) return
      if (detailRes.status === 'fulfilled' && detailRes.value) {
        instance.value = detailRes.value
        steps.value = stepsRes.status === 'fulfilled' ? (stepsRes.value ?? []) : []
        collectedAt.value = new Date().toISOString()
      } else {
        instance.value = null
        steps.value = []
      }
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch(
    () => [jobId.value, tenantId.value, enabled.value] as const,
    ([id, tenant, active]) => {
      if (!active || !id || !tenant) {
        reset()
        return
      }
      void load()
    },
    { immediate: true },
  )

  const diagnosis = computed<JobInstanceDiagnosis | null>(() => {
    if (!instance.value) return null
    return buildJobInstanceDiagnosis(instance.value, steps.value, {
      mobile: mobile.value,
      collectedAt: collectedAt.value,
    })
  })

  return { loading, diagnosis, refresh: load, reset }
}
