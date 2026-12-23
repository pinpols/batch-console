# 桌面键盘交互设计复核（2026-12-20）

修复与验收进度见[键盘交互待办](https://github.com/pinpols/file-batch-system/blob/main/docs/plans/todo-master.md#前端键盘交互复核)（FE-K01–FE-K06）。以下复核结论对应检查时的工作区。

基线为 `87ae14612` 加当前工作区改动（含未跟踪的 ShortcutPeekOverlay）。对照[快捷键规范](../../engineering/keyboard-shortcuts.md)复核桌面列表、弹层、命令面板和设计器。仅记录建议，未改实现。

保留命令面板、同键开关、就地提示和逐层退出。建议先收紧动作目标与焦点范围，再扩大覆盖。用户应能预判按键作用于哪个对象，执行后能回到原任务。

## 优先处理

1. **P1，Enter 可能切换租户。** `src/composables/useKeyboardShortcuts.ts:408–440` 找不到详情链接时先点首个非危险、非警告的可用 Element Plus 按钮。`TenantList.vue:422–435` 中非当前、启用且可切换的租户首项为切换，`RowActions.vue:10–21` 渲染为 primary。建议仅响应表格明确声明的详情动作，无详情则放行。回归时从搜索框 Esc 后按 ↓、Enter，断言切租户与编辑回调均为零，普通详情表只打开目标 ID 一次。
2. **P1，确认框下仍能触发底层按钮。** `DefaultLayout.vue:316–320` 与 `useKeyboardShortcuts.ts:329–342` 按 DOM 顺序取最后一个对话框或抽屉，遗漏 MessageBox。批量开户预览无错误时，`UserBatchProvisioningDialog.vue:249–261,467–488` 在确认通过后才设置 busy，重复按 Ctrl/⌘+Enter 有再次发起确认的风险。未证明绕过确认或重复写入。建议仅由最上层活动表单显式注册提交，确认、下拉、请求中和按键自动重复时阻断底层提交。验收连续按键只出现一次确认，取消后零写入。
3. **P1，中文选词与命令执行共用 Enter。** `CommandPalette.vue:32–34,557–568` 在输入框直接处理方向和回车，早于 window 的组合输入判断。已有候选命令时可能执行旧项。建议本地先检查组合输入状态再决定是否阻止默认行为。用中文输入法验证选词时不移动命令、不跳页，下一次独立回车才执行。

## 后续优化

- **P2，焦点与高亮统一。** `useKeyboardShortcuts.ts:358–417,444–460,519–527` 对首张可见表改 class，分页另找首个按钮。焦点仍在工具栏时，↓ 能改变行高亮，Enter 却会激活原按钮。建议仅在表格获得焦点后启用巡航，按稳定行 ID 跟踪活动行，绑定同表分页，详情关闭归还触发行。验证双表、排序、翻页、行消失和 Shift+Tab 退出。
- **P2，统一按键分派。** `useKeyboardShortcuts.ts:161–184` 未跳过已消费事件，`WorkflowDesigner.vue:548–625` 另挂全局监听。建议局部控件优先，已消费事件停止分派，允许方向键连发，开关和提交只处理首次按下。验证弹层打开时画布不响应、Esc 一次只退一层。
- **P3，减少记忆负担。** 规范第 1 节将主题、语言收入命令面板，第 2.1 节又默认分配 Alt+T/L。建议改为命令面板入口或可选绑定，给单字符键提供关闭选项。速查、长按 Alt 和执行逻辑共用动作声明，仅提示当前可用操作。

## 证据边界

- 临时 jsdom 片段直接调用实际函数，模拟可见矩形。确认框覆盖弹窗时提交函数点击底层 apply，移除弹层后下移一行焦点仍为 BODY，打开行函数点击模拟 switch。未挂载真实业务页或调用后端。
- 快捷键与命令面板 Vitest 14/14 通过。现有行测试仅含详情链接和空操作行。CSS token、UI 反模式检查通过。指定 /dashboard 的无后端 UI Harness 3/3 通过，摘要记录 7 个路由、0 项违规。以上未验证真实输入法、读屏、跨浏览器按键冲突或完整业务键盘流程。

## 整改记录（2026-12-20，FE-K01–FE-K05 已收口）

- **FE-K01（Enter 不再误点行内普通按钮）**：`openActiveTableRow` 仅点击显式详情链接或派发行自身 `@row-click`，严禁盲点 `el-button--primary`（如切租户）。
- **FE-K02（确认框与展开下拉阻断底层提交）**：`submitActiveFormOverlay` 拦截可见 `ElMessageBox` 与展开中的下拉浮层（`hasOpenPopper()`），并仅允许承载表单的浮层响应；`onWindowKeydown` 屏蔽非方向键的 `event.repeat`。
- **FE-K03（命令面板 IME 选词保护）**：`CommandPalette.vue` 的 `onInputKeydown` 在阻止默认行为前优先检查 `event.isComposing || event.keyCode === 229`，且回车防长按重复。
- **FE-K04（表格巡航真实焦点同步 + 同表分页）**：`moveActiveTableRow` / `moveActiveTableRowEdge` 同步把真实 DOM 焦点移到当前高亮行（`tabindex="-1"` + `focus({ preventScroll: true })`），避免工具栏按钮残留焦点；`triggerPrimaryPagination` 优先查找当前高亮行所属容器的分页条。
- **FE-K05（跳过已消费事件）**：`onWindowKeydown` 入口增加 `if (event.defaultPrevented) return`，局部控件已处理的按键不再被全局二次分派。


## 整改记录（2026-12-21，FE-K04–FE-K06 复核整改）

- **FE-K04（多表分页与稳定行跟踪）**：`useKeyboardShortcuts.ts` 按焦点表 / 活动表绑定同容器分页器，活动表无分页或按钮禁用时返回 `false`，不再回退到同页其他表；表格巡航使用稳定行 ID（`row-key` 或行内主标识/指纹）跟踪活动行，排序与行消失后继续落在同一业务行或原位置相邻行；`DetailDrawer.vue` 关闭后归还焦点到触发行，原行消失时回落活动表稳定行。
- **FE-K05（设计器统一分派）**：`WorkflowDesigner.vue` 移除独立 `window` keydown 监听，画布快捷键统一注册到 `useKeyboardShortcuts`，复用 `defaultPrevented`、IME 组合输入、长按重复与弹层阻断保护；快速面板、抽屉、弹窗打开时画布快捷键静默，`Esc` 一次只退一层（面板 → 检查器 → 专注模式），`Ctrl/⌘+S` 等保存不连发。
- **FE-K06（动作声明与偏好）**：新增 `src/constants/keyboardActions.ts` 与 `keyboardPreferences.ts`，`DefaultLayout.vue` 执行注册、`KeyboardShortcutsModal.vue`、`ShortcutPeekOverlay.vue` 和 `CommandPalette.vue` 共用动作声明与可用性条件；主题/语言在命令面板展示并与 `Alt+T/L` 共用执行器与提示；命令面板支持关闭/开启单字符快捷键与长按 Alt 透视，速查与透视仅显示当前可用动作。覆盖 useKeyboardShortcuts、CommandPalette、KeyboardShortcutsModal、ShortcutPeekOverlay、WorkflowDesigner 定向单测。

## 2026-12-21 本地浏览器验收补充（FE-K01/K03/K06 已验）

详见配对后端[本地验收记录](https://github.com/pinpols/file-batch-system/blob/main/docs/verifications/local-frontend-docs-and-e2e-acceptance-2026-12-21.md)：

- **FE-K01**：真实浏览器租户列表搜索框 Esc→↓→Enter 后租户保持 `system`，无租户写请求、无弹窗/抽屉。
- **FE-K03**：真实 Chromium 通过 CDP `Input.imeSetComposition` 模拟中文组合输入，按 ↓/Enter 时命令面板保持打开且 URL 不变；取消组合后独立 Enter 正常跳转 `/ops/summary` 一次。
- **FE-K06**：命令面板展示并可执行主题/语言动作，语言切换持久化 `en-US`；单字符快捷键偏好切换写入 `0`；`Alt+T` 切换暗色主题类；组合/保存/速查等定向单测通过。
- **仍待实页/输入法与读屏验收**：`FE-K02`（确认框/批量开户连续 Ctrl/⌘+Enter）、`FE-K04`（多表巡航/分页/焦点归还）、`FE-K05`（设计器 Esc 逐层退出）保留待继续验收；物理软键盘、真实输入法与读屏需真机/人工复核。（自动化断言状态已由下方 2026-12-22 补充更新；真实物理键盘/输入法与读屏仍按目标环境待验）


## 2026-12-22 ⑦ 无障碍与动效工作树补充（本地 Mock/Chromium 验证）

对应独立工作树 `batch-console-accessibility-motion`（分支 `fix/accessibility-motion`），详见[复核与独立验证记录](../../reports/2026-12-22-accessibility-motion.md)：

- **FE-K02**：确认框打开时连续 Ctrl/⌘+Enter 不穿透底层表单，`PUT /api/console/system-parameters` 写入为 0；确认框取消后表单保持打开。真实物理键盘/批量开户仍需目标环境复核。
- **FE-K04**：表格 ArrowDown 同步真实 DOM 焦点与唯一活动行；`]` 分页仅发当前分页条 `pageNo=2`；文件详情 Enter 打开、Esc 关闭后焦点归还链接并保留 `:focus-visible` 2px 轮廓。
- **FE-K05**：`defaultPrevented` 事件不进入全局分派；Alt+T 长按 `repeat` 不连发；设计器 Esc 逐层退出沿用 `WorkflowDesigner.test.ts` 与 `useKeyboardShortcuts.test.ts` 单测覆盖。
- **未验边界**：真实读屏/输入法/真机触控、真实浏览器缩放和物理键盘仍待目标环境验收。
