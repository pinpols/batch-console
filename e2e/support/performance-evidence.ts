import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Page } from '@playwright/test'

/** 写入长稳与性能证据 JSON，供完整 CI / 定时任务保存候选版本与对照基线。 */
export async function writePerformanceEvidence(
  page: Page,
  fileName: string,
  payload: Record<string, unknown>,
): Promise<void> {
  let version: unknown = null
  try {
    version = await page.evaluate(async () => {
      const response = await fetch('/version.json')
      return response.ok ? response.json() : null
    })
  } catch {
    // 版本端点不可用不阻断业务测试，但证据中保留 null 供人工识别。
  }
  const directory = resolve(process.env.RELIABILITY_EVIDENCE_DIR || 'playwright-report/reliability')
  const target = join(directory, fileName)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(
    target,
    `${JSON.stringify({ recordedAt: new Date().toISOString(), version, ...payload }, null, 2)}\n`,
  )
}
