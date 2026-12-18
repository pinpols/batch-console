import { STORAGE_KEYS } from './support/storage'
import { randomUUID } from 'node:crypto'
import { expect, test } from './support/app'
import { installE2eLocale } from './support/i18n'

test.use({ storageState: { cookies: [], origins: [] } })
test.skip(process.env.E2E_AI_LIVE !== '1', 'Requires a backend with AI and persistence enabled')

test('AI conversation survives reload and can be deleted', async ({ page }) => {
  const username = process.env.E2E_AI_USERNAME
  const password = process.env.E2E_AI_PASSWORD
  if (!username || !password) throw new Error('E2E_AI_USERNAME and E2E_AI_PASSWORD are required')

  const login = await page.request.post('/api/console/auth/login', {
    headers: { 'X-Tenant-Id': 'system' },
    data: { username, password },
  })
  expect(login.status()).toBe(200)
  const csrfProbe = await page.request.post('/api/console/queries/usage-summary', {
    headers: { 'X-Tenant-Id': 'ta' },
  })
  expect(csrfProbe.status(), 'AI live test requires CSRF enforcement').toBe(403)

  await installE2eLocale(page)
  await page.addInitScript((keys) => {
    localStorage.setItem(keys.session, '1')
    localStorage.setItem(keys.tenantId, 'ta')
    localStorage.setItem(keys.onboardingDone, '1')
  }, STORAGE_KEYS)
  await page.goto('/system/ai-chat')
  await expect(page.locator('.composer__editor textarea')).toBeVisible()

  let sessionId: string | undefined
  try {
    const prompt = `查询批量调度运行概况 e2e-${randomUUID()}`
    await page.locator('.composer__editor textarea').fill(prompt)
    const chatResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/console/ai/chat/stream') &&
        response.request().method() === 'POST',
    )
    await page.getByRole('button', { name: '发送' }).click()
    const response = await chatResponse
    expect(response.status()).toBe(200)
    // Chromium CDP 不保留 text/event-stream 流式响应体，改以界面终态与会话列表接口核对落库结果
    await expect(page.getByRole('status').filter({ hasText: '已完成' })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.locator('.bubble--user .bubble__body')).toHaveText(prompt)
    const answer = page.locator('.bubble--assistant .bubble__body')
    await expect(answer).not.toBeEmpty()
    const renderedAnswer = ((await answer.textContent()) ?? '').trim()

    const listResp = await page.request.get('/api/console/ai/conversations?tenantId=ta&limit=10', {
      headers: { 'X-Tenant-Id': 'ta' },
    })
    expect(listResp.status()).toBe(200)
    const listJson = (await listResp.json()) as {
      data?:
        | Array<{ id?: string; sessionId?: string; conversationId?: string; title?: string }>
        | { items?: Array<{ id?: string; sessionId?: string; conversationId?: string; title?: string }> }
    }
    const items = Array.isArray(listJson.data) ? listJson.data : (listJson.data?.items ?? [])
    const matched = items.find((item) => item.title?.includes(prompt.slice(-12))) ?? items[0]
    sessionId = matched?.id ?? matched?.sessionId ?? matched?.conversationId
    expect(sessionId).toBeTruthy()

    await page.reload()
    const conversation = page.locator(
      `.conversation-list__item[data-conversation-id="${sessionId}"]`,
    )
    const toggleSidebar = page.getByRole('button', { name: '展开或收起会话列表' })
    await expect(toggleSidebar).toBeVisible()
    if (!(await conversation.isVisible())) {
      await toggleSidebar.click()
    }
    await expect(conversation).toBeVisible()
    await conversation.locator('.conversation-list__open').click()
    await expect(page.locator('.bubble--user .bubble__body')).toHaveText(prompt)
    await expect(page.locator('.bubble--assistant .bubble__body')).toHaveText(renderedAnswer)

    await conversation.getByRole('button', { name: '删除会话' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '确定' }).click()
    await expect(conversation).toHaveCount(0)
  } finally {
    if (sessionId) {
      const xsrf = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')
      const cleanup = await page.request.delete(`/api/console/ai/conversations/${sessionId}`, {
        headers: {
          'X-Tenant-Id': 'ta',
          'X-XSRF-TOKEN': xsrf?.value ?? '',
          'Idempotency-Key': randomUUID(),
        },
      })
      expect([200, 404], `cleanup conversation ${sessionId}`).toContain(cleanup.status())
    }
  }
})
