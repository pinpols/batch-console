# 动效体验、零跳变与无阻塞刷新治理规范

- **文档状态**：已落地实施（2026-12-31，配对分支 `feature/console-ui-polish-atomic-json-2026-12-31`）
- **适用范围**：`batch-console` 桌面端全局壳层、弹层/浮层、路由与页内 Tab 切换、表格加载与工具栏刷新交互；移动端 `/m/*` 沿用 [移动端 UI 范式](./mobile-ui-paradigm.md) 现有 iOS 导航与 Dock 动效体系。
- **关联规范**：[设计 Token 治理](./design-tokens.md) · [控制台交互约定](./ui-interaction-conventions.md) · [全局数据响应式治理方案](./data-reactivity-governance.md)

---

## 1. 背景与实测基线（2026-12-31 Chromium `1440×900` 巡检）

结合全站源码审查与本地真实后端（`http://localhost:5173`）连续切页及 Layout Shift（CLS）采集，确认全站动效与加载体验存在三大类问题：

| 问题域 | 实测现象与代码证据 | 根因 |
| --- | --- | --- |
| **切页一闪与高度跳变** | 切换至 `/governance/queues`、`/governance/quota`、`/approvals` 首帧 `wsH: 0 → 779`；`/files`、`/system/settings` 首帧骨架屏 `opacity: 0`（空白闪一帧再出表格） | `DefaultLayout.vue` 的 `<Transition name="page-fade" mode="out-in">` 叠加 `.page-fade-leave-active { display: none !important }` 造成离场帧主区塌陷；`TableSkeleton` 整卡 120ms `opacity: 0` 延迟与固定 `max 460px` 高度导致空白闪动与高度跳变 |
| **异步块撑开与顶栏横幅跳动（CLS）** | `/system/settings?tab=atomic-task-types` 实测 `CLS = 0.2084`；`/system/users` 与 `/approvals` 实测 `CLS = 0.0442 / 0.0363`（整块顶栏与主区下移/上跳） | `AtomicRuntimePanel` 在运行门控接口返回前瓷砖高度仅 1 行，返回后撑开 2 行将下方主工作区整体下推；`PasswordNoticeBanner` / `NoTenantBanner` 显隐直接 `v-if` 瞬切无高度过渡 |
| **桌面浮层与弹层非对称/老式动画** | Select/Dropdown/Popover 展开呈 `scaleY(0)` 压扁拉伸；`el-dialog`/`CommandPalette` 有进无出；`SplitDetailInspector` 与 `RawJsonDisclosure` 均 `v-if` 硬切；`.sub-tabs-underline` 蓝条宽度不插值；按钮缺少 `:active` 微按反馈 | 未统一覆盖 Element Plus 默认 `el-zoom-in-top` / `dialog-fade-leave` / `el-message-fade` 与共享折叠容器过渡 |
| **极速刷新无体感反馈** | 局域网/缓存接口 15–60ms 返回时，约 30+ 未接入 `useListFilterFeedback` 的页面点击刷新后按钮几乎零帧转动、`el-loading`（220ms 延迟）完全不出现，用户误判“没加载/没生效” | 仅靠请求期间的布尔 `loading` 驱动按钮与遮罩，缺少“零阻塞数据上屏 + 视觉最低一圈旋转/进度光条扫过”的统一触觉确认机制 |

---

## 2. Apple HIG（macOS / iOS）动效治理准则

1. **快起慢刹，退场更干脆**：
   - 入场统一使用缓出曲线 `var(--motion-ease-standard)`（`cubic-bezier(0.22, 1, 0.36, 1)`），时长控制在 `140–260ms`；
   - 退场统一更短更利落（`110–180ms cubic-bezier(0.4, 0, 1, 1)`），绝不拖慢连续运维操作。
2. **只动合成属性与安全 Grid 行高**：
   - 优先 `transform`、`opacity`；折叠伸缩统一使用 CSS Grid `grid-template-rows: 0fr ↔ 1fr`（配合 `overflow: hidden; min-height: 0`），禁止用 `flex-direction` 翻转或 `height: auto` 硬切。
3. **零阻塞刷新确认（Zero-Blocking Refresh Feedback）**：
   - **禁止**通过人为 `sleep` 阻塞真实数据渲染；数据返回即刻上屏；
   - 同时由共享组件保证刷新图标至少完成 **1 整圈顺滑旋转（`460ms`）**、并在表格顶部扫过一条 **最低 `360ms` 不拦截点击的 2px 轻进度光条**，确保 15ms 极速响应也有明确、克制的“已更新”体感。
4. **无障碍降级全覆盖**：
   - 所有新增过渡与关键帧必须在 `@media (prefers-reduced-motion: reduce)` 下清零 `transition` / `animation` 与位移动效，业务状态与完成反馈不依赖动画结束。

---

## 3. 整改清单与落点映射

| 编号 | 整改项 | 核心文件 | 验收标准 |
| --- | --- | --- | --- |
| **M1** | **全局浮层去压扁（macOS Popover）** | `src/styles/element-override.css` | 覆盖 `.el-zoom-in-top` / `.el-zoom-in-bottom`，用 `scale(0.96) + translateY(±4px) + opacity`（入 `160ms` / 出 `110ms`）替代 `scaleY(0)` |
| **M2** | **弹窗 / 确认框 / 抽屉对称与非对称曲线** | `src/styles/app.css` | 补齐 `.dialog-fade-leave-active`（`140ms scale(0.975)` 淡出）；`ElMessageBox` 清脆弹出与轻退；`el-drawer` 进 `260ms` / 退 `180ms`；`ElMessage` 顶部轻滑入与利落上滑收起 |
| **M3** | **页内 Tab 与按钮微触感** | `src/styles/element-override.css`、`src/styles/app.css` | `.sub-tabs-underline` 指示条同步过渡 `transform` 与 `width`；激活 `.el-tab-pane` `140ms` 柔和显现；非禁用/非链接 `.el-button:active` 补齐 `scale(0.975)` 微阻尼反馈 |
| **M4** | **主从检查器与折叠披露平滑伸缩** | `src/components/common/SplitDetailInspector.vue`、`src/components/common/RawJsonDisclosure.vue` | `SplitDetailInspector` 面板接入 `<Transition>` 右滑进出；`RawJsonDisclosure` 保持首次懒挂载并升级为 CSS Grid `0fr ↔ 1fr` 平滑展开/收起 |
| **M5** | **切页零白闪与高 CLS 热点清零** | `src/layout/DefaultLayout.vue`、`src/styles/app.css`、`src/components/table/TableSkeleton.vue`、`src/views/system/components/AtomicRuntimePanel.vue`、`src/components/common/PasswordNoticeBanner.vue`、`src/components/common/NoTenantBanner.vue` | 去除 `<Transition name="page-fade">` 的 `mode="out-in"` 塌陷帧；`TableSkeleton` 填满卡高且卡片外框即时可见、仅内部微光延迟 80ms 淡入；`AtomicRuntimePanel` 固定瓷砖最小高度并在加载期占位（消除 `0.2084` CLS）；顶部横幅接入高度平滑收起过渡 |
| **M6** | **极速刷新零阻塞视觉确认** | `src/composables/useRefreshSpin.ts`、`src/components/table/ListPageQueryBar.vue`、`src/components/table/OpsFilterToolbar.vue`、`src/components/table/ProTable.vue`、`src/views/system/components/AtomicRuntimePanel.vue` | 抽象 `useRefreshSpin` 并在全局工具栏与 `ProTable` 内统一落地：刷新点击后图标顺滑旋转至少 1 整圈（`460ms`），表顶 2px 进度光条平滑扫过至少 `360ms` 且不锁死鼠标交互 |

---

## 4. 验证策略与结果

- **静态与单测门禁**：`vitest`（含 `useRefreshSpin.test.ts`、`ListPageQueryBar.test.ts`、`RawJsonDisclosure.test.ts`、`SplitDetailInspector.test.ts`、`LayoutSidebar.subgroups.test.ts`）、`check:maintainability`、`check:css-tokens`、`check:ui-antipatterns`、`check:docs`、`check:docs-freshness`、`lint:check`、`vue-tsc --noEmit`。
- **真实浏览器回归**（`http://localhost:5173`，`1440×900`）：
  - 多路由连续切换 CLS 与首帧对比：
    - `/system/settings?tab=atomic-task-types`：CLS **`0.2084 → 0.0001`**（降低 `99.95%`，4 张执行器门控卡与下方主工作台全程零跳变）；
    - `/approvals`：CLS **`0.0363 → 0.0001`**，骨架外框首帧 `opacity: 1` 无白闪塌陷；
    - `/files`、`/governance/queues`：首帧工作区高度直接稳定在 `779px` / `697px`（消除 `0px` 塌陷帧），表头列宽与顶栏右侧按钮无位移；
  - 极速刷新实测（`/governance/queues`）：点击后 `100ms` 确认 `.is-refresh-spinning` 顺滑旋转中，`620ms` 后自动复位，且不阻塞数据即时渲染；全程 0 条控制台/页面报错。
