/**
 * 全页面零服务端错误巡检 — D 档 C 任务核心:
 * 把 src/views 下所有路由级页面挨个进一遍,网络层断言每个页面**没有未忽略的 4xx/5xx**。
 * 单页失败不影响其他页面(每页独立 test,失败时 network.log 自动落盘到 test-results/)。
 *
 * 与 smoke.spec.ts 的差别:
 *   - smoke 只断言 page-header / URL,不看网络
 *   - 本 spec 是 network watchdog 全程开,assertClean 兜底
 *   - 包含 list + 详情(若可点)的两段巡检
 */
import { expect, test } from './support/app'
import { enterDemoApp, isVisible, expectPageTitle } from './support/app'

type PageCheck = {
  path: string
  title: string | RegExp
  /** 详情链(若 list 有数据,点第一条进详情) */
  drillFirstRow?: boolean
  /** tab 切换 */
  tabs?: (string | RegExp)[]
  /** 该页面已知/允许的服务端错误 URL 子串(白名单) */
  allowErrors?: (string | RegExp)[]
}

const PAGES: PageCheck[] = [
  // 工作台
  {
    path: '/ops/summary',
    title: '运行概览',
    tabs: [/全平台租户总览/, /今日运行/, /我的待办/, /运行趋势/, /状态分布/, /SLA/],
  },
  { path: '/ops/diagnostic', title: '平台诊断', tabs: [/SLO/, /分布/, /趋势/] },
  { path: '/approvals', title: '审批中心', tabs: [/补登/, /通用/] },
  { path: '/reports', title: '报表中心', tabs: [/导出/, /趋势/] },
  { path: '/self-service', title: '我的服务' },
  // 配置 / 发布
  { path: '/config/releases', title: '配置发布' },
  {
    path: '/config/management',
    title: '配置管理',
    tabs: [/变更日志/, /密钥管理/, /配置同步/, /同步日志/],
  },
  { path: '/config/tenant-package', title: '批量导入配置' },
  { path: '/system/tags', title: '标签管理' },
  // 文件中心
  {
    path: '/files/list',
    title: '文件列表',
    drillFirstRow: true,
  },
  { path: '/files/templates', title: '模板渠道', tabs: [/模板/, /渠道/] },
  { path: '/files/arrival-groups', title: '文件到达组' },
  { path: '/files/pipeline-obs', title: '文件处理记录', tabs: [/处理记录/, /阶段明细/, /文件投递/, /错误记录/] },
  // 定义
  { path: '/jobs/definitions', title: '作业定义', drillFirstRow: true },
  { path: '/jobs/definitions/new', title: /新建作业|作业定义/ },
  { path: '/workflow/definitions', title: '工作流定义', drillFirstRow: true },
  // 运行记录
  { path: '/runs', title: '全部运行' },
  { path: '/monitor/job-instances', title: '作业运行', drillFirstRow: true },
  { path: '/monitor/job-steps', title: '作业步骤' },
  { path: '/monitor/workflow-runs', title: '工作流运行', drillFirstRow: true },
  // 观测与运维
  { path: '/observability/alerts', title: /事件告警|告警/ },
  {
    path: '/observability/job-monitoring-policies',
    title: /告警策略|监控策略/,
    tabs: [/作业告警/, /资产时效/],
  },
  {
    path: '/observability/lineage',
    title: /链路诊断|血缘/,
    tabs: [/证据/, /流水线/, /文件/, /派发/, /就绪/],
  },
  {
    path: '/observability/audit',
    title: /审计/,
    tabs: [/操作审计/, /文件审计/, /AI/],
  },
  { path: '/observability/audits', title: '审计日志' },
  { path: '/observability/usage', title: /用量容量|用量/, tabs: [/用量/, /容量/] },
  { path: '/observability/outbox', title: '事件投递' },
  {
    path: '/observability/queries',
    title: '日志链路',
    tabs: [/执行日志/, /死信/, /重试/, /回执/],
  },
  { path: '/system/event-catalog', title: '事件目录' },
  // 调度 / 治理
  { path: '/governance/quota', title: /配额策略|租户配额/ },
  { path: '/governance/queues', title: /队列/, tabs: [/队列/, /窗口/, /日历/] },
  {
    path: '/scheduler/snapshot',
    title: /调度快照|调度状态/,
    tabs: [/队列/, /租户/, /Worker/, /等待/],
  },
  { path: '/scheduler/batch-days', title: /批次日|业务日/ },
  { path: '/ops/shard-catalog', title: /分片/ },
  { path: '/ops/batch-day-replay', title: /重跑|回放/, tabs: [/会话/, /操作/, /版本/] },
  {
    path: '/workers/management',
    title: 'Worker 管理',
    tabs: [/Worker/, /渠道/, /Worker 版本/, /自定义/],
  },
  { path: '/workers/my-workers', title: /我的 Worker|Worker 管理/ },
  { path: '/system/triggers', title: '定时触发' },
  // 系统与个人中心
  { path: '/system/tenants', title: '租户管理' },
  { path: '/system/user-accounts', title: '登录账户' },
  { path: '/system/users', title: '权限自查' },
  { path: '/system/api-keys', title: 'API 密钥' },
  { path: '/system/parameters', title: '系统参数' },
  { path: '/system/settings', title: /平台设置|系统设置/ },
  { path: '/system/me', title: /个人中心|我的账户/, tabs: [/账户/, /权限/, /偏好/] },
  { path: '/system/status', title: /系统状态|运行状态/ },
  { path: '/system/notifications', title: '通知管理', tabs: [/通知订阅/, /通知渠道/, /Webhook/, /通知记录/] },
]

test.describe('@cross-browser 全页面零 4xx/5xx 巡检', () => {
  // 这些页面 list+drill+tab 多轮串行,默认 25s 不够;按页 60s 兜底
  test.describe.configure({ timeout: 60_000 })
  for (const target of PAGES) {
    test(`无服务端错误: ${target.path}`, async ({ page, network }) => {
      const vueWarnings: string[] = []
      page.on('console', (message) => {
        const text = message.text()
        if (
          message.type() === 'warning' &&
          /(Vue warn|Invalid prop|Extraneous non-props attributes)/i.test(text)
        ) {
          vueWarnings.push(text.slice(0, 1000))
        }
      })
      for (const u of target.allowErrors ?? []) network.ignore(u)
      // 跨多个测试同时跑时,主页面去往新 path 有时间 race;允许全局忽略 ConsoleSession 的 SSE 心跳
      network.ignore(/\/notifications\/sse\b/)

      await enterDemoApp(page)
      await page.goto(target.path, { waitUntil: 'domcontentloaded' })
      await expectPageTitle(page, target.title)
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})

      // 切 tab
      for (const tabName of target.tabs ?? []) {
        const tab = page.getByRole('tab', { name: tabName }).first()
        if (await isVisible(tab, 1500)) {
          await tab.click({ force: true })
          await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
        }
      }

      // 翻页(若有)
      const next = page.locator('.el-pagination .btn-next').first()
      if (await isVisible(next, 1000)) {
        const disabled = await next.getAttribute('disabled')
        if (disabled === null) {
          await next.click({ force: true }).catch(() => {})
          await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
        }
      }

      // 点详情(若启用)
      if (target.drillFirstRow) {
        const link = page.locator('.cell-link, a.el-link').first()
        if (await isVisible(link, 1500)) {
          await link.click({ force: true }).catch(() => {})
          await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
          // 等待详情挂载 — 1s 缓冲,容忍 detail 内联请求
          // 保留导航后的延迟异常观察窗口，不以此判定详情加载成功。
          await page.waitForTimeout(800)
        }
      }

      network.assertClean(target.path)
      expect(vueWarnings, `Vue warnings at ${target.path}`).toHaveLength(0)
    })
  }
})

/**
 * /system/ai-chat 不在本巡检 — 用户明确要求排除 AI 那个。
 */
