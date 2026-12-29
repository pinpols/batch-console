// @ts-check
/**
 * 关键业务路径的确定性 Mock Playwright 配置（用于 L3/API PR 前移回归）。
 *
 * 覆盖登录守卫、租户切换缓存隔离、作业定义、工作流、实例监控、审批与审计查询；
 * 不依赖真实后端，不能替代 Staging 真环境验收。
 */
const { defineConfig, devices } = require('@playwright/test')
const { FRONTEND_BASE_URL } = require('./e2e/config.cjs')
const frontendUrl = new URL(FRONTEND_BASE_URL)

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: 'critical-business-mock.spec.ts',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [
    ['list'],
    [
      'json',
      {
        outputFile:
          process.env.CRITICAL_MOCK_E2E_REPORT ||
          'playwright-report/critical-business-mock-results.json',
      },
    ],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: FRONTEND_BASE_URL,
    viewport: { width: 1280, height: 720 },
    storageState: { cookies: [], origins: [] },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer:
    process.env.E2E_BASE_URL || process.env.PLAYWRIGHT_BASE_URL
      ? undefined
      : {
          command: `npm run dev -- --host ${frontendUrl.hostname}`,
          url: `${FRONTEND_BASE_URL}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
})
