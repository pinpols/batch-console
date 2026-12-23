import type { RouteLocationRaw } from 'vue-router'
import type { ConsoleTraceSnapshotResponse } from '@/types/console-api'
import { jobLineageEvidenceLink } from '@/utils/lineageLinks'
import { formatWorkflowCurrentNodeLabel } from '@/constants/workflowDagVisual'
import type { TraceDomainKey } from './traceNavigation'

export interface DomainColumn {
  prop: string
  label: string
  width?: number | string
  inspect?: boolean
  status?: boolean
  linkTo?: (row: Record<string, unknown>) => RouteLocationRaw
}

export interface DomainResult {
  domain: TraceDomainKey
  label: string
  rows: Record<string, unknown>[]
  columns: DomainColumn[]
  error?: boolean
}

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

function withFromTrace(
  path: string,
  traceId: string,
  extra?: Record<string, string>,
): RouteLocationRaw {
  return {
    path,
    query: {
      ...(extra ?? {}),
      fromTrace: traceId,
    },
  }
}

function lineageLinkWithReturn(row: Record<string, unknown>, traceId: string): RouteLocationRaw {
  const link = jobLineageEvidenceLink(String(row.jobCode ?? ''), String(row.bizDate ?? ''))
  if (!link) return withFromTrace('/observability/lineage', traceId)
  const [path, rawQuery] = link.split('?')
  const params = new URLSearchParams(rawQuery ?? '')
  const query: Record<string, string> = { fromTrace: traceId }
  params.forEach((value, key) => {
    query[key] = value
  })
  return { path, query }
}

/** 根据后端 trace-snapshot 构建各领域的明细表格定义，所有详情链接均附带 fromTrace 以便一键返回。 */
export function buildTraceDomainResults(
  snapshot: Partial<ConsoleTraceSnapshotResponse>,
  traceId: string,
  t: TranslateFn,
): DomainResult[] {
  const jobInstances = (snapshot.jobInstances ?? []) as Record<string, unknown>[]
  const files = (snapshot.files ?? []) as Record<string, unknown>[]
  const filePipelines = (snapshot.filePipelines ?? []) as Record<string, unknown>[]
  const audits = (snapshot.auditLogs ?? []) as Record<string, unknown>[]
  const operationAudits = (snapshot.operationAudits ?? []) as Record<string, unknown>[]
  const executionLogs = (snapshot.executionLogs ?? []) as Record<string, unknown>[]
  const workflowRuns = ((snapshot.workflowRuns ?? []) as Record<string, unknown>[]).map((row) => ({
    ...row,
    currentNodeCode: formatWorkflowCurrentNodeLabel(
      row.currentNodeCode == null ? null : String(row.currentNodeCode),
      t,
    ),
  }))
  const workflowNodeRuns = (snapshot.workflowNodeRuns ?? []) as Record<string, unknown>[]
  const outboxes = (snapshot.outboxDeliveries ?? []) as Record<string, unknown>[]
  const alerts = (snapshot.alerts ?? []) as Record<string, unknown>[]
  const deadLetters = (snapshot.deadLetters ?? []) as Record<string, unknown>[]

  return [
    {
      domain: 'workflowRun',
      label: t('traceDiagnostic.domainWorkflowRun'),
      rows: workflowRuns,
      columns: [
        {
          prop: 'id',
          label: 'ID',
          width: 100,
          linkTo: (row) => withFromTrace(`/monitor/workflow-runs/${row.id}`, traceId),
        },
        {
          prop: 'workflowDefinitionId',
          label: t('traceDiagnostic.colWorkflowDefId'),
          width: 110,
        },
        { prop: 'bizDate', label: t('traceDiagnostic.colBizDate'), width: 116 },
        { prop: 'runStatus', label: t('traceDiagnostic.colStatus'), width: 120, status: true },
        {
          prop: 'currentNodeCode',
          label: t('traceDiagnostic.colCurrentNode'),
          width: 180,
          inspect: true,
        },
        { prop: 'startedAt', label: t('traceDiagnostic.colStartedAt'), width: 170 },
      ],
    },
    {
      domain: 'workflowNodeRun',
      label: t('traceDiagnostic.domainWorkflowNodeRun'),
      rows: workflowNodeRuns,
      columns: [
        {
          prop: 'nodeCode',
          label: t('traceDiagnostic.colNodeCode'),
          width: 180,
          inspect: true,
          linkTo: (row) =>
            row.workflowRunId
              ? withFromTrace(`/monitor/workflow-runs/${row.workflowRunId}`, traceId)
              : withFromTrace('/monitor/workflow-runs', traceId, { traceId }),
        },
        { prop: 'nodeType', label: t('traceDiagnostic.colNodeType'), width: 120 },
        { prop: 'nodeStatus', label: t('traceDiagnostic.colStatus'), width: 120, status: true },
        { prop: 'retryCount', label: t('traceDiagnostic.colRetryCount'), width: 96 },
        { prop: 'startedAt', label: t('traceDiagnostic.colStartedAt'), width: 170 },
      ],
    },
    {
      domain: 'jobInstance',
      label: t('traceDiagnostic.domainJobInstance'),
      rows: jobInstances,
      columns: [
        {
          prop: 'instanceNo',
          label: t('traceDiagnostic.colInstanceNo'),
          width: 210,
          inspect: true,
          linkTo: (row) => withFromTrace(`/monitor/job-instances/${row.id}`, traceId),
        },
        { prop: 'jobCode', label: t('traceDiagnostic.colJobCode'), width: 180, inspect: true },
        { prop: 'instanceStatus', label: t('traceDiagnostic.colStatus'), width: 120, status: true },
        {
          prop: 'bizDate',
          label: t('traceDiagnostic.colBizDate'),
          width: 116,
          linkTo: (row) => lineageLinkWithReturn(row, traceId),
        },
        { prop: 'startedAt', label: t('traceDiagnostic.colStartedAt'), width: 170 },
      ],
    },
    {
      domain: 'file',
      label: t('traceDiagnostic.domainFile'),
      rows: files,
      columns: [
        {
          prop: 'id',
          label: 'ID',
          width: 100,
          linkTo: (row) =>
            withFromTrace('/files/list', traceId, { fileId: String(row.id), traceId }),
        },
        { prop: 'fileName', label: t('traceDiagnostic.colFileName'), width: 240, inspect: true },
        { prop: 'fileStatus', label: t('traceDiagnostic.colStatus'), width: 120, status: true },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'filePipeline',
      label: t('traceDiagnostic.domainFilePipeline'),
      rows: filePipelines,
      columns: [
        {
          prop: 'id',
          label: 'ID',
          width: 100,
          linkTo: (row) =>
            withFromTrace('/files/pipeline-obs', traceId, {
              pipelineInstanceId: String(row.id),
              traceId,
            }),
        },
        { prop: 'jobCode', label: t('traceDiagnostic.colJobCode'), width: 180, inspect: true },
        { prop: 'pipelineType', label: t('traceDiagnostic.colPipelineType'), width: 120 },
        { prop: 'runStatus', label: t('traceDiagnostic.colStatus'), width: 120, status: true },
        { prop: 'currentStage', label: t('traceDiagnostic.colCurrentStage'), width: 140 },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'audit',
      label: t('traceDiagnostic.domainAudit'),
      rows: audits,
      columns: [
        { prop: 'operationType', label: t('traceDiagnostic.colOperation'), width: 168 },
        {
          prop: 'operatorId',
          label: t('traceDiagnostic.colOperator'),
          width: 132,
          inspect: true,
        },
        {
          prop: 'operationResult',
          label: t('traceDiagnostic.colResult'),
          width: 110,
          status: true,
        },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'operationAudit',
      label: t('traceDiagnostic.domainOperationAudit'),
      rows: operationAudits,
      columns: [
        { prop: 'action', label: t('traceDiagnostic.colOperation'), width: 168, inspect: true },
        {
          prop: 'operatorId',
          label: t('traceDiagnostic.colOperator'),
          width: 132,
          inspect: true,
        },
        { prop: 'result', label: t('traceDiagnostic.colResult'), width: 110, status: true },
        {
          prop: 'aggregateType',
          label: t('traceDiagnostic.colAggregateType'),
          width: 148,
          inspect: true,
        },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'executionLog',
      label: t('traceDiagnostic.domainExecLog'),
      rows: executionLogs,
      columns: [
        {
          prop: 'jobInstanceId',
          label: t('traceDiagnostic.colJobInstanceId'),
          width: 124,
          linkTo: (row) =>
            withFromTrace(`/monitor/job-instances/${row.jobInstanceId}`, traceId, { tab: 'logs' }),
        },
        { prop: 'logLevel', label: t('traceDiagnostic.colLogLevel'), width: 96, status: true },
        { prop: 'logType', label: t('traceDiagnostic.colLogType'), width: 140 },
        { prop: 'message', label: t('traceDiagnostic.colMessage'), inspect: true },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'alert',
      label: t('traceDiagnostic.domainAlert'),
      rows: alerts,
      columns: [
        {
          prop: 'alertType',
          label: t('traceDiagnostic.colAlertType'),
          width: 180,
          inspect: true,
        },
        { prop: 'title', label: t('traceDiagnostic.colTitle'), inspect: true },
        { prop: 'severity', label: t('traceDiagnostic.colSeverity'), width: 100, status: true },
        { prop: 'status', label: t('traceDiagnostic.colStatus'), width: 110, status: true },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'outbox',
      label: t('traceDiagnostic.domainOutbox'),
      rows: outboxes,
      columns: [
        {
          prop: 'eventType',
          label: t('traceDiagnostic.colEventType'),
          width: 190,
          inspect: true,
        },
        { prop: 'deliveryStatus', label: t('traceDiagnostic.colStatus'), width: 116, status: true },
        {
          prop: 'targetTopic',
          label: t('traceDiagnostic.colTargetTopic'),
          width: 200,
          inspect: true,
        },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
    {
      domain: 'deadLetter',
      label: t('traceDiagnostic.domainDeadLetter'),
      rows: deadLetters,
      columns: [
        {
          prop: 'id',
          label: 'ID',
          width: 90,
          linkTo: (row) =>
            withFromTrace('/observability/queries', traceId, {
              tab: 'deadLetters',
              traceId,
              deadLetterId: String(row.id),
            }),
        },
        { prop: 'sourceType', label: t('traceDiagnostic.colSourceType'), width: 148 },
        { prop: 'sourceId', label: t('traceDiagnostic.colSourceId'), width: 100 },
        { prop: 'replayStatus', label: t('traceDiagnostic.colStatus'), width: 116, status: true },
        { prop: 'deadLetterReason', label: t('traceDiagnostic.colReason'), inspect: true },
        { prop: 'createdAt', label: t('traceDiagnostic.colCreatedAt'), width: 170 },
      ],
    },
  ]
}
