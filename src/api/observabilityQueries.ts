import { fetchAllPageItems } from '@/api/adapters'
import { get, post } from '@/api/client'
import type { PageResponse } from '@/types'
import type { operations } from '@/types/api.generated'
import type {
  ConsoleAuditLogResponse,
  ConsoleDeadLetterTaskResponse,
  ConsoleAlertEventResponse,
  ConsoleFilePipelineResponse,
  ConsoleFileRecordResponse,
  ConsoleJobExecutionLogResponse,
  ConsoleJobInstanceResponse,
  ConsoleOperationAuditResponse,
  DeadLetterReplayRequest,
  ConsoleOutboxDeliveryLogResponse,
  ConsoleOutboxEventResponse,
  ConsoleOutboxRetryLogResponse,
  ConsoleRetryScheduleResponse,
  ConsoleWorkflowNodeRunResponse,
  ConsoleWorkflowRunResponse,
  ConsoleTraceTimelineItem,
  ConsoleTraceSnapshotResponse,
  AiAuditLogResponse,
} from '@/types/console-api'

type AuditQuery = NonNullable<operations['queryAuditLogs']['parameters']['query']>
export type AuditQueryFilters = Omit<AuditQuery, 'tenantId' | 'pageNo' | 'pageSize' | 'fileId'> & {
  fileId?: string | number
}

export interface ExecutionLogFilters {
  traceId?: string
  operationType?: string
  operationResult?: string
}

export type { ConsoleOutboxEventResponse }

export interface OutboxEventFilters {
  /** 精确匹配事件 ID */
  eventId?: number | string
  /** 单值发布状态 */
  publishStatus?: string
  /** 逗号分隔多状态服务端过滤（如 FAILED,GIVE_UP） */
  publishStatuses?: string
  /** 精确匹配 */
  eventType?: string
  /** 精确匹配 */
  eventKey?: string
  /** 精确匹配 */
  aggregateType?: string
  /** 精确匹配聚合 ID */
  aggregateId?: number | string
  /** 精确匹配 */
  traceId?: string
  /** 关键字检索（事件 ID / 类型 / Key / Trace ID / 聚合信息） */
  keyword?: string
  /** 是否存在重试日志：false 仅查无重试记录事件，true 仅查有重试日志事件 */
  hasRetryRecord?: boolean
}

export interface OutboxRetryFilters {
  /** 精确匹配事件 ID */
  outboxEventId?: number | string
  /** 精确匹配 */
  eventType?: string
  /** 精确匹配 */
  eventKey?: string
  /** 精确匹配链路 ID */
  traceId?: string
  /** 服务端关键字子串搜索（eventType / eventKey / traceId / outboxEventId） */
  keyword?: string
  /** 精确匹配 */
  retryStatus?: string
  /** 逗号分隔多状态服务端过滤（BE-IA-1228-01） */
  retryStatuses?: string
}

export interface OutboxDeliveryFilters {
  /** 精确匹配事件 ID */
  outboxEventId?: number | string
  /** 精确匹配 */
  eventType?: string
  /** 精确匹配 */
  eventKey?: string
  /** 精确匹配 */
  deliveryStatus?: string
  /** 逗号分隔多状态服务端过滤（BE-IA-1228-01） */
  deliveryStatuses?: string
  /** 模糊匹配 */
  targetTopic?: string
  /** 精确匹配 */
  traceId?: string
  /** 服务端关键字子串搜索（eventType / eventKey / traceId / targetTopic / outboxEventId） */
  keyword?: string
}

export interface AiAuditFilters {
  traceId?: string
  operatorId?: string
  promptCategory?: string
}

export type TraceSnapshotResponse = ConsoleTraceSnapshotResponse

export function queryTraceSnapshot(
  tenantId: string,
  traceId: string,
): Promise<TraceSnapshotResponse> {
  return get<TraceSnapshotResponse>('/api/console/queries/trace-snapshot', {
    tenantId,
    traceId,
  })
}

/**
 * 服务端分页查询审计日志(P5:替代 queryAudits 的端上全量聚合)。
 * 后端 /api/console/queries/audits 全维度筛选均已支持(operationType/operationResult/
 * operatorId/fileId/traceId/startTime/endTime),直接传后端 + 服务端 total/page。
 */
export function queryAuditsPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: AuditQueryFilters,
): Promise<PageResponse<ConsoleAuditLogResponse>> {
  return get<PageResponse<ConsoleAuditLogResponse>>('/api/console/queries/audits', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.operationType ? { operationType: filters.operationType } : {}),
    ...(filters?.operatorId ? { operatorId: filters.operatorId } : {}),
    ...(filters?.fileId != null && filters.fileId !== '' ? { fileId: filters.fileId } : {}),
    ...(filters?.operationResult ? { operationResult: filters.operationResult } : {}),
    ...(filters?.startTime ? { startTime: filters.startTime } : {}),
    ...(filters?.endTime ? { endTime: filters.endTime } : {}),
  })
}

export function queryOutboxEventsPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: OutboxEventFilters,
): Promise<PageResponse<ConsoleOutboxEventResponse>> {
  return get<PageResponse<ConsoleOutboxEventResponse>>('/api/console/queries/outbox-events', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.eventId != null && filters.eventId !== '' ? { eventId: filters.eventId } : {}),
    ...(filters?.publishStatus ? { publishStatus: filters.publishStatus } : {}),
    ...(filters?.publishStatuses ? { publishStatuses: filters.publishStatuses } : {}),
    ...(filters?.eventType ? { eventType: filters.eventType } : {}),
    ...(filters?.eventKey ? { eventKey: filters.eventKey } : {}),
    ...(filters?.aggregateType ? { aggregateType: filters.aggregateType } : {}),
    ...(filters?.aggregateId != null && filters.aggregateId !== ''
      ? { aggregateId: filters.aggregateId }
      : {}),
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    ...(typeof filters?.hasRetryRecord === 'boolean'
      ? { hasRetryRecord: filters.hasRetryRecord }
      : {}),
  })
}

export function queryOutboxRetries(tenantId: string, filters?: OutboxRetryFilters) {
  return fetchAllPageItems<ConsoleOutboxRetryLogResponse>('/api/console/queries/outbox-retries', {
    tenantId,
    ...(filters?.outboxEventId != null && filters.outboxEventId !== ''
      ? { outboxEventId: filters.outboxEventId }
      : {}),
    ...(filters?.eventType ? { eventType: filters.eventType } : {}),
    ...(filters?.eventKey ? { eventKey: filters.eventKey } : {}),
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    ...(filters?.retryStatus ? { retryStatus: filters.retryStatus } : {}),
    ...(filters?.retryStatuses ? { retryStatuses: filters.retryStatuses } : {}),
  })
}

export function queryOutboxRetriesPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: OutboxRetryFilters,
): Promise<PageResponse<ConsoleOutboxRetryLogResponse>> {
  return get<PageResponse<ConsoleOutboxRetryLogResponse>>('/api/console/queries/outbox-retries', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.outboxEventId != null && filters.outboxEventId !== ''
      ? { outboxEventId: filters.outboxEventId }
      : {}),
    ...(filters?.eventType ? { eventType: filters.eventType } : {}),
    ...(filters?.eventKey ? { eventKey: filters.eventKey } : {}),
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    ...(filters?.retryStatus ? { retryStatus: filters.retryStatus } : {}),
    ...(filters?.retryStatuses ? { retryStatuses: filters.retryStatuses } : {}),
  })
}

export function queryOutboxDeliveries(tenantId: string, filters?: OutboxDeliveryFilters) {
  return fetchAllPageItems<ConsoleOutboxDeliveryLogResponse>(
    '/api/console/queries/outbox-deliveries',
    {
      tenantId,
      ...(filters?.outboxEventId != null && filters.outboxEventId !== ''
        ? { outboxEventId: filters.outboxEventId }
        : {}),
      ...(filters?.eventType ? { eventType: filters.eventType } : {}),
      ...(filters?.eventKey ? { eventKey: filters.eventKey } : {}),
      ...(filters?.deliveryStatus ? { deliveryStatus: filters.deliveryStatus } : {}),
      ...(filters?.deliveryStatuses ? { deliveryStatuses: filters.deliveryStatuses } : {}),
      ...(filters?.targetTopic ? { targetTopic: filters.targetTopic } : {}),
      ...(filters?.traceId ? { traceId: filters.traceId } : {}),
      ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    },
  )
}

export function queryOutboxDeliveriesPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: OutboxDeliveryFilters,
): Promise<PageResponse<ConsoleOutboxDeliveryLogResponse>> {
  return get<PageResponse<ConsoleOutboxDeliveryLogResponse>>(
    '/api/console/queries/outbox-deliveries',
    {
      tenantId,
      pageNo,
      pageSize,
      ...(filters?.outboxEventId != null && filters.outboxEventId !== ''
        ? { outboxEventId: filters.outboxEventId }
        : {}),
      ...(filters?.eventType ? { eventType: filters.eventType } : {}),
      ...(filters?.eventKey ? { eventKey: filters.eventKey } : {}),
      ...(filters?.deliveryStatus ? { deliveryStatus: filters.deliveryStatus } : {}),
      ...(filters?.deliveryStatuses ? { deliveryStatuses: filters.deliveryStatuses } : {}),
      ...(filters?.targetTopic ? { targetTopic: filters.targetTopic } : {}),
      ...(filters?.traceId ? { traceId: filters.traceId } : {}),
      ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    },
  )
}

export function queryAiAuditsPage(
  tenantId: string,
  pageSize: number,
  cursor: string | null,
  filters?: AiAuditFilters,
): Promise<PageResponse<AiAuditLogResponse>> {
  return get<PageResponse<AiAuditLogResponse>>('/api/console/queries/ai-audits', {
    tenantId,
    pageSize,
    cursor: cursor ?? '',
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.operatorId ? { operatorId: filters.operatorId } : {}),
    ...(filters?.promptCategory ? { promptCategory: filters.promptCategory } : {}),
  })
}

export interface DeadLetterFilters {
  sourceType?: string
  sourceId?: string
  keyword?: string
  replayStatus?: string
  traceId?: string
}

/** GET /api/console/queries/dead-letters（服务端分页 + 筛选，避免 4000 条截断） */
export function queryDeadLettersPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: DeadLetterFilters,
): Promise<PageResponse<ConsoleDeadLetterTaskResponse>> {
  return get<PageResponse<ConsoleDeadLetterTaskResponse>>('/api/console/queries/dead-letters', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.sourceType ? { sourceType: filters.sourceType } : {}),
    ...(filters?.sourceId ? { sourceId: filters.sourceId } : {}),
    ...(filters?.keyword ? { keyword: filters.keyword } : {}),
    ...(filters?.replayStatus ? { replayStatus: filters.replayStatus } : {}),
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
  })
}

/** GET /api/console/queries/dead-letters */
export function queryDeadLetters(tenantId: string, filters?: { traceId?: string }) {
  return fetchAllPageItems<ConsoleDeadLetterTaskResponse>(
    '/api/console/queries/dead-letters',
    {
      tenantId,
      ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    },
    { devWarnThreshold: 5000 },
  )
}

/** POST /api/console/jobs/dead-letters/replay — 重放单条死信 */
export function replayDeadLetter(
  tenantId: string,
  deadLetterId: number,
  reason?: string,
  resolution?: Pick<
    DeadLetterReplayRequest,
    'externalActionVerifiedNotExecuted' | 'externalOutcomeEvidenceReference'
  >,
  operatorId?: string,
) {
  const body: DeadLetterReplayRequest = { tenantId, deadLetterId }
  if (reason) body.reason = reason
  if (operatorId) body.operatorId = operatorId
  if (resolution) Object.assign(body, resolution)
  return post<string>('/api/console/jobs/dead-letters/replay', body)
}

export interface RetryScheduleFilters {
  relatedType?: string
  relatedId?: string
  retryPolicy?: string
  retryStatus?: string
}

/** GET /api/console/queries/retries（服务端分页 + 筛选，避免 4000 条截断） */
export function queryRetriesPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: RetryScheduleFilters,
): Promise<PageResponse<ConsoleRetryScheduleResponse>> {
  return get<PageResponse<ConsoleRetryScheduleResponse>>('/api/console/queries/retries', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.relatedType ? { relatedType: filters.relatedType } : {}),
    ...(filters?.relatedId ? { relatedId: filters.relatedId } : {}),
    ...(filters?.retryPolicy ? { retryPolicy: filters.retryPolicy } : {}),
    ...(filters?.retryStatus ? { retryStatus: filters.retryStatus } : {}),
  })
}

/** GET /api/console/queries/retries */
export function queryRetries(tenantId: string) {
  return fetchAllPageItems<ConsoleRetryScheduleResponse>('/api/console/queries/retries', {
    tenantId,
  })
}

/** GET /api/console/queries/execution-logs（服务端分页 + 筛选） */
export function queryExecutionLogsPage(
  tenantId: string,
  pageNo: number,
  pageSize: number,
  filters?: ExecutionLogFilters,
): Promise<PageResponse<ConsoleAuditLogResponse>> {
  return get<PageResponse<ConsoleAuditLogResponse>>('/api/console/queries/execution-logs', {
    tenantId,
    pageNo,
    pageSize,
    ...(filters?.traceId ? { traceId: filters.traceId } : {}),
    ...(filters?.operationType ? { operationType: filters.operationType } : {}),
    ...(filters?.operationResult ? { operationResult: filters.operationResult } : {}),
  })
}

/** GET /api/console/queries/execution-logs */
export function queryExecutionLogs(tenantId: string, filters?: ExecutionLogFilters) {
  return fetchAllPageItems<Record<string, unknown>>(
    '/api/console/queries/execution-logs',
    {
      tenantId,
      ...(filters?.traceId ? { traceId: filters.traceId } : {}),
      ...(filters?.operationType ? { operationType: filters.operationType } : {}),
      ...(filters?.operationResult ? { operationResult: filters.operationResult } : {}),
    },
    { devWarnThreshold: 5000 },
  )
}

/** GET /api/console/queries/channel-receipts */
export function queryChannelReceipts(tenantId: string) {
  return fetchAllPageItems<Record<string, unknown>>('/api/console/queries/channel-receipts', {
    tenantId,
  })
}
