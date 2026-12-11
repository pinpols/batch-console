import { ROUTE_PATHS } from '@/constants/routes'
import type { WorkflowExecutionProgress } from '@/api/workflowRuns'
import type { CalendarDependencyWait, JobDependencyWait } from '@/api/dependencyWaits'
import { executionGraph, executionNodeDisplayStatus } from '@/utils/workflowExecutionGraph'

export type DiagnosisCategory =
  | 'CROSS_DAY_DEPENDENCY'
  | 'UPSTREAM_DEPENDENCY'
  | 'NODE_FAILED'
  | 'RESULT_UNCONFIRMED'
  | 'NOT_STARTED'
  | 'RUNNING_NORMAL'
  | 'COMPLETED'

export type CheckDirectionStatus = 'confirmed' | 'unverified' | 'excluded'

export interface DiagnosisBlockedNode {
  nodeCode: string
  nodeName: string
  displayStatus: string
  nodeStatus: string
  jobInstanceStatus?: string | null
  relatedJobCode?: string | null
  jobInstanceId?: number | null
  errorCode?: string | null
  completedPartitions?: number | null
  expectedPartitions?: number | null
}

export interface DiagnosisTimelineEvent {
  id: string
  time?: string | null
  tone: 'ok' | 'warn' | 'danger' | 'pending'
  titleKey: string
  detailKey?: string
  params?: Record<string, string | number>
}

export interface DiagnosisCheckDirection {
  id:
    'fileArrival' | 'dependencyWait' | 'queueNotAssigned' | 'workerExecution' | 'resultUnconfirmed'
  status: CheckDirectionStatus
  titleKey: string
  conditionKey: string
  params?: Record<string, string | number>
}

export interface DiagnosisEvidenceLink {
  id: string
  labelKey: string
  params?: Record<string, string | number>
  to: string
  kind:
    | 'workflow-run'
    | 'job-instance'
    | 'dependency-wait'
    | 'outbox'
    | 'dead-letter'
    | 'workflow-dag'
    | 'files'
}

export interface DiagnosisNextAction {
  id: string
  kind: 'navigate' | 'prompt'
  priority: number
  labelKey: string
  params?: Record<string, string | number>
  to?: string
  promptKey?: string
}

export interface WorkflowRunDiagnosis {
  workflowRunId: number
  workflowDefinitionId: number
  bizDate?: string | null
  runStatus: string
  collectedAt: string
  primaryCategory: DiagnosisCategory
  reasonKey: string
  reasonParams: Record<string, string | number>
  blockedNodes: DiagnosisBlockedNode[]
  impactedDownstreamCodes: string[]
  timeline: DiagnosisTimelineEvent[]
  checkDirections: DiagnosisCheckDirection[]
  evidences: DiagnosisEvidenceLink[]
  nextActions: DiagnosisNextAction[]
  mermaidSource: string
}

type NodeProgress = WorkflowExecutionProgress['nodes'][number]
type EdgeProgress = WorkflowExecutionProgress['edges'][number]

const TERMINAL_RUN_SUCCESS = new Set(['SUCCESS', 'SKIPPED'])
const FAILED_NODE_STATUSES = new Set(['FAILED', 'RETRYING', 'TERMINATED', 'CANCELLED'])
const WAIT_NODE_STATUSES = new Set(['WAITING', 'WAITING_DEPENDENCY'])
const PENDING_NODE_STATUSES = new Set(['PENDING', 'NOT_EXECUTED'])

function nodeLabel(node: NodeProgress): string {
  return node.nodeName?.trim() || node.nodeCode
}

function isResultUnconfirmed(node: NodeProgress): boolean {
  if (node.nodeStatus !== 'READY') return false
  if (node.jobInstanceStatus === 'SUCCESS' || node.jobInstanceStatus === 'FAILED') return true
  const created = node.createdTasks ?? 0
  const finished = node.finishedTasks ?? 0
  return created > 0 && finished >= created
}

function toBlockedNode(node: NodeProgress): DiagnosisBlockedNode {
  return {
    nodeCode: node.nodeCode,
    nodeName: nodeLabel(node),
    displayStatus: executionNodeDisplayStatus(node),
    nodeStatus: node.nodeStatus,
    jobInstanceStatus: node.jobInstanceStatus,
    relatedJobCode: node.relatedJobCode,
    jobInstanceId: node.jobInstanceId,
    errorCode: node.errorCode,
    completedPartitions: node.completedPartitions,
    expectedPartitions: node.expectedPartitions,
  }
}

function collectDownstreamCodes(
  startCodes: readonly string[],
  edges: readonly EdgeProgress[],
): string[] {
  const adjacency = new Map<string, string[]>()
  for (const edge of edges) {
    const list = adjacency.get(edge.fromNodeCode) ?? []
    list.push(edge.toNodeCode)
    adjacency.set(edge.fromNodeCode, list)
  }
  const visited = new Set<string>(startCodes)
  const queue = [...startCodes]
  const impacted: string[] = []
  while (queue.length > 0) {
    const current = queue.shift()
    if (current === undefined) break
    for (const next of adjacency.get(current) ?? []) {
      if (visited.has(next)) continue
      visited.add(next)
      impacted.push(next)
      queue.push(next)
    }
  }
  return impacted
}

function collectUpstreamCodes(
  startCodes: readonly string[],
  edges: readonly EdgeProgress[],
): string[] {
  const parents: string[] = []
  const startSet = new Set(startCodes)
  for (const edge of edges) {
    if (startSet.has(edge.toNodeCode) && !startSet.has(edge.fromNodeCode)) {
      parents.push(edge.fromNodeCode)
    }
  }
  return parents
}

function buildFocusedMermaid(
  progress: WorkflowExecutionProgress,
  blockedCodes: readonly string[],
  impactedCodes: readonly string[],
): string {
  if (!progress.nodes.length) return ''
  // 节点较多时优先聚焦「阻塞节点 + 直接上游 + 受影响下游」，保持桌面与窄屏可读
  const focusSet = new Set<string>([
    ...blockedCodes,
    ...impactedCodes,
    ...collectUpstreamCodes(blockedCodes, progress.edges),
  ])
  const nodes =
    focusSet.size > 0 && progress.nodes.length > 8
      ? progress.nodes.filter((node) => focusSet.has(node.nodeCode))
      : progress.nodes
  return executionGraph(nodes, progress.edges, (node) => {
    const status = executionNodeDisplayStatus(node)
    return `${node.nodeCode} (${status})`
  })
}

function matchRelevantCalendarWaits(
  progress: WorkflowExecutionProgress,
  calendarWaits: readonly CalendarDependencyWait[],
): CalendarDependencyWait[] {
  const waiting = calendarWaits.filter((item) => item.waitStatus === 'WAITING')
  if (!waiting.length) return []
  if (!progress.bizDate) return waiting
  const sameDate = waiting.filter((item) => item.bizDate === progress.bizDate)
  return sameDate.length ? sameDate : waiting
}

function matchRelevantJobWaits(
  progress: WorkflowExecutionProgress,
  jobWaits: readonly JobDependencyWait[],
): JobDependencyWait[] {
  const waiting = jobWaits.filter((item) => item.waitStatus === 'WAITING')
  if (!waiting.length) return []
  const jobCodes = new Set(
    progress.nodes
      .map((node) => node.relatedJobCode)
      .filter((code): code is string => Boolean(code)),
  )
  return waiting.filter((item) => jobCodes.has(item.jobCode))
}

function classifyWorkflowRun(
  progress: WorkflowExecutionProgress,
  calendarWaits: readonly CalendarDependencyWait[],
  jobWaits: readonly JobDependencyWait[],
): {
  primaryCategory: DiagnosisCategory
  blockedNodes: DiagnosisBlockedNode[]
  reasonKey: string
  reasonParams: Record<string, string | number>
} {
  const failedNodes = progress.nodes.filter((node) =>
    FAILED_NODE_STATUSES.has(executionNodeDisplayStatus(node)),
  )
  const unconfirmedNodes = progress.nodes.filter(isResultUnconfirmed)
  const waitingNodes = progress.nodes.filter((node) =>
    WAIT_NODE_STATUSES.has(executionNodeDisplayStatus(node)),
  )
  const runningNodes = progress.nodes.filter((node) => {
    const status = executionNodeDisplayStatus(node)
    return status === 'RUNNING' || status === 'PAUSED'
  })
  const readyIdleNodes = progress.nodes.filter(
    (node) => node.nodeStatus === 'READY' && !node.jobInstanceId && !node.startedAt,
  )
  const pendingNodes = progress.nodes.filter((node) =>
    PENDING_NODE_STATUSES.has(executionNodeDisplayStatus(node)),
  )

  if (failedNodes.length > 0) {
    const first = toBlockedNode(failedNodes[0])
    return {
      primaryCategory: 'NODE_FAILED',
      blockedNodes: failedNodes.map(toBlockedNode),
      reasonKey: first.errorCode ? 'aiDiag.reasonNodeFailedWithCode' : 'aiDiag.reasonNodeFailed',
      reasonParams: {
        node: first.nodeName,
        status: first.displayStatus,
        errorCode: first.errorCode ?? '',
      },
    }
  }

  if (unconfirmedNodes.length > 0) {
    const first = toBlockedNode(unconfirmedNodes[0])
    return {
      primaryCategory: 'RESULT_UNCONFIRMED',
      blockedNodes: unconfirmedNodes.map(toBlockedNode),
      reasonKey: 'aiDiag.reasonResultUnconfirmed',
      reasonParams: {
        node: first.nodeName,
        jobStatus: first.jobInstanceStatus ?? first.nodeStatus,
      },
    }
  }

  if (waitingNodes.length > 0 || calendarWaits.length > 0 || jobWaits.length > 0) {
    const isCrossDay =
      calendarWaits.length > 0 ||
      jobWaits.some((item) => item.bizDate && progress.bizDate && item.bizDate !== progress.bizDate)
    const targetNodes = waitingNodes.length > 0 ? waitingNodes : pendingNodes.slice(0, 2)
    const blocked = targetNodes.map(toBlockedNode)
    const firstNode = blocked[0]?.nodeName ?? `#${progress.workflowRunId}`
    if (isCrossDay) {
      const wait = calendarWaits[0]
      return {
        primaryCategory: 'CROSS_DAY_DEPENDENCY',
        blockedNodes: blocked,
        reasonKey: wait ? 'aiDiag.reasonCrossDayCalendar' : 'aiDiag.reasonCrossDayDependency',
        reasonParams: {
          node: firstNode,
          calendar: wait?.calendarCode ?? '',
          expectedDate: wait?.bizDate ?? jobWaits[0]?.bizDate ?? '',
        },
      }
    }
    const wait = jobWaits[0]
    return {
      primaryCategory: 'UPSTREAM_DEPENDENCY',
      blockedNodes: blocked,
      reasonKey: wait?.jobCode ? 'aiDiag.reasonUpstreamJobWait' : 'aiDiag.reasonDependencyWait',
      reasonParams: {
        node: firstNode,
        upstream: wait?.jobCode ?? '',
      },
    }
  }

  if (
    readyIdleNodes.length > 0 ||
    (!runningNodes.length &&
      pendingNodes.length > 0 &&
      !TERMINAL_RUN_SUCCESS.has(progress.runStatus))
  ) {
    const idleTargets = readyIdleNodes.length > 0 ? readyIdleNodes : pendingNodes.slice(0, 2)
    const blocked = idleTargets.map(toBlockedNode)
    return {
      primaryCategory: 'NOT_STARTED',
      blockedNodes: blocked,
      reasonKey: 'aiDiag.reasonNotStarted',
      reasonParams: { node: blocked[0]?.nodeName ?? `#${progress.workflowRunId}` },
    }
  }

  if (runningNodes.length > 0) {
    const active = runningNodes.map(toBlockedNode)
    return {
      primaryCategory: 'RUNNING_NORMAL',
      blockedNodes: active,
      reasonKey: 'aiDiag.reasonRunning',
      reasonParams: { node: active[0].nodeName, count: active.length },
    }
  }

  return {
    primaryCategory: 'COMPLETED',
    blockedNodes: [],
    reasonKey: 'aiDiag.reasonCompleted',
    reasonParams: { status: progress.runStatus },
  }
}

function buildTimeline(
  progress: WorkflowExecutionProgress,
  blockedNodes: readonly DiagnosisBlockedNode[],
  calendarWaits: readonly CalendarDependencyWait[],
  jobWaits: readonly JobDependencyWait[],
  category: DiagnosisCategory,
): DiagnosisTimelineEvent[] {
  const events: DiagnosisTimelineEvent[] = []
  if (progress.startedAt) {
    events.push({
      id: 'run-started',
      time: progress.startedAt,
      tone: 'ok',
      titleKey: 'aiDiag.tlRunStarted',
      params: { runId: progress.workflowRunId, bizDate: progress.bizDate ?? '—' },
    })
  }

  for (const wait of calendarWaits.slice(0, 1)) {
    events.push({
      id: `cal-wait-${wait.id}`,
      time: wait.firstWaitingAt ?? progress.generatedAt,
      tone: 'warn',
      titleKey: 'aiDiag.tlCrossDayWait',
      params: {
        calendar: wait.calendarCode,
        expectedDate: wait.bizDate,
      },
    })
  }

  for (const wait of jobWaits.slice(0, 1)) {
    events.push({
      id: `job-wait-${wait.requestId}`,
      time: wait.createdAt ?? progress.generatedAt,
      tone: 'warn',
      titleKey: 'aiDiag.tlUpstreamWait',
      params: {
        upstream: wait.lastNotReadyReason || wait.bizDate,
        downstream: wait.jobCode,
      },
    })
  }

  const nodeMap = new Map(progress.nodes.map((node) => [node.nodeCode, node]))
  for (const blocked of blockedNodes.slice(0, 3)) {
    const raw = nodeMap.get(blocked.nodeCode)
    if (raw?.startedAt) {
      events.push({
        id: `node-start-${blocked.nodeCode}`,
        time: raw.startedAt,
        tone:
          category === 'NODE_FAILED' ? 'danger' : category === 'RESULT_UNCONFIRMED' ? 'warn' : 'ok',
        titleKey: 'aiDiag.tlNodeAttempt',
        detailKey: blocked.errorCode ? 'aiDiag.tlNodeErrorDetail' : undefined,
        params: {
          node: blocked.nodeName,
          status: blocked.displayStatus,
          errorCode: blocked.errorCode ?? '',
        },
      })
    } else {
      events.push({
        id: `node-pending-${blocked.nodeCode}`,
        time: progress.generatedAt,
        tone: category === 'NOT_STARTED' ? 'pending' : 'warn',
        titleKey: 'aiDiag.tlNodeWaiting',
        params: { node: blocked.nodeName, status: blocked.displayStatus },
      })
    }
  }

  if (category === 'RESULT_UNCONFIRMED' && blockedNodes[0]) {
    events.push({
      id: 'result-unconfirmed',
      time: progress.generatedAt,
      tone: 'warn',
      titleKey: 'aiDiag.tlResultUnconfirmed',
      params: {
        node: blockedNodes[0].nodeName,
        jobStatus: blockedNodes[0].jobInstanceStatus ?? '—',
      },
    })
  }

  if (progress.finishedAt) {
    events.push({
      id: 'run-finished',
      time: progress.finishedAt,
      tone: TERMINAL_RUN_SUCCESS.has(progress.runStatus) ? 'ok' : 'danger',
      titleKey: 'aiDiag.tlRunFinished',
      params: { status: progress.runStatus },
    })
  }

  return events
}

function buildCheckDirections(
  category: DiagnosisCategory,
  blockedNodes: readonly DiagnosisBlockedNode[],
): DiagnosisCheckDirection[] {
  const firstNode = blockedNodes[0]?.nodeName ?? '—'
  const isDepWait = category === 'CROSS_DAY_DEPENDENCY' || category === 'UPSTREAM_DEPENDENCY'
  return [
    {
      id: 'fileArrival',
      status:
        category === 'NOT_STARTED'
          ? 'unverified'
          : category === 'COMPLETED'
            ? 'excluded'
            : 'unverified',
      titleKey: 'aiDiag.dirFileTitle',
      conditionKey: 'aiDiag.dirFileCond',
    },
    {
      id: 'dependencyWait',
      status: isDepWait ? 'confirmed' : category === 'NOT_STARTED' ? 'unverified' : 'excluded',
      titleKey: 'aiDiag.dirDepTitle',
      conditionKey: 'aiDiag.dirDepCond',
      params: { node: firstNode },
    },
    {
      id: 'queueNotAssigned',
      status:
        category === 'NOT_STARTED'
          ? 'confirmed'
          : category === 'RUNNING_NORMAL' || category === 'COMPLETED'
            ? 'excluded'
            : 'excluded',
      titleKey: 'aiDiag.dirQueueTitle',
      conditionKey: 'aiDiag.dirQueueCond',
      params: { node: firstNode },
    },
    {
      id: 'workerExecution',
      status:
        category === 'NODE_FAILED'
          ? 'confirmed'
          : category === 'RUNNING_NORMAL'
            ? 'unverified'
            : 'excluded',
      titleKey: 'aiDiag.dirWorkerTitle',
      conditionKey: 'aiDiag.dirWorkerCond',
      params: { node: firstNode, errorCode: blockedNodes[0]?.errorCode ?? '—' },
    },
    {
      id: 'resultUnconfirmed',
      status:
        category === 'RESULT_UNCONFIRMED'
          ? 'confirmed'
          : category === 'RUNNING_NORMAL'
            ? 'unverified'
            : 'excluded',
      titleKey: 'aiDiag.dirConfirmTitle',
      conditionKey: 'aiDiag.dirConfirmCond',
      params: { node: firstNode },
    },
  ]
}

function buildEvidencesAndActions(
  progress: WorkflowExecutionProgress,
  category: DiagnosisCategory,
  blockedNodes: readonly DiagnosisBlockedNode[],
  impactedCount: number,
  mobile: boolean,
): { evidences: DiagnosisEvidenceLink[]; nextActions: DiagnosisNextAction[] } {
  const firstNode = blockedNodes[0]
  const jobId = firstNode?.jobInstanceId ?? undefined
  const defId = progress.workflowDefinitionId

  const jobRoute = jobId
    ? mobile
      ? `/m/jobs/${jobId}`
      : `/monitor/job-instances/${jobId}`
    : undefined
  const dagRoute = mobile ? `/m/workflow/${defId}` : `/workflow/viewer/${defId}`
  const outboxRoute = mobile ? '/m/outbox' : '/observability/outbox?tab=delivery&status=FAILED'
  const filesRoute = mobile ? '/m/files' : '/files/list'
  const depWaitRoute = mobile
    ? `/m/workflow/run/${progress.workflowRunId}`
    : ROUTE_PATHS.schedulerSnapshot
  const deadLetterRoute = mobile ? '/m/outbox' : '/observability/queries?tab=deadLetters'

  const evidences: DiagnosisEvidenceLink[] = [
    {
      id: 'ev-run',
      labelKey: 'aiDiag.evWorkflowRun',
      params: { id: progress.workflowRunId },
      to: mobile
        ? `/m/workflow/run/${progress.workflowRunId}`
        : `/monitor/workflow-runs/${progress.workflowRunId}`,
      kind: 'workflow-run',
    },
  ]
  if (jobRoute && jobId) {
    evidences.push({
      id: 'ev-job',
      labelKey: 'aiDiag.evJobInstance',
      params: { id: jobId, node: firstNode?.nodeName ?? '' },
      to: jobRoute,
      kind: 'job-instance',
    })
  }
  if (category === 'CROSS_DAY_DEPENDENCY' || category === 'UPSTREAM_DEPENDENCY') {
    evidences.push({
      id: 'ev-dep',
      labelKey: 'aiDiag.evDepWaits',
      to: depWaitRoute,
      kind: 'dependency-wait',
    })
  }
  if (category === 'NODE_FAILED' || category === 'RESULT_UNCONFIRMED') {
    evidences.push({
      id: 'ev-dlq',
      labelKey: mobile ? 'aiDiag.evOutbox' : 'aiDiag.evDeadLetters',
      to: deadLetterRoute,
      kind: mobile ? 'outbox' : 'dead-letter',
    })
  }
  if (category === 'NOT_STARTED') {
    evidences.push({
      id: 'ev-files',
      labelKey: 'aiDiag.evFiles',
      to: filesRoute,
      kind: 'files',
    })
  }
  evidences.push({
    id: 'ev-dag',
    labelKey: 'aiDiag.evWorkflowDag',
    to: dagRoute,
    kind: 'workflow-dag',
  })

  const nextActions: DiagnosisNextAction[] = []

  if (category === 'CROSS_DAY_DEPENDENCY' || category === 'UPSTREAM_DEPENDENCY') {
    if (!mobile) {
      nextActions.push({
        id: 'act-dep-wait',
        kind: 'navigate',
        priority: 1,
        labelKey: 'aiDiag.actCheckDepWaits',
        to: depWaitRoute,
      })
    }
    nextActions.push({
      id: 'act-prompt-dep',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskDepImpact',
      params: { node: firstNode?.nodeName ?? '—', count: impactedCount },
      promptKey: 'aiDiag.promptDepImpact',
    })
    nextActions.push({
      id: 'act-dag',
      kind: 'navigate',
      priority: 3,
      labelKey: 'aiDiag.actViewUpstreamDag',
      to: dagRoute,
    })
  } else if (category === 'NODE_FAILED') {
    if (jobRoute && jobId) {
      nextActions.push({
        id: 'act-job-detail',
        kind: 'navigate',
        priority: 1,
        labelKey: 'aiDiag.actOpenFailedJob',
        params: { id: jobId },
        to: jobRoute,
      })
    }
    nextActions.push({
      id: 'act-prompt-fail',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskFailureFix',
      params: { node: firstNode?.nodeName ?? '—', errorCode: firstNode?.errorCode ?? '—' },
      promptKey: 'aiDiag.promptFailureFix',
    })
    nextActions.push({
      id: 'act-dlq',
      kind: 'navigate',
      priority: 3,
      labelKey: mobile ? 'aiDiag.actOpenOutbox' : 'aiDiag.actOpenDeadLetters',
      to: deadLetterRoute,
    })
  } else if (category === 'RESULT_UNCONFIRMED') {
    if (jobRoute && jobId) {
      nextActions.push({
        id: 'act-job-confirm',
        kind: 'navigate',
        priority: 1,
        labelKey: 'aiDiag.actCheckJobResult',
        params: { id: jobId },
        to: jobRoute,
      })
    }
    nextActions.push({
      id: 'act-outbox',
      kind: 'navigate',
      priority: 2,
      labelKey: 'aiDiag.actOpenOutbox',
      to: outboxRoute,
    })
    nextActions.push({
      id: 'act-prompt-confirm',
      kind: 'prompt',
      priority: 3,
      labelKey: 'aiDiag.actAskResultConfirm',
      params: { node: firstNode?.nodeName ?? '—' },
      promptKey: 'aiDiag.promptResultConfirm',
    })
  } else if (category === 'NOT_STARTED') {
    nextActions.push({
      id: 'act-files',
      kind: 'navigate',
      priority: 1,
      labelKey: 'aiDiag.actCheckFiles',
      to: filesRoute,
    })
    if (!mobile) {
      nextActions.push({
        id: 'act-queue',
        kind: 'navigate',
        priority: 2,
        labelKey: 'aiDiag.actCheckQueueSnapshot',
        to: depWaitRoute,
      })
    }
    nextActions.push({
      id: 'act-prompt-not-started',
      kind: 'prompt',
      priority: 3,
      labelKey: 'aiDiag.actAskNotStarted',
      params: { node: firstNode?.nodeName ?? '—' },
      promptKey: 'aiDiag.promptNotStarted',
    })
  } else {
    if (jobRoute && jobId) {
      nextActions.push({
        id: 'act-active-job',
        kind: 'navigate',
        priority: 1,
        labelKey: 'aiDiag.actOpenActiveJob',
        params: { id: jobId },
        to: jobRoute,
      })
    }
    nextActions.push({
      id: 'act-prompt-summary',
      kind: 'prompt',
      priority: 2,
      labelKey: 'aiDiag.actAskRunHealth',
      params: { runId: progress.workflowRunId },
      promptKey: 'aiDiag.promptRunHealth',
    })
  }

  nextActions.sort((a, b) => a.priority - b.priority)
  return { evidences, nextActions }
}

/**
 * 基于后端已授权返回的工作流执行进度与依赖等待事实，生成零幻觉的结构化故障诊断视图。
 */
export function buildWorkflowRunDiagnosis(
  progress: WorkflowExecutionProgress,
  jobWaits: readonly JobDependencyWait[] = [],
  calendarWaits: readonly CalendarDependencyWait[] = [],
  options: { mobile?: boolean } = {},
): WorkflowRunDiagnosis {
  const mobile = Boolean(options.mobile)
  const relevantCalendar = matchRelevantCalendarWaits(progress, calendarWaits)
  const relevantJob = matchRelevantJobWaits(progress, jobWaits)
  const { primaryCategory, blockedNodes, reasonKey, reasonParams } = classifyWorkflowRun(
    progress,
    relevantCalendar,
    relevantJob,
  )
  const blockedCodes = blockedNodes.map((node) => node.nodeCode)
  const impactedDownstreamCodes = collectDownstreamCodes(blockedCodes, progress.edges)
  const timeline = buildTimeline(
    progress,
    blockedNodes,
    relevantCalendar,
    relevantJob,
    primaryCategory,
  )
  const checkDirections = buildCheckDirections(primaryCategory, blockedNodes)
  const { evidences, nextActions } = buildEvidencesAndActions(
    progress,
    primaryCategory,
    blockedNodes,
    impactedDownstreamCodes.length,
    mobile,
  )
  const mermaidSource = buildFocusedMermaid(progress, blockedCodes, impactedDownstreamCodes)

  return {
    workflowRunId: progress.workflowRunId,
    workflowDefinitionId: progress.workflowDefinitionId,
    bizDate: progress.bizDate,
    runStatus: progress.runStatus,
    collectedAt: progress.generatedAt,
    primaryCategory,
    reasonKey,
    reasonParams,
    blockedNodes,
    impactedDownstreamCodes,
    timeline,
    checkDirections,
    evidences,
    nextActions,
    mermaidSource,
  }
}
