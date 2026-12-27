import { safeParseJson } from '@/utils/safeJson'
import { fmtDatetime, fmtDuration } from '@/utils/datetime'
import { fmtNumber } from '@/utils/number'

export interface ReadableFieldItem {
  key: string
  labelKey?: string
  rawKey: string
  value: string
  mono?: boolean
  multiline?: boolean
  tone?: 'success' | 'danger' | 'warning'
  /** 存在时代表该字段收缩为摘要展示且不可展开，旁边直接提供一键复制原始文本 */
  copyValue?: string
}

/** 识别后端误把 Jackson JsonNode 当 JavaBean 序列化出的无意义元数据（如 array/bigDecimal/nodeType 等 22 个布尔字段） */
const JACKSON_NODE_META_KEYS = new Set([
  'array',
  'bigDecimal',
  'bigInteger',
  'binary',
  'boolean',
  'containerNode',
  'double',
  'empty',
  'float',
  'floatingPointNumber',
  'int',
  'integralNumber',
  'long',
  'missingNode',
  'nodeType',
  'null',
  'number',
  'object',
  'pojo',
  'short',
  'textual',
  'valueNode',
])

export function isJacksonNoiseObject(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value as Record<string, unknown>)
  if (keys.length < 5) return false
  let matched = 0
  for (const k of keys) {
    if (JACKSON_NODE_META_KEYS.has(k)) matched += 1
  }
  return matched >= 5 && matched / keys.length >= 0.65
}

const KNOWN_LABEL_KEYS: Record<string, string> = {
  jobDefinitionId: 'monitor.payloadField.jobDefinitionId',
  jobDefinitionVersion: 'monitor.payloadField.jobDefinitionVersion',
  jobInstanceId: 'monitor.payloadField.jobInstanceId',
  executionMode: 'monitor.payloadField.executionMode',
  watermarkField: 'monitor.payloadField.watermarkField',
  retryPolicy: 'monitor.payloadField.retryPolicy',
  retryMaxCount: 'monitor.payloadField.retryMaxCount',
  effectiveParams: 'monitor.payloadField.effectiveParams',
  effectiveParameters: 'monitor.payloadField.effectiveParams',
  dependencyResultSnapshot: 'monitor.payloadField.dependencyResultSnapshot',
  replayExecutionGuard: 'monitor.payloadField.replayExecutionGuard',
  templateCode: 'monitor.payloadField.templateCode',
  content: 'monitor.payloadField.content',
  runMode: 'monitor.payloadField.runMode',
  run_mode: 'monitor.payloadField.runMode',
  traceId: 'monitor.payloadField.traceId',
  bizDate: 'monitor.payloadField.bizDate',
  batchNo: 'monitor.payloadField.batchNo',
  triggerType: 'monitor.payloadField.triggerType',
  rootTriggerType: 'monitor.payloadField.triggerType',
  taskType: 'monitor.payloadField.taskType',
  jobType: 'monitor.payloadField.taskType',
  jobCode: 'monitor.payloadField.jobCode',
  queueCode: 'monitor.payloadField.queueCode',
  workerGroup: 'monitor.payloadField.workerGroup',
  operatorId: 'monitor.payloadField.operatorId',
  priority: 'monitor.payloadField.priority',
  dryRun: 'monitor.payloadField.dryRun',
  workflowRunId: 'monitor.payloadField.workflowRunId',
  nodeCode: 'monitor.payloadField.nodeCode',
  pipelineCode: 'monitor.payloadField.pipelineCode',
  systemPipelineCode: 'monitor.payloadField.pipelineCode',
  pipelineInstanceId: 'monitor.payloadField.pipelineInstanceId',
  fileId: 'monitor.payloadField.fileId',
  fileName: 'monitor.payloadField.fileName',
  filePath: 'monitor.payloadField.filePath',
  outputFile: 'monitor.payloadField.outputFile',
  shardCount: 'monitor.payloadField.totalPartitions',
  totalPartitions: 'monitor.payloadField.totalPartitions',
  expectedPartitions: 'monitor.payloadField.totalPartitions',
  successPartitions: 'monitor.payloadField.successPartitions',
  failedPartitions: 'monitor.payloadField.failedPartitions',
  processedRows: 'monitor.payloadField.processedRows',
  rowsProcessed: 'monitor.payloadField.processedRows',
  processedCount: 'monitor.payloadField.processedRows',
  totalRows: 'monitor.payloadField.totalRows',
  totalCount: 'monitor.payloadField.totalRows',
  successRows: 'monitor.payloadField.successRows',
  successCount: 'monitor.payloadField.successRows',
  failedRows: 'monitor.payloadField.failedRows',
  failedCount: 'monitor.payloadField.failedRows',
  skippedRows: 'monitor.payloadField.skippedRows',
  skippedCount: 'monitor.payloadField.skippedRows',
  checkpointRows: 'monitor.payloadField.checkpoint',
  checkpoint: 'monitor.payloadField.checkpoint',
  percent: 'monitor.payloadField.percent',
  progress: 'monitor.payloadField.percent',
  progressPercent: 'monitor.payloadField.percent',
  percentage: 'monitor.payloadField.percent',
  stage: 'monitor.payloadField.stage',
  currentStage: 'monitor.payloadField.stage',
  stageCode: 'monitor.payloadField.stage',
  phase: 'monitor.payloadField.stage',
  currentStep: 'monitor.payloadField.stage',
  status: 'monitor.payloadField.status',
  state: 'monitor.payloadField.status',
  instanceStatus: 'monitor.payloadField.status',
  message: 'monitor.payloadField.message',
  msg: 'monitor.payloadField.message',
  summary: 'monitor.payloadField.message',
  reason: 'monitor.payloadField.reason',
  lastTaskId: 'monitor.payloadField.lastTaskId',
  lastErrorCode: 'monitor.payloadField.errorCode',
  errorCode: 'monitor.payloadField.errorCode',
  lastErrorMessage: 'monitor.payloadField.errorMessage',
  errorMessage: 'monitor.payloadField.errorMessage',
  updatedAt: 'monitor.payloadField.updatedAt',
  lastHeartbeatAt: 'monitor.payloadField.lastHeartbeatAt',
  startedAt: 'monitor.payloadField.startedAt',
  finishedAt: 'monitor.payloadField.finishedAt',
  durationMs: 'monitor.payloadField.duration',
  timeoutSeconds: 'monitor.payloadField.timeoutSeconds',
  sql: 'monitor.payloadField.sql',
  targetInstanceNo: 'monitor.payloadField.targetInstanceNo',
}

/** 后端内部编排元信息，业务用户无需查看 */
const INTERNAL_NOISE_KEYS = new Set([
  'priorityOrder',
  'paramSchema',
  'requestParams',
  'defaultParams',
])
/** 允许直接展开子字段的轻量策略/扩展对象 */
const NESTED_UNWRAP_KEYS = new Set(['executionPolicy', 'runtimeParams', 'params', 'extra'])
/** 始终收缩为“共 N 项”且不可展开、仅在旁侧提供复制按钮的重型参数对象 */
const COMPACT_COPY_ONLY_KEYS = new Set([
  'effectiveParams',
  'effectiveParameters',
  'dependencyResultSnapshot',
  'replayExecutionGuard',
])
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/
const TIME_KEYS = new Set(['updatedAt', 'lastHeartbeatAt', 'startedAt', 'finishedAt', 'createdAt'])
const PERCENT_KEYS = new Set(['percent', 'progress', 'progressPercent', 'percentage'])
const DANGER_KEYS = new Set(['lastErrorCode', 'errorCode', 'lastErrorMessage', 'errorMessage'])
const SUCCESS_COUNT_KEYS = new Set(['successPartitions', 'successRows', 'successCount'])
const FAILED_COUNT_KEYS = new Set(['failedPartitions', 'failedRows', 'failedCount'])
const MONO_KEYS = new Set([
  'bizDate',
  'batchNo',
  'jobCode',
  'traceId',
  'templateCode',
  'queueCode',
  'workerGroup',
  'nodeCode',
  'pipelineCode',
  'systemPipelineCode',
  'filePath',
  'outputFile',
  'lastErrorCode',
  'errorCode',
  'targetInstanceNo',
])

export function parseStructuredObject(raw: unknown): Record<string, unknown> | null {
  if (raw == null || raw === '') return null
  const parsed = typeof raw === 'string' ? safeParseJson(raw) : raw
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  if (isJacksonNoiseObject(parsed)) return null
  return parsed as Record<string, unknown>
}

function formatFieldValue(
  key: string,
  val: unknown,
  opts: {
    yesLabel: string
    noLabel: string
    resolveEnum?: (group: string, raw: string) => string
  },
): { value: string; mono?: boolean; multiline?: boolean; tone?: ReadableFieldItem['tone'] } | null {
  if (val == null || val === '') return null
  if (typeof val === 'boolean') {
    return { value: val ? opts.yesLabel : opts.noLabel }
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null
    if (key === 'durationMs') return { value: fmtDuration(val), mono: true }
    if (key === 'timeoutSeconds') return { value: fmtDuration(val * 1000), mono: true }
    if (
      key === 'lastTaskId' ||
      key === 'workflowRunId' ||
      key === 'pipelineInstanceId' ||
      key === 'fileId' ||
      key === 'jobDefinitionId' ||
      key === 'jobInstanceId'
    ) {
      return { value: `#${val}`, mono: true }
    }
    if (key === 'jobDefinitionVersion') {
      return { value: `v${val}`, mono: true }
    }
    if (PERCENT_KEYS.has(key)) {
      const pct = val <= 1 && val > 0 ? Math.round(val * 1000) / 10 : Math.round(val * 10) / 10
      return { value: `${pct}%`, mono: true }
    }
    const tone =
      FAILED_COUNT_KEYS.has(key) && val > 0
        ? 'danger'
        : SUCCESS_COUNT_KEYS.has(key) && val > 0
          ? 'success'
          : undefined
    return { value: fmtNumber(val), mono: true, tone }
  }
  if (typeof val === 'string') {
    const trimmed = val.trim()
    if (!trimmed) return null
    if (key === 'sql') return { value: trimmed, mono: true, multiline: true }
    if (TIME_KEYS.has(key) || ISO_DATE_RE.test(trimmed)) {
      return { value: fmtDatetime(trimmed), mono: true }
    }
    if ((key === 'triggerType' || key === 'rootTriggerType') && opts.resolveEnum) {
      return { value: opts.resolveEnum('triggerType', trimmed) }
    }
    if ((key === 'status' || key === 'state' || key === 'instanceStatus') && opts.resolveEnum) {
      return { value: opts.resolveEnum('instanceStatus', trimmed) }
    }
    return {
      value: trimmed,
      mono: MONO_KEYS.has(key),
      tone: DANGER_KEYS.has(key) ? 'danger' : undefined,
    }
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return null
    const simple = val.every(
      (item) => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    )
    if (simple) return { value: val.map((item) => String(item)).join('、') }
    return { value: `${val.length}` }
  }
  if (typeof val === 'object') {
    if (isJacksonNoiseObject(val)) return null
    const entries = Object.entries(val as Record<string, unknown>).filter(
      ([, v]) => v != null && v !== '',
    )
    if (entries.length === 0) return null
    return {
      value: entries.map(([k, v]) => `${k}: ${String(v)}`).join(' · '),
    }
  }
  return null
}

/** 将作业参数、结果或心跳快照展开为面向业务用户的可读字段列表 */
export function extractHumanReadableFields(
  raw: unknown,
  opts: {
    yesLabel: string
    noLabel: string
    countLabel?: (count: number) => string
    resolveEnum?: (group: string, raw: string) => string
  },
): ReadableFieldItem[] {
  const obj = parseStructuredObject(raw)
  if (!obj) return []

  const items: ReadableFieldItem[] = []
  const seen = new Set<string>()
  const formatCount = opts.countLabel ?? ((n: number) => `${n}`)

  const visit = (record: Record<string, unknown>) => {
    for (const [key, val] of Object.entries(record)) {
      if (val == null || val === '') continue
      if (INTERNAL_NOISE_KEYS.has(key)) continue
      if (COMPACT_COPY_ONLY_KEYS.has(key) && typeof val === 'object') {
        if (isJacksonNoiseObject(val)) continue
        const entryCount = Array.isArray(val)
          ? val.length
          : Object.keys(val as Record<string, unknown>).length
        if (entryCount === 0) continue
        if (seen.has(key)) continue
        seen.add(key)
        items.push({
          key,
          rawKey: key,
          labelKey: KNOWN_LABEL_KEYS[key],
          value: formatCount(entryCount),
          copyValue: JSON.stringify(val, null, 2),
        })
        continue
      }
      if (NESTED_UNWRAP_KEYS.has(key) && typeof val === 'object' && !Array.isArray(val)) {
        if (!isJacksonNoiseObject(val)) {
          visit(val as Record<string, unknown>)
        }
        continue
      }
      if (seen.has(key)) continue
      const formatted = formatFieldValue(key, val, opts)
      if (!formatted) continue
      seen.add(key)
      items.push({
        key,
        rawKey: key,
        labelKey: KNOWN_LABEL_KEYS[key],
        ...formatted,
      })
    }
  }

  visit(obj)
  return items
}
