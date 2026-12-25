/**
 * CI 无后端满载双页（20 条/表）Mock 路由工厂。
 *
 * 用于 `verify-responsive-chrome.mjs --mock` 在无后端、无数据库的 CI 环境中确定性验证
 * 全部桌面/移动页面的表格列宽、截断、分页、图表与 HTML 实体解码，杜绝空壳假绿。
 */
import fs from 'node:fs'
import path from 'node:path'

function buildAllNavPaths() {
  const navSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/constants/navigation.ts'), 'utf8')
  const paths = new Set()
  for (const m of navSrc.matchAll(/path:\s*(?:ROUTE_PATHS\.(\w+)|'([^']+)')/g)) {
    const p =
      m[1] === 'opsSummary'
        ? '/ops/summary'
        : m[1] === 'jobInstances'
          ? '/monitor/job-instances'
          : m[1] === 'schedulerSnapshot'
            ? '/scheduler/snapshot'
            : m[2]
    if (p && p.startsWith('/')) paths.add(p)
  }
  return [...paths]
}

const ALL_NAV_PATHS = buildAllNavPaths()

function rows20(builder) {
  return Array.from({ length: 20 }, (_, idx) => builder(idx + 1))
}

function pageResult(items, url) {
  const u = new URL(url)
  const page = Math.max(1, Number(u.searchParams.get('page') || u.searchParams.get('pageNo') || 1))
  const pageSize = Math.max(1, Number(u.searchParams.get('pageSize') || 15))
  const slice = items.slice((page - 1) * pageSize, page * pageSize)
  return {
    records: slice,
    items: slice,
    list: slice,
    total: items.length,
    totalCount: items.length,
    page,
    pageNo: page,
    pageSize,
    hasMore: page * pageSize < items.length,
  }
}

const NOW_ISO = '2026-12-25T10:00:00Z'
const TODAY = '2026-12-25'

function buildMockPayload(pathname, fullUrl) {
  // 认证与全局元数据
  if (pathname.endsWith('/auth/me')) {
    return {
      username: 'ci-admin',
      displayName: 'CI Admin',
      tenantId: 'ci_mock_2p',
      role: 'ADMIN',
      authorities: ['ROLE_ADMIN', 'ROLE_TENANT_ADMIN', 'ROLE_AUDITOR'],
      permissions: ['ROLE_ADMIN', 'ROLE_TENANT_ADMIN', 'ROLE_AUDITOR'],
      capabilities: ['AI_ASSISTANT_USE'],
      mustChangePassword: false,
      menus: [{ key: 'all', title: 'All', children: ALL_NAV_PATHS.map((p) => ({ path: p, title: p })) }],
    }
  }
  if (pathname.includes('/meta/enums')) {
    return {}
  }
  if (pathname.includes('/system/maintenance')) {
    return { active: false, mode: 'NONE', readOnly: false }
  }
  if (pathname.includes('/system/status')) {
    return { overallStatus: 'HEALTHY', components: [], recentEvents: [], updatedAt: NOW_ISO }
  }
  if (pathname.includes('/ai/capabilities') || pathname.includes('/ai/availability')) {
    return { available: true, enabled: true, imageInput: true }
  }

  // 全平台租户总览
  if (pathname.includes('/ops/platform-overview')) {
    const tenants = Array.from({ length: 7 }, (_, i) => ({
      tenantId: `ci_tenant_0${i + 1}`,
      tenantName: `CI Fixture Tenant 0${i + 1}`,
      status: 'ACTIVE',
      healthLevel: i < 2 ? 'CRITICAL' : i < 4 ? 'WARNING' : 'HEALTHY',
      activeBizDate: TODAY,
      bizDateTotalJobs: i % 2 === 0 ? 10 : 0,
      completedJobs: i % 2 === 0 ? 8 : 0,
      runningJobs: i % 2 === 0 ? 1 : 0,
      failedJobs: i < 2 ? 3 : 0,
      slaBreaches: 0,
      completionRate: i % 2 === 0 ? 80 : 0,
      openAlerts: i * 2,
      pendingApprovals: i,
    }))
    return {
      totalTenants: tenants.length,
      activeTenants: tenants.length,
      criticalTenants: 2,
      warningTenants: 2,
      healthyTenants: 3,
      totalJobsToday: 40,
      completedJobsToday: 32,
      runningJobsToday: 4,
      failedJobsToday: 6,
      openAlerts: 42,
      criticalAlerts: 4,
      slaBreaches: 0,
      pendingApprovals: 21,
      onlineWorkers: 4,
      tenants,
    }
  }

  // 原子执行器 Schema & 运行状态
  if (pathname.includes('/atomic-task-types/schema')) {
    return [
      {
        taskType: 'SQL_ATOMIC',
        displayName: 'SQL Atomic',
        enabledByDefault: true,
        parameters: [{ name: 'sql', type: 'string', required: true, description: 'SQL statement' }],
        securityGates: [{ field: 'readOnly', meaning: 'Only SELECT allowed' }],
      },
      {
        taskType: 'HTTP_ATOMIC',
        displayName: 'HTTP Atomic',
        enabledByDefault: true,
        parameters: [{ name: 'url', type: 'string', required: true, description: 'Target URL' }],
        securityGates: [{ field: 'allowlist', meaning: 'Must match host allowlist' }],
      },
    ]
  }
  if (pathname.includes('/ops/atomic-runtime-status')) {
    return {
      capturedAt: NOW_ISO,
      executors: [
        { taskType: 'SQL_ATOMIC', enabled: true, healthy: true, activeCount: 1 },
        { taskType: 'HTTP_ATOMIC', enabled: true, healthy: true, activeCount: 0 },
      ],
    }
  }
  if (
    pathname.includes('/notifications/event-catalog') ||
    pathname.includes('/event-catalog/event-types')
  ) {
    return [
      {
        eventType: 'JOB_FAILED',
        code: 'JOB_FAILED',
        category: 'JOB',
        defaultSeverity: 'CRITICAL',
        description: 'Job execution failed',
        schema: '{}',
      },
    ]
  }
  if (pathname.includes('/event-catalog/topics')) {
    return [
      {
        topic: 'batch.events',
        name: 'batch.events',
        description: 'Batch platform events',
        partitions: '6',
        replicationFactor: '3',
      },
    ]
  }
  if (pathname.includes('/scheduler/status')) {
    return { status: 'RUNNING', paused: false }
  }
  if (pathname.includes('/notifications/route-preview')) {
    return { matchedRules: [], matchedChannels: [], suppressedReason: null }
  }
  if (pathname.includes('/notifications/channels') && !pathname.includes('/webhooks')) {
    return rows20((i) => ({
      channelCode: `ci_ch_${String(i).padStart(2, '0')}`,
      channelName: `CI 通知渠道 ${String(i).padStart(2, '0')}`,
      channelType: 'WEBHOOK',
      enabled: true,
      createdAt: NOW_ISO,
    }))
  }

  // 调度快照历史 & 调度快照
  if (pathname.endsWith('/scheduler/snapshot/history')) {
    return []
  }
  if (pathname.includes('/scheduler/snapshot')) {
    const queues = rows20((i) => ({
      queueCode: `ci_queue_settlement_${String(i).padStart(2, '0')}`,
      fairShareGroup: `fg_core_${(i % 3) + 1}`,
      fairShareWeight: (i % 4) + 1,
      activeJobs: i % 5,
      maxRunningJobs: 10,
      effectiveMaxRunningJobs: 10,
      activePartitions: i % 4 === 0 ? 0 : 4,
      maxRunningPartitions: i % 4 === 0 ? 0 : 20,
      burstLimit: 4,
      quotaBurstRemaining: 2,
      quotaBurstPeakBorrowed: 2,
      groupSharedMaxRunningJobs: 16,
      quotaResetPolicy: 'NONE',
      quotaResetWindowExpiresAt: NOW_ISO,
    }))
    return {
      capturedAt: NOW_ISO,
      paused: false,
      offlineWorkers: 0,
      drainingWorkers: 0,
      queues,
      policies: queues.slice(0, 5).map((q, i) => ({
        tenantId: 'ci_mock_2p',
        fairShareWeight: i + 1,
        activeJobs: 2,
        activePartitions: 4,
        effectiveTenantJobCap: 20,
        maxRunningJobsPerTenant: 20,
        effectiveTenantPartitionCap: 40,
        burstLimit: 4,
        partitionBurstLimit: 8,
        quotaBurstRemaining: 2,
        quotaBurstPeakBorrowed: 1,
        groupSharedMaxRunningJobs: 16,
        quotaResetWindowExpiresAt: NOW_ISO,
      })),
      workers: [],
    }
  }

  // 20 行满载列表路由
  if (pathname.includes('/tenants')) {
    const items = rows20((i) => ({
      id: i,
      tenantId: i === 1 ? 'ci_mock_2p' : `ci_tenant_${String(i).padStart(2, '0')}`,
      tenantName: `CI 验收租户 ${String(i).padStart(2, '0')}`,
      status: i % 6 === 0 ? 'SUSPENDED' : 'ACTIVE',
      allowSharedWorkerFallback: i % 3 !== 0,
      createdBy: 'ci-admin',
      createdAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/job-definitions') || pathname.includes('/jobs/definitions')) {
    const items = rows20((i) => ({
      id: i,
      tenantId: 'ci_mock_2p',
      jobCode: `CI_JOB_SETTLEMENT_${String(i).padStart(2, '0')}`,
      jobName: `清算对账作业示例 ${String(i).padStart(2, '0')}`,
      jobType: i % 3 === 0 ? 'BUNDLE_DISPATCH' : 'IMPORT',
      scheduleType: i % 2 === 0 ? 'CRON' : 'FIXED_RATE',
      scheduleExpr: i % 2 === 0 ? '0 0 2 * * ?' : '300',
      workerGroup: `wg_core_${(i % 3) + 1}`,
      queueCode: `ci_queue_settlement_${String(i).padStart(2, '0')}`,
      enabled: i % 5 !== 0,
      startGraceSeconds: i % 2 === 0 ? 300 : 0,
      startGraceSeverity: 'WARN',
      softRuntimeSeconds: i % 3 === 0 ? 600 : 0,
      softRuntimeSeverity: 'WARN',
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/job-step-instances') || pathname.includes('/job-steps')) {
    const items = rows20((i) => ({
      id: i,
      jobInstanceId: 1000 + i,
      stepCode: `STEP_VALIDATE_${String(i).padStart(2, '0')}`,
      stepType: 'SQL_ATOMIC',
      stepStatus: i % 4 === 0 ? 'FAILED' : 'SUCCESS',
      retryCount: i % 3,
      startedAt: NOW_ISO,
      finishedAt: NOW_ISO,
      errorCode: i % 4 === 0 ? 'EXPORT_GENERATE_FAILED' : null,
      errorMessage:
        i % 4 === 0
          ? 'bad SQL grammar [SELECT 1 FROM biz.customer WHERE base.&amp;quot;id&amp;quot; IS NULL LIMIT 1]'
          : null,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/job-instances') || pathname.includes('/instances')) {
    const items = rows20((i) => ({
      id: 1000 + i,
      instanceNo: `CI-INST-20261225-${String(i).padStart(3, '0')}`,
      jobCode: `CI_JOB_SETTLEMENT_${String(i).padStart(2, '0')}`,
      bizDate: TODAY,
      instanceStatus: i % 4 === 0 ? 'FAILED' : i % 4 === 1 ? 'SUCCESS' : 'RUNNING',
      triggerType: 'MANUAL',
      traceId: `abcdef0123456789abcdef012345${String(i).padStart(4, '0')}`,
      startedAt: NOW_ISO,
      finishedAt: i % 4 <= 1 ? NOW_ISO : null,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/workflow-runs') || pathname.includes('/workflows/runs')) {
    const items = rows20((i) => ({
      id: 2000 + i,
      workflowDefinitionId: i,
      workflowCode: `CI_WF_PIPELINE_${String(i).padStart(2, '0')}`,
      bizDate: TODAY,
      runStatus: i % 4 === 0 ? 'FAILED' : 'SUCCESS',
      currentNodeCode: `NODE_STEP_${String(i).padStart(2, '0')}`,
      traceId: `fedcba9876543210fedcba987654${String(i).padStart(4, '0')}`,
      startedAt: NOW_ISO,
      finishedAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/dead-letters')) {
    const items = rows20((i) => ({
      id: 3000 + i,
      sourceType: 'JOB_PARTITION',
      sourceId: 700000 + i,
      deadLetterReason:
        'EXPORT_GENERATE_FAILED: PreparedStatementCallback; bad SQL grammar [SELECT 1 FROM biz.customer WHERE base.&amp;quot;id&amp;quot; IS NULL LIMIT 1]',
      replayStatus: i % 3 === 0 ? 'NEW' : 'SUCCESS',
      replayCount: i % 3,
      createdAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/config-change-logs') || pathname.includes('/change-logs')) {
    return rows20((i) => ({
      id: i,
      configType: 'RESOURCE_QUEUE',
      configKey: `ci_release_long_config_key_${String(i).padStart(2, '0')}`,
      versionNo: i,
      changeAction: 'CREATE',
      changeResult: i % 5 === 0 ? 'FAILED' : 'SUCCESS',
      operatorType: 'API',
      operatorId: 'ci-admin',
      createdAt: NOW_ISO,
      changeSummaryJson: JSON.stringify({ maxRunningJobs: 10 + i, enabled: true }),
    }))
  }

  if (pathname.includes('/files')) {
    const items = rows20((i) => ({
      id: 4000 + i,
      fileCode: `CI_FILE_${String(i).padStart(2, '0')}`,
      fileName: `ci_settlement_20261225_${String(i).padStart(2, '0')}.csv`,
      bizType: 'CUSTOMER_SETTLEMENT',
      fileStatus: i % 4 === 0 ? 'FAILED' : 'DISPATCHED',
      fileSizeBytes: 10240 * i,
      bizDate: TODAY,
      createdAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/alerts')) {
    const items = rows20((i) => ({
      id: 5000 + i,
      alertType: 'JOB_EXECUTION_FAILED',
      severity: i % 3 === 0 ? 'CRITICAL' : 'WARN',
      title: `CI 验收告警：清算作业分区失败 #${String(i).padStart(2, '0')}`,
      status: i % 3 === 0 ? 'OPEN' : 'ACKED',
      occurrenceCount: i,
      lastSeenAt: NOW_ISO,
      createdAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  if (pathname.includes('/triggers')) {
    return rows20((i) => ({
      workflowCode: `CI_WF_TRIGGER_${String(i).padStart(2, '0')}`,
      triggerStatus: i % 2 === 0 ? 'UNREGISTERED' : 'ACTIVE',
      scheduleType: i % 2 === 0 ? 'CRON' : 'FIXED_RATE',
      scheduleExpression: i % 2 === 0 ? '0 0 2 * * ?' : '300',
      nextFireTime: i % 2 === 0 ? null : NOW_ISO,
    }))
  }

  if (pathname.includes('/audits') || pathname.includes('/operation-audits')) {
    const items = rows20((i) => ({
      id: 6000 + i,
      aggregateType: 'JOB_DEFINITION',
      aggregateId: `CI_RES_${String(i).padStart(2, '0')}`,
      action: 'UPDATE',
      operatorId: 'ci-admin',
      result: 'SUCCESS',
      traceId: `1234567890abcdef1234567890ab${String(i).padStart(4, '0')}`,
      createdAt: NOW_ISO,
    }))
    return pageResult(items, fullUrl)
  }

  // 兜底：未知 GET 接口返回安全空分页结构，避免 404/500 报错
  return { records: [], items: [], list: [], total: 0, page: 1, pageSize: 15 }
}

/** 为 Playwright BrowserContext 挂载全量无后端 2 页满载 Mock 路由。 */
export async function attachUi2PageMocks(context) {
  await context.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const req = route.request()
      const url = req.url()
      if (req.method() !== 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
        return
      }
      const pathname = new URL(url).pathname
      const payload = buildMockPayload(pathname, url)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      })
    },
  )
}
