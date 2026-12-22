import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { STORAGE_KEYS, seedBrowserStorage } from './storage'

/** 在确定性 Mock 场景中启用 telemetry，仅用于读取任务性能事件。 */
export async function enableTaskPerformanceTelemetry(page: Page): Promise<void> {
  await seedBrowserStorage(page, { telemetry: 'on' })
}

/** 主动落盘 logger 缓冲后读取任务性能事件，避免等待 10 秒持久化定时器。 */
export async function readTaskPerformanceEntries(page: Page): Promise<unknown[]> {
  await page.evaluate(() => window.dispatchEvent(new Event('beforeunload')))
  const raw = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEYS.operationLog)
  if (!raw) return []
  const parsed = JSON.parse(raw) as { entries?: Array<{ name?: string }> }
  const entries = Array.isArray(parsed.entries) ? parsed.entries : []
  return entries.filter((entry) => typeof entry.name === 'string' && entry.name.startsWith('task-perf:'))
}

/** 将本次场景的任务性能事件写入独立 JSON，供汇总脚本按版本、设备与网络统计。 */
export async function writeTaskPerformanceEntries(page: Page, fileName: string): Promise<void> {
  const directory = resolve(process.env.TASK_PERFORMANCE_OUTPUT_DIR || 'playwright-report/task-performance')
  const target = join(directory, fileName)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, `${JSON.stringify(await readTaskPerformanceEntries(page), null, 2)}\n`)
}
