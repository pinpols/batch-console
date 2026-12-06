# 工作流设计器 UI、交互与设计专项复核审查（2026-12-06）

- **日期**：2026-12-06
- **代码基线**：`main`（`62e075329` + 本轮桌面端视觉底座优化）
- **审查范围**：`src/views/workflow/designer/**`（主容器、工具栏、节点库、X6 画布与节点、属性检查器、JSON 同步面板、版本 Diff）
- **审查方式**：源码深度复核（视觉与交互结论涉及布局/重叠项，实施后需在浏览器浅色/深色与 1366/1440 视口实测对比）
- **状态**：已于 2026-12-06 完成全部 8 项 P1/P2 问题修复并通过工作流设计器全套单测与构建门禁。

---

## 一、P1 级问题（明显交互缺陷 / 视觉冲突 / 误导语义）

### 1. 「保存」按钮在未保存态变成危险红色（语义错位）
- **位置**：`src/views/workflow/designer/toolbar/DesignerToolbar.vue`（`saveButtonType`）
- **现象**：`store.dirty && props.canSave ? 'danger' : 'primary'`。只要画布有改动，正向核心操作「保存」就变成红色 `danger` 按钮。
- **影响**：全站红色均表示删除/终止/危险操作，保存变红会造成误解和心理阻力；且工具栏右侧已有黄色「未保存」标签。
- **建议**：保存按钮始终保持 `type="primary"`，在 `dirty` 时通过按钮上的小圆点指示或微光边框提醒，不再使用 `danger`。

### 2. 「自动布局」与「布局方向」两个相邻按钮共用完全相同的图标
- **位置**：`src/views/workflow/designer/toolbar/DesignerToolbar.vue`（`ArrowUpDown as Rank`、`ArrowUpDown as Sort`）
- **现象**：两个按钮都使用 `ArrowUpDown` 图标；在 `<= 1366px` 笔记本宽度下按钮文字被 CSS 隐藏后，用户只能看到**两个一模一样的图标并排挨着**。
- **建议**：分别替换为语义清晰的图标（如 `LayoutGrid` / `Network` 表示自动布局，`ArrowLeftRight` / `ArrowUpDown` 按当前 `LR/TB` 方向动态切换）。

### 3. 左侧节点库折叠后，4 个纯图标按钮的 `title` 全部相同
- **位置**：`src/views/workflow/designer/toolbar/NodePalette.vue`（`:title="t('workflowDesignerSpike.paletteAddHint')"`）
- **现象**：折叠态（默认 `44px` 宽）仅显示 4 个图标，但每个按钮的 `title` 都写死了同一句通用提示（"点击添加到画布"），悬停根本不知道哪个图标是开始 / 结束 / 作业 / 网关。
- **建议**：为每个节点按钮绑定 `el-tooltip` 或组合 `title`（`${t(item.labelKey)} — ${t('workflowDesignerSpike.paletteAddHint')}`），同时支持从节点库直接拖拽到画布指定位置。

### 4. 画布顶部 4 处悬浮浮层密集挤占，笔记本宽度下极易互撞并遮挡节点
- **位置**：`src/views/workflow/designer/WorkflowDesigner.vue`（`.workflow-designer__canvas-status`、`.workflow-designer__open-inspector`）与 `src/views/workflow/designer/canvas/DagCanvas.vue`（`.dag-canvas__zoom`、`.dag-canvas__legend`）
- **现象**：
  - 左上角 `top: 12px` 放了长状态胶囊，正下方 `top: 52px` 硬编码定位缩放按钮组，稍有高度变化就会贴撞；
  - 右上角 `top: 12px` 放了 4 项连线图例，正下方 `top: 52px` 放了展开检查器按钮；
  - 笔记本宽屏（1366–1440px）同时展开左右栏时，画布有效宽度仅 ~750–850px，左上胶囊与右上图例几乎顶头相撞。
- **建议**：对齐行业设计器范式（Figma / ReactFlow / Dify）：
  - **左下角**：缩放条（`−` / `100%` 缩放比点击重置 / `+` / 适应画布）+ 可点击展开的轻量「图例」按钮；
  - **左上角**：仅保留精简的工作流标识 + 节点/边数轻量胶囊；
  - **右上角**：仅保留展开检查器按钮；
  - **右下角**：保留小地图（支持一键折叠，笔记本屏幕下不遮挡节点）。

### 5. 画布容器硬编码 `min-height: calc(100vh - 60px)` 导致双滚动条与画布被压扁
- **位置**：`src/views/workflow/designer/WorkflowDesigner.vue`（`.workflow-designer`）与 `JsonSyncPanel` 插入位置
- **现象**：写死 `calc(100vh - 60px)` 未扣除只读锁横幅、校验错误横幅及外层容器边距，出现双滚动条；展开 `JsonSyncPanel` 时直接纵向插入顶栏与画布之间，在 768px 高度笔记本上把画布压成细条。
- **建议**：容器改为 `height: 100%; min-height: 0;` 完全贴合父视口；`JsonSyncPanel` 改为右侧抽屉（`DetailDrawer`）或底部可折叠悬浮面板，不再挤压画布主高度。

---

## 二、P2 级问题（交互效率与细节打磨）

### 6. 撤销 / 重做快捷键缺失 `Cmd/Ctrl + Shift + Z`，且撤销后强制重置缩放打断心流
- **位置**：`src/views/workflow/designer/canvas/DagCanvas.vue`（`onKeyDown`）
- **现象**：
  - 只处理了 `Ctrl/Cmd + Z` 与 `Ctrl/Cmd + Y`，在 macOS 上常用的 `Cmd + Shift + Z` 会被误判为普通撤销（`store.undo()`）！
  - 每次撤销/重做后都强制调用 `handle.fitToViewport()`，用户放大精调局部节点时画面会突然跳回全局视图。
- **建议**：先判断 `ev.shiftKey` 将 `Cmd/Ctrl + Shift + Z` 路由到 `store.redo()`；移除撤销/重做后的强制 `fitToViewport()`，保持用户当前视口位置与缩放比。

### 7. 右侧属性检查器宽度偏窄（`280px`）且无选中态内容空白
- **位置**：`src/views/workflow/designer/WorkflowDesigner.vue`（`--designer-inspector-width: 280px`）与 `src/views/workflow/designer/inspector/NodeInspector.vue`
- **现象**：编辑 `JobNodeForm`（作业编码、参数、分片、超时）时 `280px` 非常局促；未选中节点时仍常驻一个全局连线选择器 + 空白提示。
- **建议**：宽屏检查器宽度放宽至 `320px`（`<= 1200px` 回落 `280px`）；无选中节点时展示**工作流属性概览卡**（编码、名称、统计、快捷校验/排布入口），连线选择器收敛到需要时展开。

### 8. 连线图例视觉语义与节点细节可进一步统一
- **位置**：`src/views/workflow/designer/canvas/DagCanvas.vue`
- **现象**：`SUCCESS` 成功连线图例为灰色（`--color-text-placeholder`），`ALWAYS` 为蓝色，与全站“绿色=成功”直觉有偏差。
- **建议**：结合现有后端边语义评估是否将 `SUCCESS` 保持中性默认流向并在图例文案中明确区分「默认成功流 / 失败分支 / 条件分支 / 始终执行」。

---

## 三、建议修复优先级

- **第一批（立竿见影修体验）**：问题 1（保存按钮不再变红）、问题 2（区分自动布局与方向图标）、问题 3（节点库折叠态 tooltip 显示节点名）、问题 6（修复 `Cmd+Shift+Z` 重做与去掉撤销后强制缩放跳动）。
- **第二批（画布空间与布局重排）**：问题 4（缩放条移左下角、显示缩放比例、图例收敛、小地图可折叠）、问题 5（消除双滚动条 + `JsonSyncPanel` 改为抽屉不压扁画布）、问题 7（检查器放宽至 `320px` 与空态优化）。
