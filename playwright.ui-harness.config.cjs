// @ts-check
/**
 * 无后端 UI 几何、主题与无障碍不变量巡检 Harness 的独立 Playwright 配置。
 *
 * 特点：
 * - 完全基于确定性 Mock Console API，不依赖后端服务或 PostgreSQL；
 * - 默认复用已运行的前端 dev server，否则自动拉起本地 Vite 服务；
 * - 结果同时输出终端列表与 playwright-report/ui-harness-results.json。
 */
const { defineConfig, devices } = require('@playwright/test')
const { FRONTEND_BASE_URL } = require('./e2e/config.cjs')

const usePreview = process.env.UI_HARNESS_USE_PREVIEW === '1'
const serverCommand =
  process.env.UI_HARNESS_SERVER_CMD ||
  (usePreview
    ? 'npx vite preview --host 127.0.0.1 --port 5173 --strictPort'
    : 'npm run dev -- --host 127.0.0.1')

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: 'ui-invariant-harness.spec.ts',
  // 全量模式覆盖所有桌面路由 × 多视口、R4 全组合矩阵与移动端路由，预留足够执行时间。
  timeout: 600_000,
  retries: 0,
  workers: 1,
  reporter: [
    ['list'],
    [
      'json',
      {
        outputFile: process.env.UI_HARNESS_REPORT || 'playwright-report/ui-harness-results.json',
      },
    ],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: FRONTEND_BASE_URL,
    viewport: { width: 1280, height: 720 },
    storageState: { cookies: [], origins: [] },
  },
  webServer:
    process.env.E2E_BASE_URL || process.env.PLAYWRIGHT_BASE_URL
      ? undefined
      : {
          command: serverCommand,
          url: `${FRONTEND_BASE_URL}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
})
