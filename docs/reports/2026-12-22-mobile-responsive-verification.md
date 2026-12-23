# 移动端响应式布局整改与联验（2026-12-22）

对应[桌面控制台全局响应式适配治理方案](../engineering/responsive-layout-governance.md#手机端整改响应式布局与全量入口)中的 MR1–MR3。基线为 `main@8a1d12f48` 加工作区原有未提交修改。本轮仅修改巡检清单、Mock 夹具、测试与文档，未修改 `/m/*` 应用 UI、布局或交互；工作区原有的主题/图标、MApprovals 自审批提示等改动保持原样，未计入本轮 UI 变更。

## 结论

- **MR1 巡检修正：完成**。路由清单升级为 15 个页面 + 2 个重定向的显式期望表，并以路由表单元测试校验覆盖；动态 ID、重定向、最终 URL、正文、选中底栏和受限权限落点进入无后端 Harness；底栏选择器改为 `.mobile-tab-bar` 下的 `.mobile-tab`，匹配数为 0 直接判违规；独立离线壳层单列验证；故意缺失一项的夹具验证覆盖校验会失败。
- **MR2 壳层复核：完成（Chromium 模拟量测）**。在 320×568、390×844、430×932、844×390 明暗主题下，顶栏/底栏固定与命中区、正文末项可达、吸顶筛选条、局部横滑、搜索展开、账号弹层、密码提示/降级横幅、安装提示与独立模式 JS 分支均通过。记录 1 条既有观察：320px Outbox 键盘聚焦末项时焦点环仅有约 12px 进入可视区；按红线未顺手调整 UI，保留横滑设计并留待单独评审。
- **MR3 联验：完成 Chromium 等效模拟，真机项待补**。17 个入口保留前后截图、控件边界与操作路径，14 张截图字节一致，3 张差异仅在状态脉冲/重连指示器的小区域；横竖屏与视口高度变化不重置筛选、不重新取数；减少动效与大字体等效视口通过。尚未在真实 WebKit/iOS Safari、Android Chrome 真机、PWA 独立模式真机壳层、真实软键盘与系统字体放大下验收。

## 环境与数据

| 项 | 内容 |
| --- | --- |
| 角色 | `ui-harness-admin`（`ROLE_ADMIN`，租户 `ta`）；受限权限夹具为 `ROLE_TENANT_USER`（菜单子集：概览、告警、作业、文件、日志、工作流运行/定义） |
| 语言 / 主题 | 默认 `zh-CN`；浅色与深色（明暗） |
| 浏览器 / 服务 | Playwright `1.64.1` / Chromium headless，本地 Vite 开发服务 |
| 数据来源 | `installUiHarnessMocks` 确定性 Mock Console API；动态 ID 固定夹具 `1001`、`7`、`3`；非真实后端联调 |
| 截图与边界清单 | [`assets/mobile-responsive-2026-12-22/manifest.json`](./assets/mobile-responsive-2026-12-22/manifest.json)（含 `before/`、`after/` 17 组 390×844 浅色截图） |

Mock 补充了详情、工作流进度快照、工作流定义图、概览汇总、每日进度、告警、工作流运行、Worker、执行日志、系统状态和心跳空响应，使 17 个入口都有可断言的正文数据，而非停留在“通用夹具为空/加载失败”。

## MR1 巡检修正

- 新增 [`src/router/mobileRouteInventory.ts`](../../src/router/mobileRouteInventory.ts)：列出 `/m`、`/m/catchup` 两个重定向和 15 个页面的路由模式、访问夹具、最终路径/查询、正文选择器与文案、底栏归属、菜单路径、角色和权限元数据。
- 新增 [`src/router/mobileRouteInventory.test.ts`](../../src/router/mobileRouteInventory.test.ts)：
  - 对照 `src/router/index.ts` 的 `/m` 路由树校验清单无缺失、无多余，并核对路由名、动态夹具匹配、重定向目标、`minRole`、`permissions` 与 `mobileMenuAccess`。
  - 故意移除 `/m/files` 的夹具使覆盖校验返回 `missing: ['/m/files']`，证明缺项会失败。
- [`e2e/ui-invariant-harness.spec.ts`](../../e2e/ui-invariant-harness.spec.ts)：
  - `FULL_MOBILE_ROUTES` 改为直接由清单派生，不再手写截断数组。
  - 逐项断言最终 `pathname/search`、正文锚点可见且包含期望文案、页面根节点存在、底栏入口 `href` 与顺序（任务 Tab 允许 `?slaBreached=1` 等徽标查询串，只比较 pathname）、主 Tab 选中态；重定向 `/m` 与 `/m/catchup` 同样断言落点和正文。
  - 底栏从失配的 `.m-tabbar` 改为 `.mobile-tab-bar .mobile-tab`；无匹配、缺底栏、权限/顺序不符、独立离线壳层仍显示底栏均判违规。
  - 受限角色夹具验证：`/m/approvals`、`/m/catchup`、`/m/workers`、`/m/outbox` 被权限/角色拦截后实际落到 `/m/ops/summary`，`/m/files` 保持可达；底栏按权限只显示 3 项且顺序为概览、告警、任务。
  - 独立离线状态单列：`/m/system/status?offline=1` 且状态接口失败时落入 `.is-standalone-status` 壳层，顶栏与底栏均隐藏，离线面板可见；横屏 844×390 无页面级横向溢出。

## MR2 壳层复核量测

以下为无头 Chromium 下实测值（`env(safe-area-inset-*)` 在该环境为 0；真机安全区值待补验）。

| 检查项 | 实测结果 |
| --- | --- |
| 顶栏 `MobileAppBar` | `position: fixed; top: 0`，高度 42px（padding-top 4px）；搜索/头像/返回/品牌控件高度 30–34px，无控件矩形交叠 |
| 底栏 `MobileTabBar` | `position: fixed`，高 55px，距视口底 6px；320px 宽时宽 300px，390/844 宽时最大 368px；4 个 `.mobile-tab` 高 45px，中心命中均落在自身或子节点，均在视口内 |
| 内容与末项可达 | `.mobile-layout__content` 单滚动容器，`overflow-y: auto`，底部留白 70px；各测试页滚到底后末项底边均小于底栏顶边（如 320×568 概览末项 498.4 < 底栏 507；390×844 账户末项 765 < 底栏 783） |
| 吸顶筛选条 | `.m-tabs` 在滚动后 `position: sticky; top: 44px`，位于顶栏（底 42px）下方，未发生遮挡 |
| 整页溢出与裁切 | 所有场景 `scrollWidth - clientWidth = 0`；未发现 `overflow-x: hidden/clip` 内层裁切可交互控件；合法局部横滑仅 Outbox 五项筛选（320px：内容宽 356 / 可视宽 298，`overflow-x: auto`） |
| Outbox 横滑与焦点 | 横滑到末项后可完整显示并点击；键盘可聚焦末项但仅约 12px 宽进入可视区，焦点环被部分裁切（既有行为，见下方观察项） |
| 搜索展开（告警 320px） | 顶栏底 42；搜索胶囊区 44–143.84，输入框 246×32；状态条 top=146，与搜索区/顶栏无重叠；整页无横向溢出 |
| 账号底部弹层（844×390） | 宽 460、高 331.5（`max-height: 85dvh`），左右 192–652、顶部 58.5、底部 390 在视口内；`overflow-y: auto`（scrollHeight 444 / clientHeight 332）；打开后焦点进入，Shift+Tab 落到退出按钮且可见，Esc 关闭并归还焦点到触发按钮 |
| 密码提示横幅（390×844） | 顶栏底 42，横幅 46–121.5，正文首项 top=129.5（stack 底 121.5 之后），无重叠、无溢出 |
| 降级横幅（390×844） | 横幅 46–142.1，正文首项 top=150.1，无重叠、无溢出 |
| iOS Safari 安装提示 | iPhone Safari UA 下 1.5s 后出现，矩形 16–374 × 674.1–762，位于底栏顶 783 上方；关闭按钮可隐藏；独立模式桩下不出现 |
| 既有观察项 | Outbox 320px 键盘聚焦末项时焦点环只有约 12px 可见（末项矩形 298–364，容器 10–310）。本轮按红线未改 UI/交互，横滑设计保留，后续单独决定是否增强 focus 滚动可见性 |

## MR3 联验与前后截图

| 场景 | 结果 |
| --- | --- |
| Android Chrome 参数模拟（Pixel 5） | 壳层几何、4 个底栏入口、触控命中、整页无溢出通过（Chromium 模拟，非真机） |
| iPhone Safari UA 视口模拟（390×844） | 壳层几何与底栏通过（Chromium 内核 + iOS UA/触控参数，未运行 WebKit） |
| PWA 独立模式 | 以 `matchMedia('(display-mode: standalone)')` + `navigator.standalone` 桩验证 JS 分支：隐藏安装提示、无溢出；未复现 WebKit 独立壳层的 `100lvh` 媒体规则 |
| 横竖屏与软键盘视口变化 | `/m/alerts` 选择“已确认”并展开搜索后，在竖屏→横屏→竖屏及高度缩至 420px 时，筛选均保持 `aria-pressed="true"`、搜索框保持聚焦且可见、`queries/alerts` 请求数不变、无整页横向溢出 |
| 减少动态效果 | `prefers-reduced-motion: reduce` 生效；`.mobile-tab`、`.m-tab`、`.m-card` 计算过渡/动画时长 ≤ 0.02ms；账号弹层可正常打开、Esc 关闭 |
| 大字体/缩放等效视口 | 320×568 下复验 Outbox 壳层与底栏 4 项、触控命中、局部横滑及末项可达，无整页溢出；未模拟真实系统字体放大 |
| 前后截图与边界 | 同一角色、Mock 数据、语言与 390×844 视口下，17 个入口前后截图与边界见资产清单：14 张字节一致，3 张（`/m`、`/m/ops/summary`、`/m/workflow/run/7`）仅在状态脉冲/重连提示等动态指示器区域有 43/45/171 个像素变化（总计 329,160 像素，均 < 0.06%）；所有入口的最终路径、溢出、底栏数量、错误边界、原生选择器等结构指标前后一致 |

## 执行命令与结果

| 命令 | 结果 |
| --- | --- |
| `npx vitest run src/router/mobileRouteInventory.test.ts` | 3 项通过 |
| `npx vitest run src/layout-mobile/ src/views-mobile/` | 28 个文件 / 138 项通过 |
| `UI_HARNESS_FULL=1 UI_HARNESS_SKIP_AXE=1 node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs --grep "移动端 /m"` | 1 项通过，覆盖 17 个入口 |
| `UI_HARNESS_SKIP_AXE=1 node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs --grep "移动端"` | 5 项通过（全量入口、权限/离线、壳层多视口、交互/横幅/安装提示、设备模拟/动效/横竖屏） |
| `UI_HARNESS_SKIP_AXE=1 node scripts/run-playwright.mjs test --config playwright.ui-harness.config.cjs --grep "桌面端多视口"` | 1 项通过（代表性桌面回归，确认 Mock 补充未影响桌面代表页） |
| `E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/mobile-accessibility.spec.ts --project=chromium --workers=1 --retries=0` | 15 项通过（首次与另一 Playwright 进程并行时共享 `test-results` 产物目录出现一次 teardown ENOENT，单独重跑通过） |
| `E2E_SKIP_GLOBAL_SETUP=1 node scripts/run-playwright.mjs test e2e/mobile-smoke.spec.ts --project=chromium --workers=1 --retries=0` | 9 项通过 |
| `npm run typecheck`、定向 `eslint --max-warnings=0`、`check:test-fixture-sources`、`check:docs`、`check:css-tokens`、`check:ui-antipatterns` | 通过 |

以上浏览器用例均基于确定性 Mock 响应，不代表真实后端业务验收。

## 未验证与例外

- **真机与 WebKit 未验证**：本机 Playwright 仅安装 Chromium；iOS Safari、真实 Android Chrome、PWA 已安装独立模式、真实软键盘弹出/收起、系统大字体均需目标设备补验。
- **PWA CSS 独立模式规则未实际命中**：独立模式测试只验证了 JS 判定分支，未在 WebKit 下触发 `@media (display-mode: standalone)` 的 `100lvh` 高度规则。
- **角色与数据状态未穷尽**：受限角色仅覆盖 `ROLE_TENANT_USER` 菜单子集；空态、错误态、全部角色、真实审批/导入/发布写操作与真实租户切换不在本轮模拟验收范围。
- **全量桌面模式未计入本轮**：全量桌面 Harness 仍有与本轮手机端无关的既有 Mock 覆盖缺口；本轮只以移动端全量入口与代表性桌面回归作为通过依据。
- **既有观察项待单独评审**：320px Outbox 横向筛选的键盘焦点可见性；保留现有横滑设计和交互，不在本轮顺手修改。

## 2026-12-23 合入复验

本批记录在最新 `main`（`87a30d507`，含 #539）的隔离分支上合入并重新执行，结果与上文一致：

| 命令 | 结果 |
| --- | --- |
| `npx vitest run src/constants/theme.favicon.test.ts src/router/mobileRouteInventory.test.ts src/views-mobile/MApprovals.context.test.ts` | 3 个文件 / 20 项通过 |
| `npm run test:unit` | 548 个文件 / 3065 项通过 |
| `npm run check:ui-harness` | 10 项通过（桌面多视口、5 项移动端、R4、OpsSummary 七视图、审批操作列、axe）；代表集 114 条路由，0 违规 |
| `npm run typecheck`、`npm run lint:check`、`check:docs`、`check:i18n`、`check:test-fixture-sources`、`check:test:quarantine` | 通过 |

- 移动端全入口 Mock 通过 `UiHarnessMockOptions.mobileFixtures` 仅在移动端用例启用，避免新增的 `ops/summary` 等响应改变桌面代表页既有夹具；移动端与桌面用例在同一次 Harness 运行中分别通过。
- 上文“主仓 MApprovals 目前有独立的提示位置变更”现与本批一并合入（按钮保留「通过」文案并补充禁用说明与状态提示），见 `CHANGELOG.md` 2026-12-23 条目。
- 证据边界不变：以上为确定性 Mock / Chromium 结果，真实 WebKit/iOS Safari、Android 真机、真实软键盘、系统字体放大、PWA 独立壳层与真实后端仍待目标环境验收。


## 2026-12-23 Outbox 焦点环收口

按 2026-12-23 决策保留横向滚动与视觉样式，仅修复键盘反馈：`MOutbox.vue` 在 `.m-tabs` 的 `focusin` 中仅对 `:focus-visible` 目标按容器可视区滚动并预留 6px 焦点环空间；`e2e/ui-invariant-harness.spec.ts` 将旧断言改为真实键盘 Tab 逐项聚焦、等待两帧后测量末项与 `outline width + offset`，修复原断言在 `focus()` 前取矩形的漏洞。独立分支本地 Chromium 复跑 320px 移动端横滑用例通过，旧观察项（约 12px 可见）关闭；真机与系统键盘边界不变。
