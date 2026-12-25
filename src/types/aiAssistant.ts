export type AiReferenceObjectType =
  | 'WORKFLOW_RUN'
  | 'JOB_INSTANCE'
  | 'DEAD_LETTER'
  | 'ALERT'
  | 'FILE'
  | 'OUTBOX'
  | 'JOB_DEFINITION'
  | 'APPROVAL'
  | 'WORKER'
  | 'QUEUE'
  | 'FILE_TEMPLATE'

/** 后端 ConsoleAiObjectContextResolver 白名单支持的对象类型。 */
export function isServerObjectContextType(
  type: AiReferenceObjectType | undefined,
): type is 'WORKFLOW_RUN' | 'JOB_INSTANCE' | 'DEAD_LETTER' {
  return type === 'WORKFLOW_RUN' || type === 'JOB_INSTANCE' || type === 'DEAD_LETTER'
}

export type AiAvailabilityState = 'available' | 'disabled' | 'quota_exhausted' | 'rate_limited'

export interface AiObjectReference {
  pageType?: string
  objectType?: AiReferenceObjectType
  objectId?: string
  label: string
  /** 来自划词或右键区域的引用文本，展示在输入框上方引用胶囊中，不直接污染编辑区 */
  quote?: string
  prompt?: string
  targetRoute?: string
  sourcePath?: string
}

export interface AiFullPageHandoff {
  sessionId?: string | null
  prompt?: string
  reference?: AiObjectReference | null
  sourcePath?: string
  sourceLabel?: string
  /** 抽屉已有活跃消息流或正在生成时保持共享会话流不中断，跳过整页重置与重复拉取 */
  preserveLiveStream?: boolean
}
