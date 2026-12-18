import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { expect, test } from './support/app'
import { installE2eLocale } from './support/i18n'
import { STORAGE_KEYS } from './support/storage'

test.use({ storageState: { cookies: [], origins: [] } })
test.skip(
  process.env.E2E_AI_CONCURRENCY_RATELIMIT !== '1',
  'Requires local Console API pointed at controlled loopback OpenAI-compatible stub (set E2E_AI_CONCURRENCY_RATELIMIT=1)',
)

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function writeOpenAiSse(res: ServerResponse, model: string, content: string): void {
  const created = Math.floor(Date.now() / 1000)
  const chunk1 = {
    id: `chatcmpl-${randomUUID()}`,
    object: 'chat.completion.chunk',
    created,
    model,
    choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }],
  }
  const chunk2 = {
    id: chunk1.id,
    object: 'chat.completion.chunk',
    created,
    model,
    choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
    usage: { prompt_tokens: 18, completion_tokens: 12, total_tokens: 30 },
  }
  res.write(`data: ${JSON.stringify(chunk1)}\n\n`)
  res.write(`data: ${JSON.stringify(chunk2)}\n\n`)
  res.write('data: [DONE]\n\n')
  res.end()
}

function writeOpenAiJson(res: ServerResponse, model: string, content: string): void {
  const created = Math.floor(Date.now() / 1000)
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(
    JSON.stringify({
      id: `chatcmpl-${randomUUID()}`,
      object: 'chat.completion',
      created,
      model,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 18, completion_tokens: 12, total_tokens: 30 },
    }),
  )
}

function startControlledModelStub(port: number) {
  const stats = { slowCalls: 0, slowCompleted: 0, fastCalls: 0, fastCompleted: 0, rateLimitCalls: 0 }
  const server = createServer(async (req, res) => {
    const raw = await readBody(req)
    let parsed: { model?: string; stream?: boolean; messages?: Array<{ content?: unknown }> } = {}
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = {}
    }
    const model = parsed.model ?? 'stub-model'
    const messages = parsed.messages ?? []
    const lastUserMessage = [...messages].reverse().find((m) => (m as { role?: string }).role === 'user')
    const latestText =
      lastUserMessage != null
        ? typeof lastUserMessage.content === 'string'
          ? lastUserMessage.content
          : JSON.stringify(lastUserMessage.content ?? '')
        : messages
            .map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '')))
            .join('\n')

    if (latestText.includes('TRIGGER_429') && !latestText.includes('FAST_BETA')) {
      stats.rateLimitCalls += 1
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '1' })
      res.end(
        JSON.stringify({
          error: {
            message: 'Simulated upstream provider 429 rate limit exceeded',
            type: 'rate_limit_error',
            code: 'rate_limit_exceeded',
          },
        }),
      )
      return
    }

    const isSlow = latestText.includes('SLOW_ALPHA')
    const reply = isSlow
      ? '批量调度慢流分析完成：ALPHA_CONCURRENT_OK（请核查作业实例状态与分区日志）。'
      : '批量调度快流分析完成：BETA_CONCURRENT_OK（当前队列与调度器水位正常）。'
    if (isSlow) {
      stats.slowCalls += 1
    } else {
      stats.fastCalls += 1
    }

    if (parsed.stream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
      if (isSlow) {
        const created = Math.floor(Date.now() / 1000)
        res.write(
          `data: ${JSON.stringify({
            id: `chatcmpl-${randomUUID()}`,
            object: 'chat.completion.chunk',
            created,
            model,
            choices: [
              { index: 0, delta: { role: 'assistant', content: '正在核对慢流数据...' }, finish_reason: null },
            ],
          })}\n\n`,
        )
        await new Promise((resolve) => setTimeout(resolve, 1800))
      }
      writeOpenAiSse(res, model, reply)
      if (isSlow) stats.slowCompleted += 1
      else stats.fastCompleted += 1
    } else {
      if (isSlow) {
        await new Promise((resolve) => setTimeout(resolve, 1500))
      }
      writeOpenAiJson(res, model, reply)
      if (isSlow) stats.slowCompleted += 1
      else stats.fastCompleted += 1
    }
  })

  return {
    stats,
    async start() {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '127.0.0.1', () => {
          server.off('error', reject)
          resolve()
        })
      })
    },
    async stop() {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

test('FE-AI-3 & FE-AI-4 controlled local stub: concurrent multi-session streaming + provider 429 recovery', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const username = process.env.E2E_AI_USERNAME ?? process.env.E2E_USERNAME ?? 'admin'
  const password = process.env.E2E_AI_PASSWORD ?? process.env.E2E_PASSWORD ?? 'admin123'
  const stubPort = Number(process.env.E2E_AI_MODEL_STUB_PORT ?? '18183')
  const stub = startControlledModelStub(stubPort)
  await stub.start()

  const createdSessionIds: string[] = []
  try {
    await installE2eLocale(page)
    await page.addInitScript((keys) => {
      localStorage.setItem(keys.tenantId, 'ta')
      localStorage.setItem(keys.onboardingDone, '1')
    }, STORAGE_KEYS)

    // 通过浏览器登录表单认证，避免 JWT UA 绑定漂移
    await page.goto('/login')
    await page.getByPlaceholder('请输入租户账号').fill(username)
    await page.getByPlaceholder('请输入租户密码').fill(password)
    const loginRespPromise = page.waitForResponse(
      (res) => res.url().endsWith('/api/console/auth/login') && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: '登录' }).click()
    const loginResp = await loginRespPromise
    expect(loginResp.status()).toBe(200)
    await page.waitForURL((url) => !url.pathname.startsWith('/login'))

    await page.goto('/system/ai-chat')
    await expect(page.locator('.composer__editor textarea')).toBeVisible()

    // ── Case 1: FE-AI-3 并发多会话后台流式隔离 ─────────────────────
    const activeTenant = await page.evaluate(
      (key) => localStorage.getItem(key) || 'system',
      STORAGE_KEYS.tenantId,
    )
    const markerA = `e2eA-${randomUUID().slice(0, 6)}`
    const markerB = `e2eB-${randomUUID().slice(0, 6)}`
    const promptA = `${markerA} SLOW_ALPHA 查询批量调度作业状态`
    const promptB = `${markerB} FAST_BETA 查询批量调度作业状态`

    const streamAPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/console/ai/chat/stream') &&
        res.request().method() === 'POST' &&
        (res.request().postData() ?? '').includes('SLOW_ALPHA'),
    )
    await page.locator('.composer__editor textarea').fill(promptA)
    await page.getByRole('button', { name: '发送' }).click()

    // 在会话 A 仍在流式生成期间，点击「新会话」将 A 切入后台并立即发送会话 B
    await page.getByRole('button', { name: /新会话/ }).click()
    await expect(page.locator('.composer__editor textarea')).toBeEnabled()

    const streamBPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/console/ai/chat/stream') &&
        res.request().method() === 'POST' &&
        (res.request().postData() ?? '').includes('FAST_BETA'),
    )
    await page.locator('.composer__editor textarea').fill(promptB)
    await page.getByRole('button', { name: '发送' }).click()

    const [respA, respB] = await Promise.all([streamAPromise, streamBPromise])
    expect(respA.status()).toBe(200)
    expect(respB.status()).toBe(200)

    // 会话 B 视图只包含 BETA 回复，不串入 ALPHA 内容
    await expect(page.locator('.bubble--assistant .bubble__body').last()).toContainText(
      'BETA_CONCURRENT_OK',
    )
    await expect(page.locator('.bubble--assistant .bubble__body').last()).not.toContainText(
      'ALPHA_CONCURRENT_OK',
    )

    // 等待后台慢流 A 也在受控模型桩侧完成并落库
    await expect.poll(() => stub.stats.slowCompleted, { timeout: 15_000 }).toBeGreaterThanOrEqual(1)
    await expect.poll(() => stub.stats.fastCompleted, { timeout: 15_000 }).toBeGreaterThanOrEqual(1)

    // 通过浏览器同源会话列表接口查回 A、B 两条独立落库会话（复用浏览器 UA 与 HttpOnly Cookie）
    let sessionIdA = ''
    let sessionIdB = ''
    await expect
      .poll(
        async () => {
          const items = await page.evaluate(async (tenant) => {
            const resp = await fetch('/api/console/ai/conversations?limit=20', {
              headers: { 'X-Tenant-Id': tenant },
            })
            if (!resp.ok) return []
            const json = (await resp.json()) as {
              data?: Array<{ id?: string; title?: string }>
            }
            return json.data ?? []
          }, activeTenant)
          const matchA = items.find((item) => (item.title ?? '').includes(markerA))
          const matchB = items.find((item) => (item.title ?? '').includes(markerB))
          sessionIdA = matchA?.id ?? ''
          sessionIdB = matchB?.id ?? ''
          return Boolean(sessionIdA && sessionIdB && sessionIdA !== sessionIdB)
        },
        { timeout: 15_000 },
      )
      .toBe(true)
    createdSessionIds.push(sessionIdA, sessionIdB)

    // 刷新后展开会话列表并打开会话 A，确认后台流已完整落库且无跨会话污染
    await page.reload()
    const convAItem = page.locator(
      `.conversation-list__item[data-conversation-id="${sessionIdA}"]`,
    )
    if (!(await convAItem.isVisible())) {
      await page.getByRole('button', { name: '展开或收起会话列表' }).first().click()
    }
    await expect(convAItem).toBeVisible()
    await convAItem.locator('.conversation-list__open').click()
    await expect(page.locator('.bubble--assistant .bubble__body').last()).toContainText(
      'ALPHA_CONCURRENT_OK',
    )
    await expect(page.locator('.bubble--assistant .bubble__body').last()).not.toContainText(
      'BETA_CONCURRENT_OK',
    )

    // ── Case 2: FE-AI-4 受控模型返回 429 限流失败与草稿保留 + 恢复 ───
    await page.getByRole('button', { name: /新会话/ }).click()
    const marker429 = `e2e429-${randomUUID().slice(0, 6)}`
    const prompt429 = `${marker429} TRIGGER_429 查询批量调度作业状态`
    const stream429Promise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/console/ai/chat/stream') &&
        res.request().method() === 'POST' &&
        (res.request().postData() ?? '').includes('TRIGGER_429'),
    )
    await page.locator('.composer__editor textarea').fill(prompt429)
    await page.getByRole('button', { name: '发送' }).click()
    const resp429 = await stream429Promise
    expect(resp429.status()).toBe(200)
    await expect.poll(() => stub.stats.rateLimitCalls, { timeout: 15_000 }).toBeGreaterThan(0)
    await expect(page.getByRole('status').filter({ hasText: '处理失败' }).first()).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.locator('.composer__editor textarea')).toHaveValue(prompt429)

    // 紧接着发送正常请求，验证从 429 故障立即恢复
    const promptRecover = `查询批量调度作业状态 FAST_BETA recover-${randomUUID().slice(0, 8)}`
    const recoverPromise = page.waitForResponse(
      (res) =>
        res.url().endsWith('/api/console/ai/chat/stream') &&
        res.request().method() === 'POST' &&
        (res.request().postData() ?? '').includes('recover-'),
    )
    await page.locator('.composer__editor textarea').fill(promptRecover)
    await page.getByRole('button', { name: '发送' }).click()
    const respRecover = await recoverPromise
    expect(respRecover.status()).toBe(200)
    await expect(page.locator('.bubble--assistant .bubble__body').last()).toContainText(
      'BETA_CONCURRENT_OK',
      { timeout: 15_000 },
    )

    // 记录 429 会话 ID 以便清理
    const finalItems = await page.evaluate(async (tenant) => {
      const resp = await fetch('/api/console/ai/conversations?limit=20', {
        headers: { 'X-Tenant-Id': tenant },
      })
      if (!resp.ok) return []
      const json = (await resp.json()) as {
        data?: Array<{ id?: string; title?: string }>
      }
      return json.data ?? []
    }, activeTenant)
    for (const item of finalItems) {
      if (item.id && (item.title ?? '').includes(marker429)) {
        createdSessionIds.push(item.id)
      }
    }
  } finally {
    await stub.stop()
    const xsrf = (await page.context().cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')
    const ids = Array.from(new Set(createdSessionIds))
    if (ids.length > 0 && !page.isClosed()) {
      const tenantForCleanup = await page.evaluate(
        (key) => localStorage.getItem(key) || 'system',
        STORAGE_KEYS.tenantId,
      )
      await page.evaluate(
        async ({ sessionIds, token, tenant }) => {
          for (const id of sessionIds) {
            await fetch(`/api/console/ai/conversations/${id}`, {
              method: 'DELETE',
              headers: {
                'X-Tenant-Id': tenant,
                'X-XSRF-TOKEN': token,
                'Idempotency-Key': crypto.randomUUID(),
              },
            })
          }
        },
        { sessionIds: ids, token: xsrf?.value ?? '', tenant: tenantForCleanup },
      )
    }
  }
})
