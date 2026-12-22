import type { Page, Route } from '@playwright/test'
import { installUiHarnessMocks } from './ui-harness-mocks'

type Json = Record<string, unknown> | unknown[] | null

function ok(route: Route, data: Json) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SUCCESS', message: 'ok', data }),
  })
}

function pageOf(items: unknown[]) {
  return { items, total: items.length, page: 1, pageSize: 15 }
}

const TENANT_ID = 'ta'
const JOB_INSTANCE_ID = 1001
const WORKFLOW_RUN_ID = 30001
const BIZ_DATE = '2026-12-10'

export const RETURN_PATH_SAMPLES = {
  jobInstanceId: JOB_INSTANCE_ID,
  workflowRunId: WORKFLOW_RUN_ID,
  bizDate: BIZ_DATE,
} as const

const jobInstance = {
  id: JOB_INSTANCE_ID,
  tenantId: TENANT_ID,
  instanceNo: 'JI-20261210-1001',
  jobCode: 'JOB_SETTLE_DAILY',
  instanceStatus: 'FAILED',
  bizDate: BIZ_DATE,
  triggerType: 'MANUAL',
  priority: 50,
  workerGroup: 'default-pool',
  traceId: 'trc-return-path-1001',
  startedAt: `${BIZ_DATE}T03:00:00Z`,
  finishedAt: `${BIZ_DATE}T03:05:00Z`,
}

const workflowRun = {
  id: WORKFLOW_RUN_ID,
  tenantId: TENANT_ID,
  workflowDefinitionId: 3001,
  relatedJobInstanceId: JOB_INSTANCE_ID,
  bizDate: BIZ_DATE,
  runStatus: 'RUNNING',
  currentNodeCode: 'SETTLE',
  traceId: 'trc-return-path-30001',
  startedAt: `${BIZ_DATE}T03:00:00Z`,
  finishedAt: null,
  createdAt: `${BIZ_DATE}T03:00:00Z`,
  updatedAt: `${BIZ_DATE}T03:02:00Z`,
}

const stepInstance = {
  id: 2001,
  tenantId: TENANT_ID,
  jobInstanceId: JOB_INSTANCE_ID,
  jobPartitionId: 31,
  jobTaskId: 41,
  stepCode: 'LOAD_FILE',
  stepType: 'SQL',
  stepStatus: 'FAILED',
  retryCount: 1,
  startedAt: `${BIZ_DATE}T03:01:00Z`,
  finishedAt: `${BIZ_DATE}T03:02:00Z`,
  errorCode: 'E_LOAD',
  errorMessage: 'fixture failed step',
}

const batchDay = {
  bizDate: BIZ_DATE,
  dayStatus: 'SETTLED',
  openAt: `${BIZ_DATE}T00:00:00Z`,
  cutoffAt: `${BIZ_DATE}T23:00:00Z`,
  settledAt: `${BIZ_DATE}T23:20:00Z`,
  slaDeadlineAt: `${BIZ_DATE}T23:30:00Z`,
  slaStatus: 'MET',
  totalJobCount: 2,
  successJobCount: 1,
  failedJobCount: 1,
  inFlightJobCount: 0,
  lateCount: 0,
  catchupCount: 0,
  catchupSummary: [],
}

const batchDayWindow = {
  bizDate: BIZ_DATE,
  frozen: false,
  dayStatus: 'SETTLED',
  cutoffAt: `${BIZ_DATE}T23:00:00Z`,
  slaDeadlineAt: `${BIZ_DATE}T23:30:00Z`,
  currentSystemTime: `${BIZ_DATE}T23:45:00Z`,
  timeUntilCutoffSeconds: 0,
  lateArrivalWindowClosesAt: `${BIZ_DATE}T23:30:00Z`,
  jobs: [],
  scheduledOccurrences: [],
}

const jobProgress = {
  tenantId: TENANT_ID,
  jobInstanceId: JOB_INSTANCE_ID,
  jobCode: 'JOB_SETTLE_DAILY',
  instanceStatus: 'FAILED',
  generatedAt: `${BIZ_DATE}T03:05:00Z`,
  startedAt: `${BIZ_DATE}T03:00:00Z`,
  finishedAt: `${BIZ_DATE}T03:05:00Z`,
  expectedPartitions: 4,
  workflowRunId: null,
  pipelineInstanceId: null,
  stageGraphAvailable: false,
  counts: [],
  stages: [],
}

const workflowProgress = {
  workflowRunId: WORKFLOW_RUN_ID,
  tenantId: TENANT_ID,
  workflowDefinitionId: 3001,
  workflowVersion: 1,
  runStatus: 'RUNNING',
  snapshotAvailable: true,
  generatedAt: `${BIZ_DATE}T03:02:00Z`,
  nodes: [],
  edges: [],
}

export async function installReturnPathFixtures(page: Page): Promise<void> {
  await installUiHarnessMocks(page, 'light')

  await page.route('**/api/console/auth/stream/ticket', (route) =>
    ok(route, { ticket: 'return-path-fixture-ticket' }),
  )

  await page.route('**/api/console/queries/instances**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/console/queries/instances') return ok(route, pageOf([jobInstance]))
    if (pathname === `/api/console/queries/instances/${JOB_INSTANCE_ID}`) {
      return ok(route, jobInstance)
    }
    return ok(route, { items: [], total: 0, page: 1, pageSize: 15 })
  })

  await page.route('**/api/console/queries/job-step-instances**', (route) =>
    ok(route, pageOf([stepInstance])),
  )

  await page.route('**/api/console/queries/workflow-runs**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/console/queries/workflow-runs') return ok(route, pageOf([workflowRun]))
    if (pathname === `/api/console/queries/workflow-runs/${WORKFLOW_RUN_ID}`) {
      return ok(route, workflowRun)
    }
    return ok(route, { items: [], total: 0, page: 1, pageSize: 15 })
  })

  await page.route('**/api/console/queries/batch-days**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/api/console/queries/batch-days') return ok(route, pageOf([batchDay]))
    if (pathname === `/api/console/queries/batch-days/${BIZ_DATE}/window`) {
      return ok(route, batchDayWindow)
    }
    return ok(route, { items: [], total: 0, page: 1, pageSize: 15 })
  })

  await page.route('**/api/console/job-instances/*/execution-progress**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname.endsWith('/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: ': heartbeat\n\n',
      })
    }
    return ok(route, jobProgress)
  })

  await page.route('**/api/console/workflow-runs/*/execution-progress**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname.endsWith('/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: ': heartbeat\n\n',
      })
    }
    return ok(route, workflowProgress)
  })
}
