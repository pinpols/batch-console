import { safeParseJson } from '@/utils/safeJson'
import type {
  ConsoleJobInstanceResponse,
  ConsoleWorkflowDefinitionResponse,
} from '@/types/console-api'

export interface JobInstanceWorkflowProvenance {
  origin: 'workflow' | 'standalone'
  workflowRunId: number | null
  nodeCode: string | null
}

function positiveInt(value: unknown): number | null {
  const num = Number(value)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

function nonEmptyText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function parseSnapshotRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null
  const parsed = typeof raw === 'string' ? safeParseJson(raw) : raw
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  return parsed as Record<string, unknown>
}

/**
 * 从作业实例列表/详情字段提取 ADR-048 编排归属与节点溯源上下文：
 * - `rootTriggerType` 非空或 `triggerType === 'EVENT'` 或快照携带 `workflowRunId` 均表明由工作流节点派发；
 * - 否则视为独立执行/非工作流派发。
 */
export function extractJobInstanceWorkflowProvenance(
  row?: Pick<
    ConsoleJobInstanceResponse,
    'triggerType' | 'rootTriggerType' | 'paramsSnapshot'
  > | null,
): JobInstanceWorkflowProvenance {
  if (!row) {
    return { origin: 'standalone', workflowRunId: null, nodeCode: null }
  }
  const snapshot = parseSnapshotRecord(row.paramsSnapshot)
  const requestParams = parseSnapshotRecord(snapshot?.requestParams)
  const workflowRunId =
    positiveInt(snapshot?.workflowRunId) ??
    positiveInt(snapshot?.parentWorkflowRunId) ??
    positiveInt(requestParams?.workflowRunId) ??
    null
  const nodeCode =
    nonEmptyText(snapshot?.nodeCode) ??
    nonEmptyText(snapshot?.parentNodeCode) ??
    nonEmptyText(requestParams?.nodeCode) ??
    null

  const triggerUpper = (row.triggerType ?? '').trim().toUpperCase()
  const isWorkflow =
    workflowRunId != null ||
    Boolean(row.rootTriggerType && row.rootTriggerType.trim()) ||
    triggerUpper === 'EVENT'

  return {
    origin: isWorkflow ? 'workflow' : 'standalone',
    workflowRunId,
    nodeCode,
  }
}

export function buildParentWorkflowRunLocation(
  workflowRunId: number,
  nodeCode?: string | null,
): { path: string; query?: Record<string, string> } {
  const trimmedNode = nonEmptyText(nodeCode)
  return trimmedNode
    ? { path: `/monitor/workflow-runs/${workflowRunId}`, query: { nodeCode: trimmedNode } }
    : { path: `/monitor/workflow-runs/${workflowRunId}` }
}

/** 仅按定义上的 `singleJobDefinitionId` 判定是否为受管单作业，绝不按节点数量推断。 */
export function isManagedSingleJobDefinition(
  definition?: Pick<ConsoleWorkflowDefinitionResponse, 'singleJobDefinitionId'> | null,
): boolean {
  return definition?.singleJobDefinitionId != null
}

/** 判定受管单作业运行是否尚未生成任何作业实例（如启动期校验失败、排队等待或启动前取消）。 */
export function isPreInstanceManagedWorkflowRun(
  run?: { relatedJobInstanceId?: number | null } | null,
  definition?: Pick<ConsoleWorkflowDefinitionResponse, 'singleJobDefinitionId'> | null,
): boolean {
  return Boolean(run && isManagedSingleJobDefinition(definition) && !run.relatedJobInstanceId)
}
