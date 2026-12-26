/**
 * 统一文档站顶部导航数据的单一来源。
 *
 * 公开站（/docs/）只内嵌使用指南导航，不内嵌内部文档路径；
 * 内部站（/docs/internal/）使用完整平台内部文档分组，并生成受保护的 internal-nav.json
 * 供公开站检测到平台角色后按需加载。
 */

/** 使用指南分组：所有已登录角色可读。 */
export const GUIDE_NAV_ITEMS = [
  { text: '快速入门', link: '/frontend/user-guide/getting-started' },
  { text: '角色与权限', link: '/frontend/user-guide/roles-and-access' },
  { text: '作业与工作流', link: '/frontend/user-guide/jobs-and-workflows' },
  { text: '运行与审批', link: '/frontend/user-guide/runs-and-approvals' },
  { text: '文件与配置', link: '/frontend/user-guide/files-and-imports' },
  { text: '监控与排障', link: '/frontend/user-guide/observability' },
  { text: 'AI 助手', link: '/frontend/user-guide/ai-assistant' },
  { text: '常见问题', link: '/frontend/user-guide/troubleshooting' },
]

/** 平台内部文档分组：仅平台管理员与平台审计员可访问。 */
export const INTERNAL_NAV_GROUPS = [
  {
    text: '系统架构',
    items: [
      { text: '架构总览', link: '/backend/architecture/' },
      { text: '架构图导览', link: '/architecture-diagrams/' },
      { text: '架构决策 (ADR)', link: '/backend/architecture/adr/' },
      { text: '工程结构', link: '/backend/architecture/project-structure' },
    ],
  },
  {
    text: '前端工程',
    items: [
      { text: '前端总览', link: '/frontend/' },
      { text: '项目结构', link: '/frontend/architecture/project-structure' },
      { text: '工程规范', link: '/frontend/engineering/' },
      {
        text: '视觉重设计',
        link: '/frontend/engineering/console-visual-redesign-timetable-2026-11-03',
      },
    ],
  },
  {
    text: '后端工程',
    items: [
      { text: '后端总览', link: '/backend/' },
      { text: '模块设计', link: '/backend/design/' },
      { text: '工程规范', link: '/backend/standards/' },
      { text: '编码规约', link: '/backend/coding-conventions' },
    ],
  },
  {
    text: 'API 与 SDK',
    items: [
      { text: 'API 文档', link: '/backend/api/' },
      { text: 'SDK 文档', link: '/backend/sdk/' },
      { text: 'Console API 协议', link: '/backend/api/console-api-protocol' },
    ],
  },
  {
    text: '部署与运维',
    items: [
      { text: '后端运维手册', link: '/backend/runbook/' },
      { text: '前端运维手册', link: '/frontend/runbook/' },
      { text: '配置治理', link: '/backend/runbook/config-governance' },
      { text: '特性开关索引', link: '/backend/runbook/feature-switches' },
      { text: '事故响应', link: '/backend/runbook/incident-response' },
    ],
  },
  {
    text: 'AI 架构与治理',
    items: [
      { text: 'AI 技术架构', link: '/backend/design/ai-assistant-architecture' },
      { text: 'AI 运维与治理', link: '/backend/runbook/ai-ops-governance' },
      { text: 'AI 前端设计与验收', link: '/frontend/engineering/ai-assistant-frontend' },
      {
        text: 'AI 诊断 Harness 运维手册',
        link: '/backend/runbook/console-ai-diagnosis-harness',
      },
    ],
  },
  {
    text: '安全与审计',
    items: [
      { text: '多租户与安全', link: '/backend/design/multi-tenant-and-security' },
      {
        text: 'Console 认证开发设计',
        link: '/backend/plans/console-auth-development-design-2026-12-26',
      },
      { text: '安全与运行资源审计', link: '/backend/audit/backend-security-resource-audit-2026-11-23' },
      { text: '凭据矩阵', link: '/backend/runbook/credential-matrix' },
      { text: '审计报告索引', link: '/backend/audit/' },
    ],
  },
  {
    text: '测试与验收',
    items: [
      { text: '后端测试索引', link: '/backend/testing/' },
      { text: '前端测试体系', link: '/frontend/testing/' },
      { text: '发布门禁', link: '/backend/testing/release-gate' },
      { text: '上线审计检查清单', link: '/backend/standards/go-live-audit-checklist' },
    ],
  },
]

/** 公开站角色探测与内部导航清单地址；均在 /docs/internal/ 平台角色鉴权边界内。 */
export const PLATFORM_DOCS_NAV_ENDPOINT = '/docs/internal/internal-nav.json'
export const PLATFORM_DOCS_ENTRY = '/docs/internal/'
