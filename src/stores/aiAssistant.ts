import { ref } from 'vue'

export interface AiObjectReference {
  pageType?: string
  objectType: 'WORKFLOW_RUN' | 'JOB_INSTANCE' | 'DEAD_LETTER'
  objectId: string
  label: string
  prompt?: string
}

const requestSeq = ref(0)
const activeReference = ref<AiObjectReference | null>(null)

function openWithReference(reference: AiObjectReference) {
  activeReference.value = { ...reference }
  requestSeq.value += 1
}

function clearReference() {
  activeReference.value = null
}

/**
 * 控制台站内「一键引用对象发给 AI 排查」的纯内存协同状态：
 * - 不持久化到 localStorage，切租户或手动移除时立即清空；
 * - 仅传递白名单对象类型与主键 ID，绝不抓取 DOM 或完整日志正文。
 */
export function useAiAssistantStore() {
  return {
    get requestSeq() {
      return requestSeq.value
    },
    get activeReference() {
      return activeReference.value
    },
    openWithReference,
    clearReference,
  }
}
