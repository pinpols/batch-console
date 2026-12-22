/**
 * ⑧ 组件展示与调试页的固定清单、状态矩阵和场景元数据。
 *
 * 仅开发入口 showcase.html 引用；不得被生产入口、路由或公共业务模块引用。
 * 业务组合场景 ID 与 ⑥ 视觉回归固定夹具对齐，数据全部为固定 Mock，不含真实业务数据。
 */

export const SHOWCASE_DATA_VERSION = '2026-12-22.v1'

export const SHOWCASE_SCENARIO_IDS = [
  'approval-actions',
  'approval-query-bar',
  'job-progress-bars',
  'danger-confirm-revoke-api-key',
  'mobile-approvals-wallet-stack',
] as const

export interface ShowcaseInventoryRow {
  id: 'AT01' | 'AT02' | 'AT03' | 'AT04' | 'AT05' | 'AT06'
  control: string
  paths: string
  tokens: string
  callers: string
  desktopMobile: string
  retained: string
}

export const SHOWCASE_INVENTORY: readonly ShowcaseInventoryRow[] = [
  {
    id: 'AT01',
    control: '按钮',
    paths:
      'src/styles/element-override.css（.el-button）、src/components/common/RowActions.vue、src/layout-mobile/styles/mobile-common.css（.m-btn）、src/styles/app.css（.button-row--gap）',
    tokens:
      '--control-height-sm / --control-height-md / --control-height-lg、--button-px、--button-sm-px、--radius-control',
    callers:
      '桌面：ListPageQueryBar、RowActions、各向导/抽屉页脚；手机：MApprovals、MOutbox、MFileList、MMyAccount 等 .m-btn',
    desktopMobile:
      '桌面共用 Element Plus 尺寸与状态；RowActions 负责行内分组；手机保留 .m-btn 触控高度、圆角与按压反馈，不与桌面互相替换。',
    retained:
      '保留卡片按钮、query-icon-btn、链接按钮、危险按钮及手机 .m-btn 的原有语义与尺寸；只收敛等价声明。',
  },
  {
    id: 'AT02',
    control: '下拉框',
    paths:
      'src/styles/element-override.css（.el-select__wrapper）、src/components/common/MetaSelect.vue、src/components/common/TenantSelect.vue、src/layout-mobile/MPickerSheet.vue',
    tokens: '--control-height-md、--radius-input、--input-px、--color-border、--color-bg-card',
    callers:
      '桌面：MetaSelect（审批/监控/文件等筛选与表单）、TenantSelect（顶栏租户切换）；手机：MPickerSheet（MFileList、MMyAccount）',
    desktopMobile:
      '桌面复用 el-select 包装层、MetaSelect 枚举解析与 TenantSelect 远端搜索；手机使用底部 MPickerSheet，不使用原生 select。',
    retained: '保留 el-dropdown 菜单、手机 MPickerSheet 及 TenantSelect 的远端搜索和租户状态展示。',
  },
  {
    id: 'AT03',
    control: '输入框',
    paths:
      'src/styles/element-override.css（.el-input__wrapper、.el-textarea__inner、日期控件）、src/components/common/TraceIdInput.vue、src/components/common/JsonTextareaInput.vue、src/layout-mobile/MSearchBar.vue',
    tokens: '--control-height-md、--radius-input、--input-px、--color-border、--button-focus-ring',
    callers:
      '桌面：ListPageQueryBar、TraceIdInput（可观测查询/监控列表）、JsonTextareaInput（配置与工作流表单）；手机：MSearchBar（MApprovals、MJobInstances、MExecutionLog 等）',
    desktopMobile: '桌面复用输入、文本域与日期控件壳层；手机保留 MSearchBar 搜索栏与业务输入行为。',
    retained:
      '保留 TraceIdInput 的粘贴/回车直达、JsonTextareaInput 的 JSON 校验及 MSearchBar 的业务输入处理。',
  },
  {
    id: 'AT04',
    control: 'Tab',
    paths:
      'src/styles/app.css（.pill-tabs、.sub-tabs-underline）、src/components/table/StatusSegment.vue、src/layout-mobile/styles/mobile-common.css（.m-tabs）',
    tokens:
      '--pill-tab-px、--control-height-md、--radius-button、--radius-content、--color-bg-card',
    callers:
      '桌面：审批/运维总览/详情 pill-tabs、配置页 sub-tabs-underline、StatusSegment（审批/列表状态筛选）；手机：MApprovals/MOutbox/MWorkers 等 .m-tabs',
    desktopMobile:
      '桌面区分一级 pill-tabs 与二级下划线页签；手机使用可横滑的胶囊页签，保留路由同步与徽标。',
    retained: '保留详情页签、路由同步、状态徽标与手机局部横滑；不合并不同层级的页签语义。',
  },
  {
    id: 'AT05',
    control: '圆角',
    paths:
      'src/styles/tokens-handoff.css（--radius-*）、src/layout-mobile/styles/mobile-tokens.css（--m-radius-*）、StatusTag、RowActions、弹层组件',
    tokens:
      '--radius-pill、--radius-button、--radius-control、--radius-input、--radius-content、--m-radius-pill',
    callers:
      '桌面：StatusTag、按钮、输入、卡片/弹窗/浮层；手机：m-chip、m-btn、m-card、MPickerSheet 选项与 Teleport 回退',
    desktopMobile:
      '桌面统一使用 --radius-*；手机使用 --m-radius-*，体系同源但保持移动端尺寸与安全区表现。',
    retained: '保留圆点、头像、图形、进度条与截图/图表等非胶囊场景；Teleport 浮层保留 var 回退值。',
  },
  {
    id: 'AT06',
    control: '分割线',
    paths:
      'src/styles/app.css（.section-divider、.subview-leading__sep、.toolbar-divider）、src/components/table/ListPageQueryBar.vue、OpsFilterToolbar.vue、LiveMonitorBar.vue、FloatingBulkBar.vue',
    tokens: '--color-border-light、--color-border、--color-bg-subtle',
    callers:
      '桌面：ListPageQueryBar（16px）、FloatingBulkBar（14px，ProTable 内）、LiveMonitorBar（12px，独立组件）、OpsFilterToolbar（18px，独立组件与单测夹具）、section-divider（依赖面板/标签管理等）',
    desktopMobile:
      '桌面工具栏竖线共用声明但保留 12/14/16/18px 高度与上下文边距；手机使用既有边框与分隔容器。',
    retained: '保留分组标题、卡片边框、工具栏分隔的上下文差异，不将不同用途合并为同一条线。',
  },
]

export interface ShowcaseStateMatrixRow {
  control: string
  default: string
  hoverFocus: string
  disabled: string
  loading: string
  emptyError: string
  longText: string
}

export const SHOWCASE_STATE_MATRIX: readonly ShowcaseStateMatrixRow[] = [
  {
    control: '按钮',
    default: '主 / 次 / 危险 / 纯文本 / 图标按钮',
    hoverFocus: '悬停变色、键盘 Tab 焦点环',
    disabled: '禁用态（含 RowActions 禁用原因）',
    loading: 'loading 按钮保留宽度与可辨识文案',
    emptyError: '空态 / 异常操作按钮复用 EmptyState',
    longText: '中英文长标签按钮不折行、不撑破操作列',
  },
  {
    control: '下拉框',
    default: '单选 / 清空 / 可搜索',
    hoverFocus: '键盘高亮、Enter 选择、清空后焦点归还',
    disabled: '禁用选择框与禁用选项',
    loading: '远程加载指示',
    emptyError: '无匹配选项 / 空数据提示',
    longText: '长租户名 / 长选项省略并带 title',
  },
  {
    control: '输入框',
    default: '文本 / 文本域 / 日期 / Trace',
    hoverFocus: '聚焦环与输入中状态',
    disabled: '只读 / 禁用输入',
    loading: '提交中禁用或加载骨架',
    emptyError: '校验错误与必填提示',
    longText: '长 Trace / 长文件名截断或完整可见',
  },
  {
    control: 'Tab',
    default: '一级胶囊 / 二级下划线 / 手机页签',
    hoverFocus: '键盘方向键、Home/End 与焦点环',
    disabled: '只读页签场景不适用',
    loading: '懒加载页签内容占位',
    emptyError: '空页签内容（EmptyState）',
    longText: '中英文与徽标计数不换行错位',
  },
  {
    control: '圆角',
    default: '按钮 / 输入 / 标签 / 卡片与胶囊',
    hoverFocus: '交互态不改圆角',
    disabled: '禁用态不改圆角',
    loading: '加载态不改圆角',
    emptyError: '空态 / 错误态组件圆角',
    longText: '长文本换行不破角',
  },
  {
    control: '分割线',
    default: '工具栏 / 分段 / 卡片分隔',
    hoverFocus: '不参与交互态',
    disabled: '不适用',
    loading: '不适用',
    emptyError: '空 / 错状态保留分隔',
    longText: '长标题与分隔对齐不挤压',
  },
]

export interface ShowcaseScenarioRow {
  id: string
  title: string
  stateCoverage: string
  source: string
}

export const SHOWCASE_SCENARIOS: readonly ShowcaseScenarioRow[] = [
  {
    id: 'approval-actions',
    title: '审批操作列',
    stateCoverage: '本人待审 / 他人待审 / 已通过终态 / 只读 / 部分失败与重试',
    source:
      '对齐 ⑥ approvalActionVisualRows：APR-SELF-0001、APR-OTHER-0002、APR-OTHER-0003 + 只读行（固定 Mock，无真实提交）',
  },
  {
    id: 'approval-query-bar',
    title: '审批查询栏',
    stateCoverage: '状态选中 / 类型筛选 / 关键字 / 加载 / 重置 / 刷新',
    source:
      'ListPageQueryBar + StatusSegment + MetaSelect（不发起请求；状态 PENDING、关键字 APR-2026 与 ⑥ 一致）',
  },
  {
    id: 'job-progress-bars',
    title: '作业进度条',
    stateCoverage: '分区 2/4（50%） / 任务 2/3（67%） / 部分失败可重试',
    source: 'ElProgress + LiveStatusBadge（固定数值对齐 ⑥ jobProgressVisualSnapshot，不订阅 SSE）',
  },
  {
    id: 'danger-confirm-revoke-api-key',
    title: '危险确认',
    stateCoverage: '不可恢复提示 / 取消 / 确认（仅演示，无真实写入）',
    source: 'confirmDanger + ElMessageBox（固定目标 ops-service-key-1，复用生产确认组件）',
  },
  {
    id: 'mobile-approvals-wallet-stack',
    title: '手机叠卡',
    stateCoverage: '三张已通过安静卡片折叠 / 展开首张 / inert 与 aria-hidden / 键盘切换',
    source:
      'useWalletStack + mobile-common.css（对齐 ⑥ mobileWalletVisualRows，三张固定卡，无网络请求）',
  },
]

export interface ShowcaseHandoffRow {
  owner: string
  item: string
  detail: string
}

export const SHOWCASE_HANDOFF_TABLE: readonly ShowcaseHandoffRow[] = [
  {
    owner: '⑥ 视觉回归',
    item: '可复现入口',
    detail:
      'npm run dev -- --host 127.0.0.1 → http://127.0.0.1:5173/showcase.html；无后端与登录前置条件。',
  },
  {
    owner: '⑥ 视觉回归',
    item: '场景与数据版本',
    detail:
      '场景 ID 见 SHOWCASE_SCENARIO_IDS；数据版本 2026-12-22.v1；固定夹具无真实业务数据，不发起写请求。',
  },
  {
    owner: '⑥ 视觉回归',
    item: '截图差异规则',
    detail:
      '对照截图由本页人工复核保存；视觉回归失败只保留差异，禁止通过 --update-snapshots 自动刷新接受。',
  },
  {
    owner: '⑩ 个性化',
    item: '默认值',
    detail:
      '浅色主题、中文 zh-CN、舒适密度 comfortable；展示页固定初始值，内存 Storage 隔离，不读取用户历史偏好。',
  },
  {
    owner: '⑩ 个性化',
    item: '可变项',
    detail:
      '主题 light/dark、语言 zh-CN/en-US、密度 comfortable/compact 仅作用于当前展示页 DOM，不写入浏览器持久化存储或业务偏好。',
  },
  {
    owner: '⑩ 个性化',
    item: '不可覆盖项',
    detail:
      'Token 与组件尺寸、控件语义色、场景 ID 与固定夹具、真实业务数据的禁用规则；展示页不得覆盖生产导航与 API 行为。',
  },
  {
    owner: '⑨ 包体隔离',
    item: '生产隔离',
    detail:
      '入口不在 src/router、src/main.ts 或 index.html；npm run build 后核对 dist 不含 showcase 页面与演示资源。',
  },
  {
    owner: '⑦ 键盘 / 动效',
    item: '验证边界',
    detail:
      '重点覆盖 Tab 顺序、方向键切换、Esc/Enter 触发、禁用不可达、焦点环可见与 prefers-reduced-motion 关闭持续动画。',
  },
]

export const SHOWCASE_PROBES = [
  {
    key: 'button',
    label: '按钮 .el-button',
    selector: '[data-probe="button"]',
    properties: ['height', 'border-radius', 'font-size', 'padding-inline'],
  },
  {
    key: 'select',
    label: '下拉 .el-select__wrapper',
    selector: '[data-probe="select"] .el-select__wrapper',
    properties: ['height', 'border-radius', 'font-size'],
  },
  {
    key: 'input',
    label: '输入 .el-input__wrapper',
    selector: '[data-probe="input"] .el-input__wrapper',
    properties: ['height', 'border-radius', 'font-size'],
  },
  {
    key: 'tab',
    label: '页签 .pill-tabs .el-tabs__item',
    selector: '[data-probe="tab"] .el-tabs__item',
    properties: ['height', 'font-size', 'border-radius'],
  },
  {
    key: 'pill',
    label: '胶囊圆角 StatusTag',
    selector: '[data-probe="pill"] .status-tag',
    properties: ['border-radius', 'height'],
  },
  {
    key: 'dividerLive',
    label: '分割线 LiveMonitorBar 12px',
    selector: '[data-probe="divider"] .toolbar-divider',
    properties: ['width', 'height', 'background-color'],
  },
  {
    key: 'dividerQuery',
    label: '分割线 ListPageQueryBar 16px',
    selector: '[data-testid="scenario-approval-query-bar"] .toolbar-divider',
    properties: ['width', 'height', 'background-color'],
  },
  {
    key: 'mobileButton',
    label: '手机按钮 .m-btn',
    selector: '[data-probe="mobile-button"] .m-btn',
    properties: ['height', 'border-radius', 'font-size'],
  },
] as const
