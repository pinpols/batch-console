// @ts-check
const { defineConfig, devices } = require('@playwright/test')

const { FRONTEND_BASE_URL: baseURL } = require('./e2e/config.cjs')

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  testIgnore: ['**/visual-regression.spec.ts'],
  // 每次运行前刷新 token + 上传 seed 到 ta/tb/tc（非 CI 也执行，避免 storageState 过期）
  globalSetup:
    process.env.E2E_SKIP_GLOBAL_SETUP === '1'
      ? undefined
      : require.resolve('./e2e/global-setup.cjs'),
  // 跑完后调 admin 清理端点删 e2e-* 残留(集中清理,所有 spec 不用各自补 afterAll)。
  // BC_E2E_SKIP_TEARDOWN=1 可临时关(调试用,留现场分析)。
  globalTeardown:
    process.env.E2E_SKIP_GLOBAL_SETUP === '1'
      ? undefined
      : require.resolve('./e2e/global-teardown.cjs'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // 本地 4-worker 并发对 dev server 压力大,单次 flake 概率不可忽略;给 1 次重试兜底偶发(真 bug 仍然必然失败)
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : undefined,
  bail: 0,
  // 单个测试 45s(从 25s 调大):dev server 在并发跑时单个路由首次编译/拉数可达 ~20s,
  // 加上 list + drill + tab 巡检的多跳预算,25s 太紧
  timeout: 45_000,
  expect: { timeout: 8_000 },
  // 全局兜底:本地 dev 60 min(suite 已增至 749 tests,workers=2 需要 ~40 min)
  // 原 3min → 30min → 60min
  globalTimeout: 3_600_000,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
    [
      'json',
      { outputFile: process.env.PLAYWRIGHT_JSON_REPORT_PATH || 'playwright-report/results.json' },
    ],
  ],
  use: {
    baseURL,
    storageState: 'e2e/.auth/user.json',
    // 4-worker 并发对 dev server + backend 的压力较大，偶发 page.goto 10s
    // 和 click 5s 超时都不是代码 bug；给出更稳的预算
    navigationTimeout: 15_000,
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  // D 档:多浏览器矩阵。默认只跑 chromium(本地 dev 友好);
  // 设 CROSS_BROWSER=1 启用 firefox + webkit + mobile-chrome。
  // release pre-flight 用 `CROSS_BROWSER=1 npx playwright test --grep "@cross-browser"`。
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(process.env.CROSS_BROWSER === '1'
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
          { name: 'mobile-chrome', use: { ...devices['Pixel 5'] } },
        ]
      : []),
  ],
  webServer:
    process.env.E2E_TARGET_ENV === 'staging'
      ? undefined
      : {
          command: 'npm run dev',
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
})
