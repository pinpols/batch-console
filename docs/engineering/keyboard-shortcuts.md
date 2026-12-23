# 桌面端键盘快捷键规范

本文档定义 `batch-console` 桌面控制台的统一键盘交互规范、键位矩阵、冲突约束与扩展机制。

## 1. 设计原则

1. **高频直达，低频收口**：仅给高频核心操作（搜索、AI 助手、侧边栏、通知中心、列表刷新/筛选/新建、编排画布）分配直接快捷键；主题切换、语言切换、退出登录等低频设置统一收口到命令面板（`⌘K` / `Ctrl+K`），命令面板入口与 `Alt+T/L` 可选绑定共用同一执行动作与反馈。单字符快捷键（`R`、`C`、`Y`、`?`、`/`、`[`、`]`、`G` 等）与长按 `Alt` 透视可在命令面板中关闭或重新开启，偏好持久化保存。
2. **Toggle 铁律（同键二次按即关闭）**：所有面板/抽屉/侧栏开关快捷键均支持按一次打开、再按一次关闭；`Esc` 按浮层栈逐层收起（下拉 → 抽屉/弹窗 → 专注模式）。
3. **输入态静默与浏览器键位避让**：
   - 焦点位于 `input`、`textarea`、`select`、`contenteditable` 或 IME 拼写态（`isComposing`）时，单键快捷键（`/`、`R`、`C`、`?`、`F`、`L`）自动静默放行。
   - 不劫持浏览器高频原生键位（`⌘T`、`⌘W`、`⌘N`、`⌘R`、`⌘L`、`⌘P`）。
4. **优雅可发现性**：
   - 顶栏/侧栏带快捷键的按钮 Tooltip 均展示平台自适应键帽（macOS 显示 `⌘ / ⌥ / ⇧`，Windows/Linux 显示 `Ctrl / Alt / Shift`）。
   - 用户菜单提供「键盘快捷键 `?`」入口，按 `?` 随时开关快捷键速查弹窗，并自动高亮当前页面生效的作用域卡片。

## 2. 全站快捷键矩阵

### 2.1 全局与顶栏（所有桌面页面）

| 操作 | macOS | Windows / Linux | 二次按行为 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| 命令面板（搜页面/实体/切主题/切语言） | `⌘K` | `Ctrl+K` | Toggle 关闭 | 穿透输入态 |
| AI 助手侧边栏 | `⌘I` | `Ctrl+I` | Toggle 关闭 | 完整 AI 页时聚焦输入框 |
| 展开 / 收起左侧边栏 | `⌘B` | `Ctrl+B` | Toggle 切换 | 穿透输入态 |
| 通知中心 | `⌥N` | `Alt+N` | Toggle 关闭 | 兼容 macOS Option 死键码 |
| 切换租户 | `⌥W` | `Alt+W` | Toggle 关闭 | 穿透输入态（专注模式关闭时） |
| 切换语言（中 / EN） | `⌥L` | `Alt+L` | 循环切换 | 非输入态生效；与命令面板入口共用动作与提示 |
| 切换主题模式 | `⌥T` | `Alt+T` | 循环切换 | 浅色 / 深色 / 跟随系统；与命令面板入口共用动作与提示 |
| 进入 / 退出全屏专注模式 | `⌥F` | `Alt+F` | Toggle 切换 | 非编排设计器页面生效 |
| 快捷键速查弹窗 | `?` | `?` | Toggle 关闭 | 非输入态生效 |
| 长按透视当前页快捷键 | 长按 `⌥`（500ms） | 长按 `Alt`（500ms） | 松手即退 | 控件就地浮现键帽 + 底部轻量速查浮层；按下组合键自动取消；仅提示当前可用动作，可在命令面板关闭 |
| 关闭顶层浮层 / 退出输入态 | `Esc` | `Esc` | 逐层收起 | 有模态浮层时关闭浮层；输入框内按 `Esc` 失焦退回表格巡航 |

### 2.2 列表与详情页（全局通用赋能）

通过 `useKeyboardShortcuts` 的页面级通用动作自动覆盖全站列表、看板、详情与表单浮层（存在模态弹窗/抽屉或展开下拉时自动静默，不误触底层页面）：

| 操作 | 快捷键 | 说明 |
| :--- | :--- | :--- |
| 聚焦主搜索 / 筛选框 | `/` | 优先匹配 `[data-shortcut-search]`，否则匹配主内容区第一个可见搜索输入 |
| 刷新当前页面数据 | `R` | 优先匹配 `[data-shortcut-refresh]`，否则触发主内容区可见「刷新 / 重新加载」按钮 |
| 重置当前筛选条件 | `⇧R` / `Shift+R` | 优先匹配 `[data-shortcut-reset]`，否则触发筛选条可见「重置 / Reset」按钮 |
| 新建主实体 | `C` | 优先匹配 `[data-shortcut-create]`，否则触发头部/工具栏主操作按钮 |
| 上下移动表格选中行 | `↑` / `↓` | 在当前焦点表/活动表可见 `.console-table` 行间按稳定行 ID 移动高亮行并自动滚入视口；排序、行刷新与行消失后继续跟踪原业务行 |
| 跳转首行 / 末行 | `Home` / `End` | 将当前高亮行移动至表格第一行或最后一行 |
| 勾选 / 取消勾选当前行 | `Space` | 当高亮行存在多选复选框时切换其勾选态 |
| 打开当前选中行详情 | `↵` / `Enter` | 仅触发当前高亮行显式声明的详情入口（`.cell-link` / `.trace-link` / `[data-shortcut-open]`）或行点击，**绝不盲点普通操作按钮** |
| 复制当前行对象 ID | `Y` | 复制当前高亮行主标识（`CopyableText` / `.cell-link`） |
| 复制当前视图链接 | `⇧Y` / `Shift+Y` | 复制当前页面 URL（含筛选参数），便于排障协作分享 |
| 表格上一页 / 下一页 | `[` / `]` | 只驱动当前活动表所属容器的 `TablePagerBar` / `ProPagination`（按焦点表与稳定行 ID 绑定，不跨表回退） |
| 切换当前页第 1–9 个主 Tab | `⌥1`–`⌥9` / `Alt+1`–`9` | 优先切换最顶层弹窗/抽屉内 Tab，否则切换主内容区可见 `.pill-tabs` / `.el-tabs`（零浏览器标签冲突） |
| 弹窗 / 抽屉表单提交 | `⌘↵` / `Ctrl+Enter` | 仅在最顶层表单浮层响应（存在 `ElMessageBox` 确认框时自动静默，屏蔽长按重复触发）；`FormDrawer` / `FormDialog` 打开自动聚焦首输入框、关闭自动归还焦点 |

### 2.2.1 GitHub 风格连续导航（`G → <键>`）

非输入态且无模态浮层时按 `G` 进入 `1.5s` 导航等待态（底部弹出轻量提示条，`Esc` 或超时自动取消），按权限校验后直达核心页面：

| 连续键 | 目标页面 | 路由 |
| :--- | :--- | :--- |
| `G → H` | 工作台 | `/` |
| `G → J` | 作业定义 | `/jobs` |
| `G → R` | 作业运行记录 | `/monitor/job-instances` |
| `G → W` | 工作流定义 | `/workflows` |
| `G → A` | 告警中心 | `/observability/alerts` |
| `G → S` | 调度快照 | `/scheduler/snapshot` |

### 2.2.2 作业实例详情页（运行排障）

`src/views/monitor/JobInstanceDetail.vue` 的页面级快捷键，在输入框、文本域或 `contenteditable` 内不触发，带修饰键（⌘/Ctrl/Alt）不触发；当前为页面内本地监听，未纳入全局 `keyboardActions` 声明：

| 操作 | 快捷键 | 说明 |
| :--- | :--- | :--- |
| 重跑失败实例 | `R` | 仅当前实例为 `FAILED` 时有效，触发原有重跑确认 |
| 打开执行日志 | `L` | 跳转当前实例执行日志 |
| 查看步骤/分区 | `S` | 跳转步骤/分区视图 |
| 返回上一页 | `Esc` | 调用 `router.back()` |

### 2.3 编排设计器（`/workflow/designer`）

| 操作 | macOS | Windows / Linux | 说明 |
| :--- | :--- | :--- | :--- |
| 快速添加节点面板 | `⌘/` | `Ctrl+/` | Toggle 开关（已与全局 `⌘K` 解耦） |
| 保存工作流 | `⌘S` | `Ctrl+S` | 拦截浏览器默认保存对话框 |
| 撤销 / 重做 | `⌘Z` / `⌘⇧Z` | `Ctrl+Z` / `Ctrl+Shift+Z` | 画布历史栈 |
| 全选 / 复制选中节点 | `⌘A` / `⌘D` | `Ctrl+A` / `Ctrl+D` | 非输入态生效 |
| 画布适配视口 | `⌘0` | `Ctrl+0` | `fitToViewport` |
| 进入 / 退出专注模式 | `F` | `F` | Toggle 开关（非输入态且无弹层时） |
| 一键自动布局 | `L` | `L` | 非输入态且无弹层时 |

### 2.4 AI 助手（抽屉 & `/system/ai-chat`）

| 操作 | macOS | Windows / Linux | 说明 |
| :--- | :--- | :--- | :--- |
| 打开 / 收起 AI 抽屉 | `⌘I` | `Ctrl+I` | 完整页时聚焦输入框 |
| 新建会话 | `⌘⇧O` | `Ctrl+Shift+O` | 抽屉打开或完整页内生效 |
| 展开 / 收起历史会话栏 | `⌘⇧S` | `Ctrl+Shift+S` | 完整 AI 页 Toggle |
| 停止流式生成 | `Esc` | `Esc` | 流式回复中优先停流，避免误关抽屉 |
| 发送 / 换行 | `↵` / `⇧↵` | `Enter` / `Shift+Enter` | 输入框内原生支持 |

## 3. 事件优先级架构与安全红线

### 3.1 键盘事件处理优先级（上层已消费，下层不再响应）

```text
输入法组合输入（isComposing / keyCode=229）
  ↓
当前输入控件、下拉菜单（el-select / el-popper）
  ↓
最顶层确认框（ElMessageBox）、弹窗、抽屉
  ↓
当前活动区域（表格、设计器、AI 助手）
  ↓
当前页面
  ↓
全局快捷键
```

### 3.2 禁止设置直接单键快捷键的高危操作

以下操作即使高频，也只允许快捷键打开面板或聚焦按钮，必须由用户显式确认，避免一次误按改变业务状态：
- 执行作业、重跑、补跑
- 停止、取消、暂停运行或全局暂停调度
- 删除作业、工作流或配置
- 审批通过、审批拒绝
- 发布配置、回滚配置
- 批量启停、批量删除

## 4. 实现与扩展约定

- **注册中枢**：`src/composables/useKeyboardShortcuts.ts`
  - 任何页面或组件如需覆盖或新增作用域快捷键，统一调用 `useKeyboardShortcut` / `useKeyboardShortcuts`，通过 `priority`（页面级建议 `10`，高优先拦截如停流建议 `20`，全局壳层为 `0`）控制顺序，并在 `onScopeDispose` 自动注销。
  - 页面若存在多个输入框或刷新/新建按钮，可在目标元素标注 `data-shortcut-search`、`data-shortcut-refresh`、`data-shortcut-reset`、`data-shortcut-create`、`data-shortcut-open`、`data-shortcut-submit` 明确指向。
- **单一动作声明**：`src/constants/keyboardActions.ts` 统一维护动作 ID、分组、按键组合、标签 key、Toggle 属性与可用性条件；`DefaultLayout.vue` 执行注册、`KeyboardShortcutsModal.vue` 速查弹窗、`ShortcutPeekOverlay.vue` 长按透视及 `CommandPalette.vue` 快捷入口都从这里读取，仅展示/执行当前可用动作。
- **键盘偏好**：`src/composables/keyboardPreferences.ts` 持久化单字符快捷键与长按 Alt 透视开关（`storageKeys.json`），可在命令面板搜索「单字符」「长按 Alt」切换；关闭后组合键与方向/Enter/Esc 不受影响。
- **设计器分派**：`WorkflowDesigner.vue` 的画布快捷键通过 `useKeyboardShortcuts` 统一注册，遵循 `defaultPrevented`、IME 组合输入、弹层阻断与长按重复保护；`Esc` 一次只退一层（详见设计器表格）。
- **速查弹窗与长按透视**：`src/components/common/KeyboardShortcutsModal.vue` 与 `src/components/common/ShortcutPeekOverlay.vue`
  - 新增常驻快捷键时，必须先补充 `KEYBOARD_ACTION_DEFINITIONS` 与中英文语言包（`shortcuts.*`），再同步本文档；速查与透视会自动按当前路由、弹层和偏好过滤。

## 5. 分阶段演进路线图

| 阶段 | 内容 | 当前状态 |
| :--- | :--- | :--- |
| 第一阶段 | 修复三项 P1 误触/穿透/IME 风险（Enter 禁盲点普通按钮、`ElMessageBox` 阻断表单提交穿透、CommandPalette IME 保护、屏蔽长按重复提交、弹窗/抽屉焦点归还） | **已落地** |
| 第二阶段 | 表格 `Home / End` 首尾行、`Space` 勾选当前行、`Y` 复制当前行 ID、`Shift+Y` 复制视图链接 | **已落地** |
| 第三阶段 | `G → H/J/R/W/A/S` GitHub 风格连续导航（含 1.5s 提示条与权限校验） | **已落地** |
| 第四阶段 | 运行排障快捷跳转：`JobInstanceDetail` 页面级 `R` 重跑（仅 FAILED）/`L` 日志/`S` 步骤分区/`Esc` 返回已落地（见 2.2.2）；`T` Trace / `D` DAG / `Shift+E` 异常定位、长表单错误自动展开聚焦、JSON/日志查看器专用键位待实施 | **部分落地（页面级 R/L/S/Esc）；其余规划待实施** |
| 第五阶段 | 键盘偏好设置（支持关闭单字符快捷键/长按 Alt 透视）、统一动作注册表收敛、设计器统一分派与 AI 进阶键位 | **已落地（偏好、动作声明与设计器统一分派）** |
