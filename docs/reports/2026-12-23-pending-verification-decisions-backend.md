# 本地待验证、待决策与后端依赖清单

2026-12-23 · 只读盘点，基线 `origin/main` `0abea1c25`（#540 已合并）。本清单不表示新增验证已通过，数字与结论只适用于该基线与对应来源文档；真实环境、真机与业务口径仍按各自边界单独验收。

来源：[桌面响应式验收矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md)、[数据响应式执行记录](2026-12-22-data-reactivity-execution.md)、[公共能力复用记录](2026-12-22-frontend-reuse-governance.md)、[交互可靠性执行记录](2026-12-22-interaction-reliability-execution.md)、[视觉回归基线](2026-12-22-visual-regression-baseline.md)、[无障碍与动效记录](2026-12-22-accessibility-motion.md)、[组件展示记录](2026-12-22-component-showcase.md)、[性能可观测性执行记录](2026-12-22-performance-observability-execution.md)、[移动端联验记录](2026-12-22-mobile-responsive-verification.md)、[个性化执行记录](2026-12-22-personalization.md)、[UI/UX 第二阶段方案](../engineering/ui-ux-governance.md)与[体验对标报告](2026-12-22-frontend-experience-benchmark.md)。

> **2026-12-23 决策更新**：编号 1、2、4、5、7、8、9 已按建议决策并实施，结果见文末「2026-12-23 决策落盘与实施」；编号 3、6 已于 2026-12-23 第二批确认；编号 10 与首页图表化范围已于 2026-12-23 终批拍板（见「2026-12-23 终批决策（10、首页图表范围）」），**全部 10 项待决策已清零**。下文章节保留决策前盘点，已关闭项以文末结果为准。

优先级：**P0** 阻断验收或需先决策；**P1** 合入后应尽快本地复跑或进入真实环境联验；**P2** 后续批次、边缘入口或有明确例外的留项。负责维度使用工作树编号：①响应式布局、②数据响应式、③公共抽取与复用、④多树集成交付、⑤交互可靠性、⑥视觉回归、⑦无障碍/键盘/动效、⑧组件展示、⑨性能可观测性与发布兼容、⑩个性化偏好；另标业务/产品、后端、运维/目标环境、真机测试。

## 一、本地可以验证但尚未验证

以下均可在无后端确定性 Mock、Vitest 或本机 Chromium 中执行；在最新合并版上未全部复跑前，不写成“最新版本已验证”。PR #540 合并后的 CI 已通过 lint、typecheck、单测、构建、文档构建、Docker/Trivy、CodeQL 与审计，不能替代下表的专项与浏览器验证。

| 优先级 | 待验项 | 本地命令 / 方法 | 负责维度 | 当前状态与边界 |
| --- | --- | --- | --- | --- |
| P1 | 全量 UI 不变量 Harness | `npm run check:ui-harness:full` | ①⑥⑦⑧⑨ | 2026-12-23 补齐 `usage-summary` 确定性 Mock 后在最新合并版本地复跑 **10/10 通过**（桌面多视口、移动端 4 项、R4、OpsSummary 七视图、审批操作列、axe）；仍为本地 Mock/Chromium，不代表真实后端/真机验收 |
| P1 | 业务状态视觉回归基线 | `npm run test:e2e:visual` | ⑥⑦⑩ | 2026-12-23 本地复跑 6/6 通过（审批列、查询栏、进度条、危险确认、手机叠卡、登录页），未更新截图基线 |
| P1 | 确定性可靠性、故障注入、长稳与 SSE | `npm run test:e2e:reliability`；加长轮次用 `PERF_SOAK=1 npm run test:e2e:reliability` | ⑤⑨ | 2026-12-23 本地复跑 14/14 通过（故障注入 8、长稳 3、SSE 1、任务性能 2）；`PERF_SOAK=1` 多轮趋势仍需 CI/目标环境积累，本地数值只作样本不作预算 |
| P1 | 无后端本地门禁与构建 | `npm run verify:local` | ①–⑩、④ | 2026-12-23 本地整链通过：静态/单测/构建（预缓存 590 项）、`check:release-compat`、bundle 预算与 npm audit 0 漏洞均通过；不代表真实后端/真机验收 |
| P1 | 发布兼容静态校验与恢复正反例 | `npm run build && npm run check:release-compat`；`npm run test:release-compat` | ⑨、运维 | 脚本校验版本、HTML 入口、Service Worker 预缓存/回滚目标与启动期资源恢复正反例；合入后的构建制品未复跑本地校验，真实升级/回滚演练另列第三节 |
| P1 | 个性化、主题与 #540 受影响入口回归 | `E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/personalization.spec.ts e2e/theme-control.spec.ts --project=chromium --workers=1 --retries=0`；`UI_HARNESS_ROUTES=/system/me,/m/account npm run check:ui-harness` | ⑥⑩ | 旧记录有偏好重置/隔离与主题 5 项通过；2026-12-23 独立分支复跑 `e2e/personalization.spec.ts` 3/3 通过；`theme-control.spec.ts` 与 #540 其他受影响入口仍建议合并后复跑 |
| P1 | 关键详情返回路径与移动回归 | `E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/cross-navigation.spec.ts --project=chromium --workers=1 --retries=0 --grep "back button navigation"`；`E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/mobile-accessibility.spec.ts e2e/mobile-smoke.spec.ts --project=chromium --workers=1 --retries=0` | ①⑤⑦⑨ | 旧分支记录 #531 返回路径 4 项、移动无障碍 15 项、移动冒烟 9 项通过；合并版未复跑。均为 Mock/Chromium 证据 |
| P1 | 无障碍与减少动效专项 | `E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/accessibility-motion.spec.ts --project=chromium --workers=1 --retries=0` | ⑦ | 2026-12-23 决策后已补验：EX02 最小修复将 6 项 `test.fixme` 转正式断言，独立分支本地 Chromium 该规格 21/21 通过；真实设备/读屏边界仍在第三节 |
| P2 | 桌面 R4 矩阵与多视口补测 | 扩展/分批运行 `e2e/ui-invariant-harness.spec.ts` 的 R4 路由集合（当前 7 条代表路由 × 8 组中英文/明暗/密度组合）；需要单入口时结合 `UI_HARNESS_ROUTES` / `check:ui-harness:full` | ①⑥ | [验收矩阵](2026-12-21-desktop-responsive-acceptance-matrix.md) 中 113/119 个入口 R4 列为未验证，224 处“未验证”（R4 113、真实后端 119）；1440×900 基准、1920×1080、820×900 与多视口缩放组合可在本机 Chromium 补测，真实浏览器缩放/真实设备另计 |
| P2 | 三条核心任务的端到端 Mock 基线 | 基于 `installUiHarnessMocks`/现成 E2E helper 补三条路径：值班排障（告警→日志→返回）、审批处置（详情→确认→结果核对）、文件到达（汇总→筛选→记录→关联作业→返回） | ①–⑩、产品/测试 | 2026-12-23 已补本地 Mock/Chromium 点击链与请求/耗时/焦点记录，见[第二阶段基线第 5 节](../audits/ui-ux/ui-ux-phase2-baseline-2026-12-23.md)：值班排障（告警→实例→执行日志/链路诊断）与审批处置 Mock（详情→Esc 返回→通过确认）已有证据；文件到达发现概览 KPI 深链未应用 `fileStatus`/`arrivalToday` 筛选，且列表无直接关联作业入口（仅链路诊断）；真实后端/权限/写入、更窄视口/英文/P-02、P-06 慢网与目标环境对照仍待补 |
| P2 | 组件展示页验证 | `node scripts/local/showcase-verify.mjs --output-dir=<临时目录>` | ⑧、③ | 旧记录 78/78 断言通过；仅开发入口，不进入生产路由/构建；公共控件或展示页改动后需复跑 |
| P2 | 全站 UI/UX 第二阶段 14 维度评审取证 | 基于现有 Harness/E2E/Mock 截图补五入口以外的全站抽查与三条任务基线 | ①–⑩、产品/业务 | 三条任务本地 Mock 基线已补（见[第二阶段基线](../audits/ui-ux/ui-ux-phase2-baseline-2026-12-23.md) 第 5 节）；全站其余入口与目标环境/真机尚未评审，方案仍为“只取证、未授权改版”，不进入可见 UI 改动 |
| P2 | 展示页/组件既有例外验证 | 2026-12-23 已实施：`MPickerSheet` 打开聚焦/关闭归还与 Tab 循环；`MOutbox` 键盘聚焦自动滚动并保留焦点环空间；`showcase-verify.mjs` 可在展示页变更后复跑 | ⑦⑧、测试 | `MPickerSheet.test.ts`、移动端 Harness 横滑用例已覆盖新行为；展示页全量脚本与真机边界未在本批重跑 |

## 二、需要决策的内容

| 优先级 | 决策项 | 当前现状与影响 | 负责方 / 维度 | 关闭条件 |
| --- | --- | --- | --- | --- |
| P0 | **EX02：减少动态效果关闭侧栏状态脉冲** | `SidebarStatusPill.vue` 在 `prefers-reduced-motion: reduce` 下仍执行 `sidebar-status-pulse`；候选方案仅在既有减少动效块补选择器，未改生产样式；6 项 `test.fixme` 隔离至 2027-01-31，当前不计通过 | 用户、⑦、无障碍/测试 | 用户明确批准实施方案后改生产样式、启用 6 项断言并回归；或决定保留现状并撤销隔离断言 |
| P0 | **D08（FE-UX05）：7 日趋势与 8 日滚动 SLA 口径** | 后端 `trendWindow(7)` 为 7 个业务日，`rollingWindow(7)` 为 8 个业务日；导出中心请求 `days=7`，前端未改接口/展示；缺少真实第 8 日样本对账 | 业务方、产品、⑤⑨、后端 | 业务确认统一 7 日，或保留 8 日并在页面标注周期；确认后 ⑨ 用第 8 日样本复核并记录 |
| P1 | **⑩ 个性化服务端契约** | 仅实现浏览器本地偏好与租户+用户+页面筛选隔离/重置；租户策略下发、用户偏好服务端同步、跨端同步未实施，未新增 API | 产品、后端、⑩、API 契约 | 确认是否要做、四层继承哪些层由后端下发、接口契约与权限；未确认前不新增假接口 |
| P1 | **⑩ 多标签页实时同步** | 每个标签页启动时读持久化值；已打开的其他标签页需刷新后才看到重置结果；未加广播 | 产品、⑩、状态数据流 | 决定是否增加 `storage`/BroadcastChannel 同步及冲突处理；或保留刷新语义并写入规范 |
| P1 | **⑩ 账户页“偏好与重置”入口验收** | 桌面 `MyAccount.vue` 与手机 `MMyAccount.vue` 已新增卡片；本地 Mock/E2E 已验证，但待用户验收确认 | 用户、产品、⑩、⑥ | 用户确认真实入口、文案、重置范围和确认交互可接受，或在批准前保持待验收标注 |
| P1 | **UI/UX 第二阶段治理范围** | `docs/engineering/ui-ux-governance.md` 为待评审方案；任何可见视觉/交互/动效/流程调整需先提交现状、对比、影响与回退再获用户确认 | 用户、产品/业务、①–⑩ | 明确本阶段是否进入改版、批准哪些提案及范围；未批准前保持现有 UI/交互 |
| P2 | **320px Outbox 横滑筛选焦点环** | 本地局部横滑保留；键盘聚焦末项时仅约 12px 进入可视区，焦点环部分被裁切；按红线未改 | 用户、①⑦、UI/无障碍 | 决定保留现有横滑与焦点表现（登记例外），或批准另案增强 focus 滚动可见性并补测试 |
| P2 | **`MPickerSheet` 焦点归还** | 组件关闭后焦点回到 `body` 属既有行为；展示页与移动回归未改，未验证 Esc 关闭 | 用户、⑦⑧、交互 | 决定保留现状或排入后续交互批次修复焦点归还，再补键盘回归 |
| P2 | **`filters.tenantId` 遗留语义** | `WorkflowDefinitionList.vue`、`JobDefinitionList.vue` 在切租户时仍以 `filters.tenantId` 覆盖租户参数（原行为保留待评审） | ②、数据流、用户/产品 | 确认是否属于缺陷并另案整改；需按租户切换、筛选与接口契约补回归 |
| P2 | **目标 Staging 视觉基线字体差异** | 现有基线由本地 Chromium（macOS）生成；若目标 Staging 操作系统/字体渲染不同，截图可能出现环境差异 | ⑥、目标环境/运维、用户 | 在目标环境复跑并由人工复核差异来源，再决定是否按目标环境定向刷新基线（禁止自动更新） |

## 三、依赖后端 / 目标环境的内容

这些项不能在本地 Mock 中证明通过；报告中的“通过”只在对应真实环境证据存在时成立。

| 优先级 | 依赖项 | 需要的环境 / 方法 | 负责维度 / 协作 | 验收边界与未验证据 |
| --- | --- | --- | --- | --- |
| P0 | 真实后端双租户与角色权限联验 | 已授权测试环境 + 真实后端，或 `bash scripts/local/fe-acceptance.sh`（真实后端） | ②⑤⑩、后端、测试 | 真实双租户、管理员/租户管理员/操作员/只读角色、越权与租户切换；当前仅 Mock/组件测试，不能替代 |
| P0 | 真实写入、并发与异常闭环 | 真实测试租户的审批、告警、日历/窗口配置等写入路径 | ⑤、后端、测试 | 覆盖本人审批禁用、批量/单笔互斥、超时结果未知、部分失败重试、旧请求/旧租户迟到、撤权与写冻结；真实审批/告警写入未执行，不重放成功项 |
| P0 | 真实数据口径与共享夹具对账 | 获授权的真实业务数据/只读查询；D08 第 8 日样本、看板 SLA/告警/时间线 | ⑨⑤、后端、业务方 | 业务日与滚动窗口不一致时的真实对账；SLA 无样本/分母/环比、断线快照、密集并发重叠时间线；旧跨日模拟下仍有 2 个按钮中心被遮挡 |
| P1 | 真实枚举元数据全集（EX01） | 后端真实 `metaEnums` 与真实审批类型/动作/目标 | ⑤、后端、i18n | 验证已知、仅元数据、完全未知三种输入的解析顺序与中英文回退；Mock 只覆盖回退顺序 |
| P1 | 个性化服务端能力 | 配对后端接口与产品契约确认后：租户策略下发、服务端偏好同步、跨端同步 | ⑩、后端、产品 | 当前未新增 API；需明确契约、权限、冲突与存储迁移后才实施和联验 |
| P1 | 发布、升级与回滚演练 | 隔离/预发布环境：旧版→新版→旧版、冷/热缓存、PWA 与旧标签页、离线恢复、旧客户端访问新接口 | ⑨、运维、部署、后端 | `check:release-compat` 仅静态校验不可替代；尚未执行实际部署、镜像/网络/缓存策略演练与回滚后业务复跑 |
| P1 | 真实环境性能与长稳趋势 | 目标环境/CI：任务性能报告、`PERF_SOAK=1` 定时长稳、弱网/重连/断流与资源回收 | ⑨、后端、CI/运维 | 本地 Mock 样本（单次 dev server）不能作为生产性能预算；需按版本/设备/网络累计重复样本并校准阈值 |
| P1 | 真实设备与浏览器能力 | iOS Safari/WebKit、Android Chrome 真机；软键盘/物理输入法、系统字体放大、安全区、PWA 独立模式 `100lvh`、触控手势 | ①⑦、真机测试、测试 | 本地仅 Chromium 模拟；真实安全区、软键盘、WebKit 独立壳层、横竖屏与系统大字体待真机验证 |
| P1 | 系统级无障碍与系统能力 | VoiceOver / TalkBack / NVDA、真实 125%/200% 浏览器缩放、系统分享、剪贴板授权、Web Push 订阅与撤销 | ⑦、无障碍/真机、后端 | Chromium/axe/Mock 不等于读屏与真实系统授权；需目标设备与系统服务验证 |
| P2 | 真实外部提供方、Excel 导入与物理输入 | 真实外部 Provider、真实 Excel/文件导入、真实输入法、生产规模数据 | ①–⑩、后端、目标环境 | 既有审查记录的未验范围；本地夹具/替身不证明真实 Provider 或物理输入行为 |
| P2 | 独立离线和弱网专项 | 真实后端/隔离环境下的断网、弱网、前后台切换、推送取消/恢复、SSE 断线重连 | ②⑤⑦⑨、后端、真机测试 | 本地确定性故障注入只覆盖前端资源/响应路径；真实网络与系统推送需目标设备 |
| P2 | 目标 Staging 字体与视觉矩阵 | Staging 同版本部署后复跑视觉基线与跨操作系统字体/主题/密度组合 | ⑥⑨、运维、目标环境 | 与第二节“目标 Staging 视觉基线字体差异”联动；缺证据前保留本地基线说明，不宣称目标环境通过 |

## 四、建议收口顺序

1. 先关闭 **P0 决策**（EX02、D08），再处理 ⑩ 服务端契约/多标签、UI/UX 第二阶段范围等 P1 决策；未确认前保持现状，不顺手改 UI/交互。
2. 在最新 `main` 上按 P1 依次本地复跑：`verify:local` → `test:e2e:visual` → `test:e2e:reliability` → `check:ui-harness:full` → 个性化/无障碍/移动/返回路径专项 → `check:release-compat`；结果按本报告状态回填到对应方案/执行记录，不以新报告代替原文更新。
3. 真实后端/目标环境项在获得测试租户与隔离环境授权后，按“只读真实数据 → 测试租户写入 → 预发布升级/回滚 → 真机/PWA”顺序补齐；Mock 证据与真实环境证据分开记录。
4. 本清单中“本地未复跑”项在获得执行后，应同步更新所在原报告/方案状态与本清单对应行；任何新发现缺陷回到对应编号与工作树处理，不借本清单扩大改版范围。

## 2026-12-23 决策落盘与实施

本清单 1、2、4、5、7、8、9 的决议与实施结果（随实现分支同步，证据边界不变）：

| 编号 | 决策 | 实施与验证 |
| --- | --- | --- |
| 1 · EX02 | 批准采用最小修复 | `SidebarStatusPill.vue` 在 `prefers-reduced-motion: reduce` 下按状态选择器关闭脉冲，保留静态圆点/外环，正常模式不变；`e2e/accessibility-motion.spec.ts` 6 项 `test.fixme` 改为正式断言并移除隔离声明，FE-UX03 入口断言改为无任何运行动画。本地 Chromium 21/21 通过 |
| 2 · D08 | 保留现有 7 日趋势 + 8 日滚动 SLA 口径，不改后端接口与请求参数；导出中心补充周期说明 | `ReportExportHub.vue` 趋势页新增 `reportExportHub.trendWindowHint` 中英文说明，`ReportExportHub.test.ts` 补断言通过；真实第 8 日样本对账仍归第三节后端依赖。若业务后续要求统一严格 7 日，另开后端兼容变更，不在前端擅改 |
| 4 · 多标签页同步 | 本期暂缓，不新增跨标签广播或自动刷新，保留刷新后读取重置结果 | 更新 `docs/engineering/personalization.md`；无生产代码变更。后续有明确需求再单独设计 `storage`/广播同步并补防循环回归 |
| 5 · 偏好重置入口 | 保留当前实现，不新增改版 | 现有桌面/手机入口、确认框与重置保留边界继续由 `e2e/personalization.spec.ts` 覆盖；真实账号下的视觉/操作体验由用户验收确认 |
| 7 · Outbox 焦点环 | 保留横滑与视觉样式，批准最小键盘焦点可见性修复 | `e2e/ui-invariant-harness.spec.ts` 改为真实键盘 Tab 聚焦末项并等待帧后测量元素与 `outline offset`，修复旧断言提前取矩形的缺陷；`MOutbox.vue` 在 `.m-tabs` `focusin` 时仅对 `:focus-visible` 目标按容器可视区滚动并预留 6px 焦点环空间。320px 移动端横滑用例通过 |
| 8 · MPickerSheet 焦点 | 排入本批无障碍小修，补齐打开与关闭归还 | `MPickerSheet.vue` 接入 `useMobileDialogFocus`：打开捕获触发控件并聚焦面板（不自动聚焦搜索框），Tab 在弹层内循环，Esc/遮罩/选择关闭后归还触发控件；`MPickerSheet.test.ts` 新增打开、关闭与选择归还回归通过 |
| 9 · `filters.tenantId` | 按数据隔离缺陷整改 | `WorkflowDefinitionList.vue` 移除 query `tenantId` 覆盖，请求使用 `ctx.tenantId`，切租户同步清空旧行、总数与分页并在途旧响应不写回；`JobDefinitionList.vue` 移除 `filters.tenantId`/`tenantIdOverride`，统一取 `tenant.tenantId`，`useJobDefinitionsPaged` 切租户不保留旧租户 placeholder 数据并重置页码；新增 `WorkflowDefinitionList.tenant.test.ts`、`JobDefinitionList.tenant.test.ts` 回归 |

仍待决策：编号 3（⑩服务端契约）、6（UI/UX 第二阶段范围）已另行确认，见下节；当前仅编号 10（Staging 字体基线差异）待决策。本清单第一节未本地复跑项与第三节真实后端/目标环境/真机依赖未因本批决策自动关闭。

本批本地验证（独立分支、自有 Vite dev server，确定性 Mock/Chromium）：`npm run test:unit` 550 文件 / 3070 项通过；`npm run preflight:changed` 17 项通过；`npm run check:ui-harness` 10 项通过；`npm run test:e2e:visual` 6 项通过；`e2e/accessibility-motion.spec.ts` 21/21 通过；`e2e/personalization.spec.ts` 3/3 通过；受影响定向 Vitest 6 文件 / 89 项通过。以上不代表真实后端、真机或目标环境验收。


### 2026-12-23 第二批决策（3、6）

| 编号 | 决策 | 落盘与边界 |
| --- | --- | --- |
| 3 · ⑩ 服务端契约 | 暂缓租户策略下发、服务端偏好契约/同步与跨端同步；保留本机偏好底座、租户隔离已保存筛选、账户页「偏好与重置」与四层解析契约 | 不新增后端 API 或假数据；`docs/engineering/personalization.md`、`docs/reports/2026-12-22-personalization.md` 已记录 |
| 6 · UI/UX 第二阶段范围 | 用户确认进入第二阶段但只授权取证、建基线与 5.3 补登记，暂不授权改版；按 5.4 顺序执行（值班排障→文件到达→审批处置） | `docs/engineering/ui-ux-governance.md` 第 5 节已记录确认与范围；`EX01/EX02` 本地已整改，P-01–P-07 保持“已实施、对照待补”；本地基线先行、真实后端/真机另列目标环境；既有本机个性和偏好重置保留，不纳入暂缓 |

### 2026-12-23 终批决策（10、首页图表范围）

| 编号 | 决策 | 落盘与边界 |
| --- | --- | --- |
| 10 · Staging 字体基线差异 | 保留现行 Linux/CI 字体渲染基线作为 PR 视觉阻断门禁；Staging 接入若因系统字体差异出现纯像素抗锯齿漂移，优先用固定容器字体环境对齐，**禁止放宽阈值或自动覆盖基线**；仅在人工复核确认非布局回归后定向刷新对应基线并保留前后对照 | 不修改现行 `e2e/visual-regression.spec.ts` 阈值或截图基线；目标环境首次联验时按此口径执行 |
| 首页图表化范围 | 收口为当前已落地的「今日运行时刻轨道 + 7 日执行趋势 + SLA / 文件概览卡」，**本期不再新增首页图表**；后续新增分析型图表统一沉淀至 `/reports` 趋势与导出中心或独立监控页签 | 保持 `1280×720` 与 `1440×900` 一屏密度与首屏加载预算；无额外 UI 改版 |

**至此全部待决策项（1–10 及首页图表范围）已清零**；剩余开放事项仅为需启动真实后端（8080+PG）或目标 Staging/真机/外部 Provider 环境的验收项。

### 2026-12-23 本地复核补充（基线维持只读证据口径）

- `check:ui-harness:full` 在补齐 `e2e/support/ui-harness-mocks.ts` 的 `usage-summary` 数组响应后本地复跑 10/10 通过；`test:e2e:visual` 6/6、`test:e2e:reliability` 14/14（此前同版本已复跑）继续作为本地基线，不代表真实后端/真机。
- 三条任务本地 Mock/Chromium 点击链与 P-01～P-07 改前/改后对照见 [UI/UX 第二阶段基线](../audits/ui-ux/ui-ux-phase2-baseline-2026-12-23.md) 第 5 节；P-02/P-06 局部证据待补，目标环境/真机/真实后端项仍未关闭。
