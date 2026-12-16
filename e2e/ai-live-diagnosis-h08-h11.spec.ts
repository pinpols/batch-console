import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { csrfHeaders, expect, test } from './support/app'
import { installE2eLocale } from './support/i18n'

test.skip(
  process.env.E2E_AI_HARNESS_LIVE !== '1',
  'Requires live local Console API with V401 migration applied (set E2E_AI_HARNESS_LIVE=1)',
)

function runLocalPgSql(sql: string): void {
  const pgContainer = process.env.E2E_PG_CONTAINER
  if (!pgContainer) return
  execFileSync(
    'docker',
    [
      'exec',
      pgContainer,
      'psql',
      '-U',
      process.env.BATCH_PLATFORM_DB_USERNAME ?? 'batch_user',
      '-d',
      process.env.E2E_AI_DB_NAME ?? 'batch_platform',
      '-X',
      '-v',
      'ON_ERROR_STOP=1',
      '-Atqc',
      sql,
    ],
    { stdio: 'pipe' },
  )
}

function cleanupE2eRows(
  snapshotRef: string | null,
  createdReleaseId: string | null,
  createdReleaseKey: string | null,
): void {
  const statements: string[] = ["SELECT set_config('app.tenant_id', 'ta', true);"]
  if (snapshotRef) {
    if (!/^[A-Za-z0-9_.:-]{4,128}$/.test(snapshotRef)) {
      throw new Error(`Unsafe snapshotRef for cleanup: ${snapshotRef}`)
    }
    statements.push(
      `DELETE FROM batch.console_ai_diagnosis_feedback WHERE tenant_id = 'ta' AND snapshot_ref = '${snapshotRef}';`,
    )
  }
  if (createdReleaseKey) {
    if (!/^e2e-diag-h08-[0-9a-f-]{8,}$/.test(createdReleaseKey)) {
      throw new Error(`Unsafe releaseKey for cleanup: ${createdReleaseKey}`)
    }
    statements.push(
      `DELETE FROM batch.config_change_log WHERE tenant_id = 'ta' AND config_key = '${createdReleaseKey}';`,
    )
  }
  if (createdReleaseId) {
    if (!/^\d+$/.test(createdReleaseId)) {
      throw new Error(`Unsafe releaseId for cleanup: ${createdReleaseId}`)
    }
    statements.push(
      `DELETE FROM batch.config_release WHERE tenant_id = 'ta' AND id = ${createdReleaseId};`,
    )
  }
  if (statements.length > 1) {
    runLocalPgSql(`BEGIN; ${statements.join(' ')} COMMIT;`)
  }
}

test('FE-AI-H08/H09/H10/H11 live end-to-end flow against Console API and PostgreSQL', async ({
  page,
  network,
}) => {
  test.setTimeout(90_000)
  await installE2eLocale(page)

  let submittedSnapshotRef: string | null = null
  let createdReleaseId: string | null = null
  let createdReleaseKey: string | null = null
  try {
    // 1. FE-AI-H09: 首页「今日运行」加载业务日交接只读诊断
    const dailyDiagPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/console/ops/daily-handover/diagnosis-harness') &&
        res.request().method() === 'GET',
    )
    await page.goto('/ops/summary')
    const dailyDiagResp = await dailyDiagPromise
    expect(dailyDiagResp.status()).toBe(200)
    const dailyDiagJson = (await dailyDiagResp.json()) as {
      data?: { available?: boolean; scenario?: string; snapshotRef?: string }
    }
    expect(dailyDiagJson.data?.available).toBe(true)
    expect(dailyDiagJson.data?.scenario).toBe('DAILY_HANDOVER')
    submittedSnapshotRef = dailyDiagJson.data?.snapshotRef ?? null
    expect(submittedSnapshotRef).toBeTruthy()

    const dailyPanel = page.getByTestId('job-instance-diagnosis-panel')
    await expect(dailyPanel).toBeVisible()
    await expect(dailyPanel).toContainText('运行日报交接')

    // 2. FE-AI-H10: 提交结构化有效性反馈（仅受控枚举，无自由文本）
    const feedbackPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/console/ops/diagnosis-harness/feedback') &&
        res.request().method() === 'POST',
    )
    await dailyPanel.getByTestId('diag-feedback-helpful').click()
    await dailyPanel.getByTestId('diag-feedback-reason-ACCURATE_ROOT_CAUSE').click()
    const feedbackResp = await feedbackPromise
    expect(feedbackResp.status()).toBe(200)
    const feedbackJson = (await feedbackResp.json()) as {
      data?: { recorded?: boolean; rating?: string; reasonCode?: string }
    }
    expect(feedbackJson.data?.recorded).toBe(true)
    expect(feedbackJson.data?.rating).toBe('HELPFUL')
    expect(feedbackJson.data?.reasonCode).toBe('ACCURATE_ROOT_CAUSE')
    await expect(dailyPanel.getByTestId('diag-feedback-recorded')).toBeVisible()

    // 3. FE-AI-H08: 配置发布列表（若为空先创建一条临时配置发布单）打开详情抽屉加载配置差异 / Dry-run 诊断
    const csrf = await csrfHeaders(page.request)
    const releaseKey = `e2e-diag-h08-${randomUUID().slice(0, 8)}`
    createdReleaseKey = releaseKey
    const createRes = await page.request.post('/api/console/config/releases', {
      headers: {
        'X-Tenant-Id': 'ta',
        ...csrf,
        'Idempotency-Key': randomUUID(),
      },
      data: {
        tenantId: 'ta',
        configType: 'RESOURCE_QUEUE',
        configKey: releaseKey,
        configName: 'E2E H08 Config Release',
        configPayloadJson: JSON.stringify({
          queueCode: releaseKey,
          queueName: 'E2E H08 Queue',
          queueType: 'MIXED',
          maxRunningJobs: 5,
          maxRunningPartitions: 20,
          maxQps: 10,
          priorityPolicy: 'FIFO',
          fairShareWeight: 1,
          enabled: true,
        }),
        reason: 'e2e-h08',
      },
    })
    expect(createRes.status()).toBe(200)
    const createJson = (await createRes.json()) as { data?: string | number }
    createdReleaseId = createJson.data != null ? String(createJson.data) : null
    expect(createdReleaseId).toBeTruthy()

    const releasesPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/console/config/releases') && res.request().method() === 'GET',
    )
    await page.goto('/config/releases')
    const releasesResp = await releasesPromise
    expect(releasesResp.status()).toBe(200)
    const releasesJson = (await releasesResp.json()) as {
      data?: { items?: Array<{ id?: string | number }> } | Array<{ id?: string | number }>
    }
    const releaseItems = Array.isArray(releasesJson.data)
      ? releasesJson.data
      : (releasesJson.data?.items ?? [])
    expect(releaseItems.length).toBeGreaterThan(0)

    const configDiagPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/console/ops/config-releases/') &&
        res.url().includes('/diagnosis-harness') &&
        res.request().method() === 'GET',
    )
    await page.locator('.cr-panel__actions').getByRole('button', { name: '详情' }).click()
    const configDiagResp = await configDiagPromise
    expect(configDiagResp.status()).toBe(200)
    const configDiagJson = (await configDiagResp.json()) as {
      data?: { available?: boolean; scenario?: string }
    }
    expect(configDiagJson.data?.available).toBe(true)
    expect(configDiagJson.data?.scenario).toBe('CONFIG_RELEASE_DIFF')
    const configPanel = page.getByTestId('job-instance-diagnosis-panel')
    await expect(configPanel).toBeVisible()
    await expect(configPanel).toContainText('配置差异 / Dry-run')

    // 4. FE-AI-H11: AI 审计页展示当前租户成本、诊断反馈质量与审计裁决治理汇总
    const govPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/console/ops/diagnosis-harness/summary') &&
        res.request().method() === 'GET',
    )
    await page.goto('/observability/audit?tab=ai')
    const govResp = await govPromise
    expect(govResp.status()).toBe(200)
    const govJson = (await govResp.json()) as {
      data?: {
        month?: string
        cost?: { costBasis?: string }
        feedback?: { totalFeedback?: number; helpfulCount?: number }
      }
    }
    expect(govJson.data?.month).toBeTruthy()
    expect(govJson.data?.cost?.costBasis).toBe('ESTIMATED_LOCAL_RATE')
    expect(Number(govJson.data?.feedback?.totalFeedback ?? 0)).toBeGreaterThanOrEqual(1)
    expect(Number(govJson.data?.feedback?.helpfulCount ?? 0)).toBeGreaterThanOrEqual(1)

    const govCard = page.getByTestId('ai-governance-summary-card')
    await expect(govCard).toBeVisible()
    await expect(govCard).toContainText('估算')

    network.assertClean('FE-AI-H08..H11 live flow')
  } finally {
    cleanupE2eRows(submittedSnapshotRef, createdReleaseId, createdReleaseKey)
  }
})
