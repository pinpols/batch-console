# 控制台抽屉视觉优化与形态分流方案

- **基线日期**：2026-11-29
- **当前状态**：阶段一（全站抽屉视觉升级）、阶段二（3 个共享壳组件封装 + 10 处重点页面形态分流）与设计范式文档沉淀均已完成并通过单测/静态检查；后续裸抽屉收口见 [2026-12-06 桌面端 UI 核查](../audits/ui-ux/desktop-ui-audit-2026-12-06.md)，剩余浏览器明暗/视口复验由现行视觉基线、UI Harness 与后续审计记录承接（非本方案独占待办）
- **长期规范沉淀**：选型范式已写入 [控制台交互约定 · 浮层、抽屉与详情承载范式](./ui-interaction-conventions.md#浮层抽屉与详情承载范式)，视觉基线已写入 [设计 Token 治理 · 浮层与抽屉视觉基线](./design-tokens.md#浮层与抽屉视觉基线)

## 1. 背景与问题诊断

当前控制台的新增、编辑与详情查看普遍使用抽屉（`FormDrawer`、`DetailDrawer` 及 25 处原生 `<el-drawer>`）。经源码与交互规范复核，抽屉显得呆板、压迫或别扭的主要原因如下：

1. **视觉形态与主界面割裂**：桌面端默认贴边全高（仅左侧圆角）配合偏深遮罩，视觉上像“拉出一堵墙”，与当前时刻表方向的「浅灰画布 + 圆角白卡片」语言不协调。
2. **内部层级偏平**：抽屉 Header、Body、Footer 均使用 `--color-bg-card` 纯白底，仅靠 1px 细线分隔，滚动与底部操作区边界不够稳固；关闭按钮为原生小图标，缺少悬停反馈。
3. **场景未按任务语境分流**：
   - 短而独立的操作（例如少量字段的快捷参数修改）放进通顶抽屉，下半截大片留白；
   - 带影响预览表或长流程的多步骤操作（如 `880px` 批次日重放）塞进单栏竖滚抽屉，上下滚动长、宽表易挤；
   - `FormDrawer` 保存主按钮附带了 `Save` 图标，与 [设计 Token 治理](./design-tokens.md) 中“保存、提交、取消等文字明确的表单动作默认不附加图标”的约束存在偏差。

## 2. 核心设计决策

总原则：**不整体替代抽屉，先优化抽屉本身，再按任务语境渐进分流。**

### 2.1 形态分流口径（按任务语境，不按字段数机械切分）

| 任务特征 | 推荐承载形态 | 典型场景 | 说明 |
|---|---|---|---|
| **短而独立的操作**（需要聚焦、填完即走、无需对照列表） | **居中 Dialog**（480~560px） | 快捷参数编辑、新建标签/API Key、确认并附审计说明、简单触发 | 高度自适应，避免抽屉下半截大面积留白 |
| **常规上下文编辑 / 简要详情**（需要保留背后列表筛选与分页上下文） | **抽屉**（`FormDrawer` / `DetailDrawer`，以 480~640px 为主） | 告警路由规则、通知渠道/规则、常规资源编辑与 JSON 详情 | 保持为默认列表上下文工具 |
| **边填参数边看预览 / 重型多步骤配置**（需长期滚动、宽表对照或 URL 直达） | **两栏工作台弹层** 或 **独立子页面** | 批次日重放提交、租户配置复制、复杂策略编排 | 两栏工作台左填参数右看预演；需要分享链接或独立生命周期的走路由页 + `FormSection layout="side"` |
| **高频连续逐条只读浏览**（需连续点下一行切换，不反复开关） | **主从分栏（无遮罩，按需试点）** | 执行日志、审批单、死信队列 | 仅限特定高频只读列表，编辑与危险确认仍保持明确模态关系 |

### 2.2 全局抽屉视觉升级（Floating Sheet + 浅灰头尾 + 纯白正文）

经开发期样板对比（现状贴边 / 精细贴边 / 悬浮卡片 / 悬浮+灰底白卡片），定稿采用**悬浮卡片 + 浅灰头尾 + 纯白正文**，不采用正文灰底再套白卡片（避免“白面板里套白卡片”显得琐碎沉重）：

1. **外轮廓响应式回落**：
   - 桌面宽屏（`>= 960px` / `60rem`）：`.el-drawer.rtl` / `.el-drawer.ltr` 四周留 `12px` 边距（`height: calc(100% - 24px)`）、四角 `var(--radius-content)` 圆角 + `1px solid var(--color-border)` 描边 + 柔和投影，与主界面卡片语言统一；
   - 窄桌面（`< 960px`）：自动回落全高贴边，避免挤压可用宽度；
   - 移动端（`<= 640px` / `40rem`）：保持全宽无圆角。
2. **头 / 身 / 脚层级**：
   - Header / Footer 使用 `--color-bg-subtle` 微底色 + `1px solid var(--color-border-light)` 稳固上下边界；
   - Body 保持 `--color-bg-card` 纯白底，继续沿用 `FormSection` 的“标题 + 说明 + 分隔线”轻结构。
3. **遮罩与关闭按钮**：
   - 模态遮罩调轻为轻雾感（浅色 `rgb(15 23 42 / 24%)`，深色 `rgb(2 6 23 / 54%)`），保留 `backdrop-filter: blur(2px)` 与 `prefers-reduced-motion` 退化；
   - 关闭按钮升级为 `30×30` 圆角悬停块（`--radius-control` + `--color-bg-hover`）。
4. **表单主按钮规范收口**：
   - `FormDrawer` 保存主按钮移除多余的 `Save` 图标。

## 3. 分阶段实施计划

### 阶段一：低风险规范收口与全局抽屉视觉升级（当前阶段）

- [x] `FormDrawer.vue` 移除主保存按钮图标，并在 `FormDrawer.test.ts` 补齐断言。
- [x] 在 `src/styles/element-override.css` 合入宽屏悬浮卡片、窄屏贴边回落、浅灰头尾、圆角关闭按钮与轻雾遮罩。
- [x] 同步更新 [控制台交互约定](./ui-interaction-conventions.md) 的形态分流与抽屉视觉说明。
- [ ] 浏览器真实页面复核：在 `1440×900` 与 `1280×720` 下，覆盖浅色与深色主题，检查短表单、常规多分组编辑、带预览长流程（如 `SystemParameterList`、`AlertRoutingPanel`、`BatchDayReplay`）及嵌套弹层/滚动/固定 footer 表现。
- [ ] 按 [设计 Token 治理](./design-tokens.md) 要求运行并复核视觉回归（`npm run test:e2e:visual`）。

### 阶段二：共享壳组件封装与重点样本形态分流（已落地）

- [x] **共享形态壳组件封装**（避免各页重复造轮子）：
  - `src/components/common/FormDialog.vue`：与 `FormDrawer` 对称 API 的居中短表单弹窗壳，统一宽度档位、副标题说明、底部按钮顺序及保存中防关闭/防重复提交。
  - `src/components/common/WorkspaceDialog.vue`：大尺寸左右两栏工作台弹层（宽屏左右并排、窄屏自动回落单栏）。
  - `src/components/common/SplitDetailInspector.vue`：高频只读列表无遮罩主从检查器（宽屏 `>= 1100px` 右侧并排、支持连续切行与 `Esc` 关闭，窄屏自动回落 `DetailDrawer`）。
- [x] **短表单迁移至 `FormDialog`**：`SystemParameterList.vue`、`TagResourceTab.vue`、`ApiKeyList.vue`（消除创建后紧接居中密钥弹窗的割裂）、`QueueConfig.vue` 节假日表单（消除抽屉叠抽屉）、`BatchDayWindow.vue` 批量补跑触发。
- [x] **带预览长流程升级为 `WorkspaceDialog`**：`BatchDayReplay.vue` 提交重放（左填参数、右看实时影响预演表与分页）；其余常规多分组编辑抽屉及 `TenantCopyConfigDialog` / `TenantInitConfigDialog` 保留悬浮卡片抽屉。
- [x] **高频只读列表接入 `SplitDetailInspector`**：综合查询下全部 4 个排障页签（`ExecutionLogsTab.vue`、`RetriesTab.vue`、`ChannelReceiptsTab.vue`、`DeadLettersTab.vue`）统一接入宽屏无遮罩右侧检查器与窄屏抽屉回落。

## 4. 验收与风险边界

- **静态与单测门禁**：`FormDrawer.test.ts`、`npm run typecheck`、ESLint、`npm run check:docs`。
- **视觉与响应式验证**：阶段一代码合入前需在浏览器中实测浅色/深色主题、宽屏（`1440×900`）/ 偏窄桌面（`1280×720`）/ 移动端（`<= 640px`），确认悬浮边距不影响嵌套下拉/日期选择器定位与长表单滚动。
- **不扩大范围**：原生 `<el-drawer>` 的 25 处特殊流程不强行套 `FormDrawer`，统一随全局样式受益，后续仅按阶段二逐页评估形态。
