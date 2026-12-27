# 移动端 UI / UX 体验评审与三阶段优化方案

- **评审日期**：2026-12-27
- **初评代码基线**：`batch-console` `main`（`2e0221f0e`）
- **检查范围**：Chrome 320px、375px 模拟视口 + 模拟业务数据（告警中心、作业实例、文件列表、我的账户、登录页）
- **证据边界**：阶段记录，基于 Chrome 模拟视口与模拟业务数据，尚未完成真实 iPhone / Android 真机验收；三阶段已合并，最新发现见文末合并后复核。

---

## 1. 总体结论

当前移动端已形成统一的磨砂玻璃、圆角卡片、轻量配色与 4-Tab 底部悬浮导航视觉基调。本轮优化不推翻重做、保留现有 4 个底部主导航与叠卡交互，重点围绕**值班人员单手操作、快速发现异常、快速完成处置**进行信息密度、触控面积与视觉层级收敛。

---

## 2. 优先级清单

| 优先级 | 优化项 | 当前问题 | 优化目标 | 归属阶段 |
| --- | --- | --- | --- | --- |
| P1 | 按钮触控面积 | 部分卡片与内联按钮高度仅 24px–30px | 常用操作扩大至 40–44px 触控区域 | 第一阶段 |
| P1 | 底部导航遮挡 | 内容滚动到导航下方时透出文字和按钮 | 增强磨砂不透明度、模糊度与底部渐变遮罩及留白 | 第一阶段 |
| P1 | 告警信息密度 | 每张卡片占用较多纵向空间 | 突出异常原因与相对时间，折叠次要字段，普通手机首屏扫描 ≥ 3 条 | 第二阶段 |
| P1 | 危险操作防误触 | 关闭、静默、确认按钮紧邻 | 突出单条「确认」，静默/关闭收进「更多」底部菜单并保留二次确认；不恢复批量确认 | 第二阶段 |
| P2 | 页面视觉层次 | 顶栏、页签、卡片、按钮均用胶囊/磨砂 | 磨砂集中于顶栏、底栏、吸顶页签与抽屉，内容卡片回归干净实体底 | 第一阶段 |
| P2 | 空状态与错误恢复 | 暂无数据时页面空旷 | 统一空状态/错误恢复组件，给出原因说明与下一步操作 | 第一阶段 + 第二阶段 |
| P2 | 搜索筛选 | 多级筛选占用首屏 | 统一顶栏搜索入口与底部筛选面板 | 第二阶段 |
| P2 | 时间展示 | 完整日期时间占空间 | 默认相对时间（如「3 分钟前」「昨天 18:30」），点击切换完整时间 | 第一阶段 + 第二阶段 |
| P2 | PWA 安装引导 | 1.5s 即弹出且仅支持 14 天关闭 | 延迟展示（12s），支持「不再提示」长期关闭 | 第一阶段 |

---

## 3. 各页面具体优化方向

1. **告警中心（优先级最高，第二阶段）**：移除卡片内与当前页签重复的状态字段；默认折叠 Trace ID（保留查看与复制入口）；时间改用相对时间并可点击查看完整时间；静默、关闭收入底部「更多」操作面板并保留二次确认；保持仅单条确认，不恢复批量确认；处置成功后提供明确反馈。
2. **作业实例及详情（第二阶段）**：运行中突出进度条与耗时；失败时将失败原因前置；成功作业保持压缩与叠卡展示并增强展开辨识度；实例编号、Trace ID 等技术参数收进详情；终止、重跑等危险操作集中于底部操作面板。
3. **文件列表（第二阶段）**：文件名支持中间省略（保留前缀、日期与扩展名）；空字段不单独占行；失败文件直接展示简短失败原因；文件大小与接收时间合并一行；保持轻量筛选并对缺失/延迟/重复状态提供清晰标识。
4. **审批页面（第二阶段）**：同步接入相对时间、统一空状态/错误恢复与 40px+ 触控操作区。
5. **我的账户（第三阶段）**：借鉴 iOS 设置改造为分组设置列表（账号信息 / 登录与安全 / 设备与会话 / 偏好设置 + 退出登录），每项整行可点击进入子视图或底部抽屉，减少首页碎片小按钮。
6. **登录页面（第三阶段）**：保留现有 320px 无溢出与 44px 主按钮表现；优化 Passkey 优先展示与记住上次登录方式、验证码软键盘适配、MFA 一键粘贴验证码与企业登录动态展示。

---

## 4. 全局视觉目标

| 设计项 | 目标值 |
| --- | --- |
| 页面水平边距 | `12–16px`（`clamp(12px, 3.5vw, 16px)`） |
| 卡片圆角 | `16–20px`（标准卡片 `16px`，叠卡顶檐 `18px`） |
| 卡片间距 | `10–12px` |
| 页面标题 | `17–20px`（`19px`） |
| 卡片标题 | `15–16px`（`15px`） |
| 正文 | `14px` |
| 辅助信息 | `12–13px` |
| 主要按钮高度 | `44px` |
| 常用触控区域 | 至少 `40px`，优先 `44px` |
| 底部导航 | 保留悬浮磨砂风格，增强防透字与底部安全留白 |
| 动画 | `180–250ms`，完整支持 `prefers-reduced-motion: reduce` |

---

## 5. 三阶段实施进度追踪

| 阶段 | 范围 | 状态 | 说明 |
| --- | --- | --- | --- |
| 第一阶段：全局体验优化 | 触控区域统一（40–44px）、底部导航防透字遮罩与留白、卡片磨砂降噪与字阶/间距收敛、`MEmptyState` / `MRelativeTime` / `presentActionMenu` 共享基础设施、`MInstallHint` 延迟与长期关闭 | 已合并（#580） | 长期规范已同步回填至 [移动端开发范式](../../engineering/mobile-ui-paradigm.md) |
| 第二阶段：核心业务页面 | 告警中心、作业实例及详情、文件列表、审批页面 | 已合并（#581） | 告警密度重构与底部「更多」菜单、作业运行进度条/耗时与失败原因前置、文件中间省略与空字段去噪、全量接入 `MRelativeTime` 与 `MEmptyState` |
| 第三阶段：账户与个性化 | 我的账户设置化改造、登录体验优化、深色模式与无障碍复核 | 已合并（#582） | 我的账户 iOS 设置分组（账号信息 / 登录与安全 40px+ 触控区 / 偏好设置外观与时区 / 退出登录）、登录页 Passkey 置顶优先与 MFA 一键粘贴/软键盘适配；真实 iPhone / Android 真机验收待人工复核 |

## 合并后复核（2026-12-27 08:42 北京时间启动）

**08:42 初次复核结论**　三期合入 main，共 37 个变更文件。已发现 6 项待处理问题，优先修正作业查询条件和 MFA 粘贴归属。移动告警仅保留单条确认，批量确认已按产品决定下线。

| PR | head → 合并提交 | GitHub 检查 | 复核重点 |
| --- | --- | --- | --- |
| [#580](https://github.com/pinpols/batch-console/pull/580) | `13f1e6448` → `6737c76e5` | 18 成功，9 跳过 | 触控区、底栏、安装提示、空状态、相对时间和操作菜单 |
| [#581](https://github.com/pinpols/batch-console/pull/581) | `c3fd68142` → `5ee99062c` | 18 成功，8 跳过 | 告警单条操作、作业列表及详情、文件和审批 |
| [#582](https://github.com/pinpols/batch-console/pull/582) | `89e1e0272` → `ef4767d7e` | 18 成功，8 跳过 | 账户分组、偏好、退出、Passkey 排序、MFA 粘贴 |

### 业务与交互问题

1. **P1 M01 作业清空筛选后仍漏查历史记录（#581）。** `MJobInstances.vue:444–450,731–740`。375px 进入搜索，选今天，空状态点清除筛选，界面变为全部时间，但最后一笔 pageSize=15 请求仍带 startDate 和 endDate，均为 2026-12-27。仅清了 timePreset，日期仍在 query 中。建议统一重置查询条件再刷新，验证列表、统计、下一页均无旧日期，能显示前一天记录。
2. **P1 M02 迟到的粘贴结果会提交给新挑战（#582）。** `Login.vue:452–455,513–545`。375px 模拟账号 A 等待剪贴板读取，返回并用 B 进入第二次验证，再释放 A 的六位模拟码。未在 B 输入，仍观测到针对 B 的一次验证请求。失败会结束当前挑战，未发现登录绕过。建议读取前记录 challengeId、authFlowRevision 和输入版本，返回时核对页面存活、挑战、手动编辑和提交状态。换账号、取消、手动改写后旧读取不得填入或发起请求。
3. **P2 M03 列表无法展示承诺的进度与失败原因（#581）。** `MJobInstances.vue:242–264,742–763,781–789` 和 `MFileList.vue:529–584` 通过类型断言读取额外字段。配对后端 `091818f82` 的 ConsoleQueryController、ConsoleJobInstanceResponse、ConsoleFileRecordResponse 及生成类型均未提供作业 progressPercent、completedPartitions、totalPartitions、failureReason 等或文件 fileSize、receivedAt、failureReason 等字段。作业列表只能显示不定进度，失败原因分支没有数据。建议先明确列表摘要契约，必要时补后端并重新生成类型，避免每行请求详情。拿实际列表结构验证已知与未知进度、失败和无原因的展示。
4. **P2 M04 文件空状态清除触发重复查询（#581）。** `MFileList.vue:419–425,514–517`。375px 今日到达无结果，点击空状态清除筛选，连续两笔相同的 pageSize=15 无条件列表请求，已排除 pageSize=1 的计数请求。显式 reset 和组合 watch 重复触发。让一个入口负责刷新，分别验证只清关键词、只清日期、同时清状态时各发一笔。
5. **P2 M05 相对时间不会随停留时长更新（#580、#581）。** `MRelativeTime.vue:39–41` 仅依赖传入值，`datetime.ts:345–358` 读取 Date.now()。320px 保持告警时间戳不变，将页面时钟推进 3 分钟，切到完整时间再切回仍显示刚刚。建议共享分钟时钟并在页面恢复可见时校正，覆盖审批、告警及作业卡片，避免每行单独计时。
6. **P2 M06 操作菜单焦点可离开弹层（#580、#581）。** `MActionSheet.ts:220–222,275–280,319–331`。320px 打开告警更多，焦点正确落在取消。按一次 Tab 离开弹层，继续可到背景品牌和搜索。建议复用移动对话框焦点管理，正反向 Tab 始终在菜单内，Escape 关闭后归还触发按钮。补作业终止菜单同场景。

### 验证边界

前端本地 main `ef4767d7e`，对比 `2e0221f0e`。Vitest 定向运行 src/layout-mobile、src/views-mobile、src/views/login 共 46 个文件 210 项通过。Chrome 中文浅色 320×640、375×812，模拟租户管理员及未登录用户，抽查告警、作业、文件、账户和登录，剪贴板延迟及时间推进为模拟。审批、作业详情以源码和定向测试为主。未验证真实手机、真实剪贴板权限弹窗、硬件 Passkey、外部身份提供方或生产写入。跳过的 CI 项不计入通过。

### 复核问题整改记录（2026-12-27，#583）

| 编号 | 状态 | 整改与验证摘要 |
| --- | --- | --- |
| M01（P1） | 已修复 | `MJobInstances.vue` `clearJobFilters()` 同步清空 `query.startDate`、`query.endDate`、`jobCode`、`traceId`、`page`、`cursor` 后刷新；新增回归单测验证清空「今天」后请求无日期残留并恢复历史记录 |
| M02（P1） | 已修复 | `Login.vue` `handlePasteMfaCode()` 读取剪贴板前快照 `challengeId`、`authFlowRevision` 与 `mfaInputVersion`，返回后严格核对存活态、加载态、挑战与手动输入版本；新增跨账号切换延迟剪贴板回归单测 |
| M03（P2） | 部分修复，见下方复测 | 移除无后端契约支撑的扩展字段类型断言；`MJobInstances.vue` 改用权威字段 `failureClass`（ADR-012）与 `resultSummary`（安全解析）呈现失败原因与可用进度；`MFileList.vue` 改用权威字段 `createdAt`/`updatedAt` 呈现相对到达时间（若未来需展示 `fileSize` 或实时分区百分比，再由后端 OpenAPI 扩展） |
| M04（P2） | 已修复 | `MFileList.vue` `clearAllFiltersAndSearch()` 按是否触发 `watch([statusFilter, arrivalToday])` 决定是否显式 `reset(true)`，消除重复请求；新增单测验证仅发 1 次列表请求 |
| M05（P2） | 已修复 | 新增共享引用计数分钟时钟 `useMinuteClock.ts`（60s 定时 + `visibilitychange` 前台恢复校正），`MRelativeTime.vue` 订阅后自动更新且不产生每行独立定时器；新增推进 3 分钟单测 |
| M06（P2） | 已修复 | `MActionSheet.ts` 为 `presentActionSheet` 与 `presentActionMenu` 增加 `Tab` / `Shift+Tab` 焦点陷阱，Escape 关闭归还触发元素；新增键盘焦点循环单测 |
| 自查 P2 收口 | 已修复 | `MMyAccount.vue` 清理残留死样式 `.m-account__pref-row`/`.m-account__pref-val`；`MAccountSecurityCard.vue` 密码行改为 44px 整行可点击入口；`MAlerts.vue` 链路折叠开关与 `MRelativeTime.vue` 扩大触控区；`Login.vue` 全输入框补齐移动端软键盘聚焦滚动与 Phase 3 单测 |

### #583 合并后复测（2026-12-27 09:07 北京时间启动）

**5/6 通过，M03 部分修复。** [#583](https://github.com/pinpols/batch-console/pull/583) 已合并到 main。前端 `ef4767d7e → 5cde53094`，共 17 个文件。配对后端 `091818f82`。两个 P1 原反例均未再出现。首轮证据保留，当前状态以本节为准。

| 项目 | 结论 | 本轮复测证据 |
| --- | --- | --- |
| M01 作业日期 | 通过 | 375px 选择今天，再从空状态清除，最后一次 pageSize=15 请求已不带 startDate 或 endDate。组件测试覆盖历史失败记录重新出现。 |
| M02 MFA 粘贴 | 通过 | 375px 模拟 A 等待剪贴板、取消、B 进入新挑战，释放旧读取后输入框仍为空，验证请求为 0。另一次等待中手动输入两位，迟到读取未覆盖，验证请求仍为 0。 |
| M03 作业和文件摘要 | 部分修复 | 分类、纯文本失败信息及文件记录时间可用。按后端作业实例摘要结构复测，具体失败原因仍缺失，未证明实时进度和文件失败原因可用。 |
| M04 文件重复请求 | 通过 | 375px 今日到达空状态清除后仅一笔无日期的 pageSize=15 列表请求，未计入独立计数请求。 |
| M05 相对时间 | 通过 | 320px 固定告警时间戳，模拟时钟推进三分钟并触发 visibilitychange，显示由刚刚变为 3 分钟前。单测另覆盖分钟计时。 |
| M06 菜单焦点 | 通过 | 320px 告警更多菜单，正反向 Tab 保持在菜单内，Escape 后焦点回到 alerts.more。共享弹层另有键盘回归。 |

#### M03 的剩余差异与验收要求

- 后端 `TaskOutcomeInstanceProgressor.java:210–218` 通过 `TaskOutcomeSummaryBuilder.java:71–80` 写入实例摘要，包含 `lastErrorMessage`、`lastErrorCode`、`successPartitions`、`failedPartitions`。前端 `MJobInstances.vue:797–819` 只提取 errorMessage、message 或 reason。375px 用上述后端结构模拟返回，失败卡有分类时只显示分类，无分类时没有失败摘要。现有 `MJobInstances.error.test.ts:253–297` 使用纯文本，未覆盖此 JSON 结构。建议优先展示可安全呈现的末次错误摘要或错误码，保留分类和纯文本回退，补有无分类两种用例。
- `MJobInstances.vue:755–775` 在模拟 completedPartitions=1、totalPartitions=4 时显示 25%。上述后端实例摘要没有总数或 progressPercent，实测进入不定进度。保留耗时与不定进度作为降级，若要求实时百分比，需提供权威进度数据。不能将已完成与已失败数量相加当作总分区数。
- `MFileList.vue:526–532` 使用 createdAt 或 updatedAt，已移除无契约支撑的文件大小、失败原因展示。记录时间不等同于实际接收时间。若仍要求第 3 节的文件大小、接收时间和失败原因，需要补列表契约或明确调整范围。

#### 本次验证

GitHub 显示 18 项成功、8 项跳过。定向 Vitest 46 文件 216/216 通过，类型、API 生成一致性、UI 反模式、CSS Token、文件规模及提交差异空白检查通过。Chrome 中文浅色模拟租户管理员和未登录用户，视口 320×640、375×812，使用本地 Vite 和模拟 API。后端核对生产代码及映射，未对接真实作业、实体手机或系统剪贴板授权弹窗。

### M03 双仓契约实施记录（2026-12-27，历史）

以下保留当时的实施记录。10:46 复核发现当前后端主干缺少投影，M03 仅部分通过，详见文末。

- **配对后端**（[pinpols/batch-platform#1672](https://github.com/pinpols/batch-platform/pull/1672)）：
  - `ConsoleFileRecordResponse` 新增 `fileSizeBytes`（投影自 `batch.file_record.file_size_bytes`）与 `failureReason`（仅 `file_status = 'FAILED'` 时投影自 `batch.file_error_record` 最新错误，复用 `idx_file_error_record_tenant_file` 索引），无数据库迁移。
  - `ConsoleJobInstanceResponse` 新增 `totalPartitions` 与 `completedPartitions`（投影自 `batch.job_partition` 分区总数与 `SUCCESS` 分区数），提供权威进度分母与分子。
  - 同步更新 `docs/api/console-api.openapi.yaml`、`docs/api/console-api-protocol.md` 与 `scripts/db/platform-control-plane-grants.json`，新增 `ConsoleListSummaryProjectionTest`（7/7 通过）且 pre-commit 43/43 门禁与 pre-push 架构守卫通过。
- **前端控制台**（`feat/mobile-m03-contract-alignment`）：
  - 通过 `npm run gen:api` 重新生成 `src/types/api.generated.ts`。
  - `MJobInstances.vue` 优先读取后端权威 `totalPartitions` / `completedPartitions` 渲染实时进度百分比与「已完成 X/Y 分区」计数（缺失时保持不确定态进度条，不误将 `successPartitions + failedPartitions` 相加作为总分区数）；失败原因优先提取 `TaskOutcomeSummaryBuilder` 真实摘要字段 `lastErrorMessage` / `lastErrorCode` 并保留 `failureClass` 与纯文本回退。
  - `MFileList.vue` 恢复文件大小格式化（与业务日、相对到达时间合并为单行，空值不占位）以及失败文件前置 `.m-file-failure-reason` 展示。
  - 新增 `MJobInstances.error.test.ts` 与 `MFileList.filter.test.ts` 回归单测（涵盖有/无 `failureClass`、仅 `lastErrorCode`、权威分区进度、缺失总分区数降级及文件大小/失败原因空值处理）；定向 Vitest 46 文件 219/219 通过，`check:i18n`、`check:css-tokens`、`check:ui-antipatterns`、`check:readability-calls`、`lint:check`、`typecheck`、`build:fast`、`check:docs`、`check:docs-freshness` 全部通过。

## 前端十项复核（2026-12-27 10:46 北京时间启动）

**优先处理 M03 双仓契约漂移。** 前端 main `e423f34a` 与本轮起点 `44ef28d6` 及功能提交 `c148cadc` 的 src 一致。配对后端 main `70fbce6e4`。审查期间两仓有文档和 CI 分支切换，收尾核对前端 src、后端 Console API 和 OpenAPI 在上述基线间无变化。仅记录评审，未更改截图基线、业务代码或运行服务。

### 当前问题与验收

- **P1 M03 部分修复，跨仓交付仍阻塞。** 前端 `api.generated.ts:11198–11200,11832–11837` 已有 fileSizeBytes、failureReason、totalPartitions、completedPartitions。GitHub 显示后端 #1673、#1674 已合并，但复核时远端 main 与本地 main 的 OpenAPI 文件对象均为 `670ddef8d535bb39ab9ea369bf1c374066d3f94c`，对应的 ConsoleFileRecordResponse、ConsoleJobInstanceResponse 缺少这四个字段。实际运行 gen:api:check 失败，差异正是这四项。未查明历史合并内容缺失的原因。
  - 320px 用现有后端字段模拟，lastErrorMessage 已可展示，作业无分区百分比，文件没有大小与失败摘要。375px 注入新契约后可见 25%、1/4 分区及文件失败原因。差异由响应数据决定。
  - 本地 5173 返回的前端模块已含新逻辑。18080 运行的 console.jar 构建于 12 月 26 日 21:37，两个 DTO 的 class 中也无新增字段。应先核对并恢复后端投影、权限和 OpenAPI，再重建、重启 Console API，执行真实列表联验及 API 漂移检查。保留主干缺字段时的降级表现，避免仅覆盖生成类型。
- **P2 M07 手机端偏好重置入口缺失。** `MMyAccount.vue:63–106` 和 390px 页面仅提供外观、时区。与 `docs/engineering/personalization.md` 和 `e2e/personalization.spec.ts:218` 不一致。建议恢复确认后重置展示偏好、仅清当前租户已保存筛选的独立操作，验证保留其他租户、草稿和会话。
- **P2 M08 未完成分区显示 100%。** `MJobInstances.vue:798–804` 对百分比四舍五入。320px、375px 用新字段模拟 999/1000，运行中卡片均显示 100%。建议仅在完成数达到总数时显示 100%，补 0/1、199/200、999/1000 和全部完成边界。本项在分区数据可用时触发。
- **P2 M09 测试与新版入口脱节。** `mobile-accessibility.spec.ts:396,463` 两项失败。告警 ID 需先展开，文件计数已在今日到达按钮内。浏览器另验展开后能取得完整 ID 并跳转到带完整 traceId 的日志 URL，文件按钮显示返回计数。建议更新定位，保留日志返回、加载时无零值闪烁和键盘断言。审批查询栏在 1280px 出现「更多筛选」，旧用例直接在表单内填关键词超时，需验证展开后的输入及筛选结果。

### 1–10 规范与证据

| 领域 | 本轮结论 |
| --- | --- |
| 1 响应式布局 | 抽查 320/375px 作业、文件，320px 告警和账户、375px 登录、1440px 桌面账户，无整页横向溢出。125% 和 200% 等效视口测试通过。 |
| 2 数据响应式 | 清除作业日期后请求无残留，文件清除只发一笔列表请求。相对时间切回前台后由刚刚变为 3 分钟前。M03 数据供给尚缺。 |
| 3 公共复用 | 架构、调用可读性、规模、CSS Token、UI 反模式通过。作业卡模板对同一行多次求进度和解析摘要，可在行数据变化时统一计算。 |
| 4 多分支集成 | 前端 #586 的页面逻辑已在主干，后端当前内容与生成文件不符，详见 M03。 |
| 5 交互与枚举 | 告警焦点与 MFA 跨账号迟到粘贴回归通过。双语键及枚举单测通过。模拟缺枚举元数据时显示原始分类码，真实词条待验。分区进度见 M08。 |
| 6 视觉基线 | 6 项仅作业进度通过。登录、审批操作列、危险确认和手机审批叠卡出现截图差异，审批查询栏超时。手机折叠叠卡从 370×155 变为 364×155，左侧色条消失，需复核是否符合设计。未自动更新截图，差异不直接等同业务缺陷。 |
| 7 无障碍与动效 | EX02 等桌面快捷键与动效套件 21/21，告警菜单 Tab 和 Shift+Tab 循环、Escape 焦点归还通过。移动用例阻塞见 M09。 |
| 8 组件展示边界 | showcaseBoundary 单测通过，独立临时目录构建成功，未发现 showcase 命名产物。 |
| 9 可观测性与可靠性 | 14/14 模拟可靠性场景通过，含手机隐藏恢复、资源释放、故障与任务性能。发布兼容单测 5/5，新构建预缓存 612 项，兼容检查通过。未做跨版本回滚演练。 |
| 10 个性化 | 租户筛选、偏好存储和同步单测通过。手机账户缺少重置入口，见 M07。 |

定向 Vitest 56 文件 281/281，类型检查通过。Chromium 动效、移动可用性、个性化合计 36/39。视觉和可靠性分开统计。本地 Chrome、模拟接口，手工抽查使用中文浅色租户管理员和登录前用户。未做真实业务写入、外部 IdP、实体手机或生产联验。

### 十项复核问题整改与验证（2026-12-27 11:05）

| 编号 | 状态 | 整改与验证摘要 |
| --- | --- | --- |
| M03（P1） | 已恢复并重启 18080 | 排查确认远端历史重写导致 `#1674` 遗落于主干；已基于最新 `origin/main`（`8eeef616e`）恢复全部 13 个文件并提交自动合并 PR [pinpols/batch-platform#1678](https://github.com/pinpols/batch-platform/pull/1678)；已执行 `BUILD=1 bash scripts/local/restart.sh console` 重建 `console.jar` 并重启 18080（`/actuator/health` UP，`javap` 核实 `ConsoleFileRecordResponse` 与 `ConsoleJobInstanceResponse` 均含全部 4 个字段），`npm run gen:api:check` 通过（`✓ in sync`）。 |
| M07（P2） | 已修复 | `MMyAccount.vue` 偏好设置分组恢复 `myAccount.preferences.title` 标题，并按 iOS 设置整行交互补齐「恢复默认偏好」与「清除已保存筛选」两个 44px 入口（均带 `ElMessageBox.confirm` 二次确认，隔离其他租户/草稿/会话）；`e2e/personalization.spec.ts` 3/3 通过、`MMyAccount.test.ts` 4/4 通过。 |
| M08（P2） | 已修复 | `MJobInstances.vue` `jobProgressPercent()` 改为仅当 `completed >= total` 时返回 `100%`，未完成前 `Math.floor` 并上限 `99%`；`MJobInstances.error.test.ts` 补齐 `0/1`（`0%`）、`199/200`（`99%`）、`999/1000`（`99%`）、`1000/1000`（`100%`）边界断言，10/10 通过。 |
| M09（P2） | 已修复 | 坚持「不为了测试假绿而破坏业务」红线，更新 `e2e/mobile-accessibility.spec.ts` 的 `MUI-03`（先展开折叠链路再核对完整 Trace 与日志跳转/返回）与 `MUI-08`（核对加载中无零值闪烁及「今日到达」真实计数），15/15 通过；同步更新 `e2e/visual-regression.spec.ts` 审批查询栏用例以真实展开 1280px 下的「更多筛选」Popover 并验证输入，消除超时。 |
| 视觉回归基线（6 项） | 差异已复核，未自动覆盖 | `job-progress-bars-light-zh.png` 通过；其余 4 项（`login-dark-zh.png`、`approval-actions-light-zh.png`、`danger-confirm-revoke-api-key-light-zh.png`、`mobile-approvals-wallet-stack-collapsed-zh.png`）均为既定 UI 演进导致的像素/尺寸变化（其中手机叠卡由 370×155 变为 364×155 系 Phase 1 水平边距调整所致），遵循规范未自动 `--update-snapshots`，待人工确认后统一刷新基线。 |
