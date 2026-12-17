# 桌面端键盘快捷键规范

本文档定义 `batch-console` 桌面控制台的统一键盘交互规范、键位矩阵、冲突约束与扩展机制。

## 1. 设计原则

1. **高频直达，低频收口**：仅给高频核心操作（搜索、AI 助手、侧边栏、通知中心、列表刷新/筛选/新建、编排画布）分配直接快捷键；主题切换、语言切换、退出登录等低频设置统一收口到命令面板（`⌘K` / `Ctrl+K`），不抢占全局键位。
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
| 快捷键速查弹窗 | `?` | `?` | Toggle 关闭 | 非输入态生效 |
| 关闭顶层浮层 / 退出专注模式 | `Esc` | `Esc` | 逐层收起 | 有模态浮层时优先关闭浮层 |

### 2.2 列表与详情页（全局通用赋能）

通过 `useKeyboardShortcuts` 的页面级通用动作自动覆盖全站列表、看板、详情与表单浮层（存在模态弹窗/抽屉时自动静默，不误触底层页面）：

| 操作 | 快捷键 | 说明 |
| :--- | :--- | :--- |
| 聚焦主搜索 / 筛选框 | `/` | 优先匹配 `[data-shortcut-search]`，否则匹配主内容区第一个可见搜索输入 |
| 刷新当前页面数据 | `R` | 优先匹配 `[data-shortcut-refresh]`，否则触发主内容区可见「刷新 / 重新加载」按钮 |
| 新建主实体 | `C` | 优先匹配 `[data-shortcut-create]`，否则触发头部/工具栏主操作按钮 |
| 弹窗 / 抽屉表单提交 | `⌘↵` / `Ctrl+Enter` | 仅在模态 Dialog / Drawer 打开时触发其底栏主提交按钮（排除命令面板与 AI 抽屉） |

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

## 3. 实现与扩展约定

- **注册中枢**：`src/composables/useKeyboardShortcuts.ts`
  - 任何页面或组件如需覆盖或新增作用域快捷键，统一调用 `useKeyboardShortcut` / `useKeyboardShortcuts`，通过 `priority`（页面级建议 `10`，高优先拦截如停流建议 `20`，全局壳层为 `0`）控制顺序，并在 `onScopeDispose` 自动注销。
  - 页面若存在多个输入框或刷新/新建按钮，可在目标元素标注 `data-shortcut-search`、`data-shortcut-refresh`、`data-shortcut-create` 明确指向。
- **速查弹窗**：`src/components/common/KeyboardShortcutsModal.vue`
  - 新增常驻快捷键时，必须同步更新速查弹窗条目、中英文语言包（`shortcuts.*`）以及本文档。
