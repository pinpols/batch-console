# 设计 Token 治理

`src/styles/tokens-handoff.css` 是应用运行时设计 token 的唯一权威源；`src/styles/tokens.css` 仅保留权威源未定义的补充变量，以及尚未被权威源覆盖的少量主题/紧凑历史覆盖。`design/tokens-handoff.css` 是 2026-07 初始视觉交付快照，只用于追溯，不复制回运行时。

新增颜色、间距、字号、圆角或阴影时优先使用已有语义变量；确需新增时同时检查浅色、深色、Element Plus 映射和三档内容密度。页面代码不得直接从 `design/` 导入样式，也不得用裸色值建立平行 token 体系。

当前视觉方向为 2026-11-03 选定的[时刻表方向](console-visual-redesign-timetable-2026-11-03.md)：状态色只表达状态，分类信息用中性标签，Element Plus 派生色由语义 token 推导。

视觉变更至少运行 `npm run test:e2e:visual`，并按影响范围检查列表工具栏、空/错/加载状态、对话框和移动端布局。

## 表单操作区

- 页面内嵌编辑表单的操作区使用 `.form-actions`（`el-form-item`）或 `.form-action-bar`（普通容器），统一采用顶部弱分隔线、右对齐和 `--space-sm` 间距。
- 次操作（取消、重置、返回）排列在前，主操作（保存、提交、创建）排列在后并使用 `primary`；只有删除、停用等不可逆动作使用危险色。
- 弹窗和抽屉优先使用组件的 `footer` 插槽，依赖全局 footer 样式处理对齐、间距和窄屏换行，不在页面重复声明按钮间距。
- 保存、提交、取消等文字明确的表单动作默认不附加图标；图标保留给刷新、下载、复制等可稳定识别的工具动作，纯图标按钮必须提供可访问名称或 tooltip。
- 提交按钮提供 loading 状态，执行期间禁用可能丢失输入或重复触发的次操作；表单绑定 `submit` 事件并为表单内主按钮使用原生 submit 语义，保证键盘可操作。

## 浮层与抽屉视觉基线

抽屉、对话框与无遮罩主从检查器统一沿用「时刻表方向」的卡片层次（2026-11-29 确立，实现在 `src/styles/element-override.css`）：

- **外轮廓与响应式回落**：桌面宽屏（`>= 960px` / `60rem`）下左右抽屉（`.el-drawer.rtl` / `.el-drawer.ltr`）四周留 `12px` 外边距（`height: calc(100% - 24px)`）、四角统一 `var(--radius-content)` 圆角、`1px solid var(--color-border)` 描边与柔和投影；`< 960px` 自动回落全高贴边以保护空间；移动端（`<= 640px` / `40rem`）保持全宽无圆角。
- **头 / 身 / 脚底色分层**：抽屉 Header 与 Footer 使用 `var(--color-bg-subtle)` 浅底 + `1px solid var(--color-border-light)` 稳固上下边界；Body 保持 `var(--color-bg-card)` 纯白底，内部继续使用 `FormSection` 的“标题 + 说明 + 浅分隔线”，不将正文改灰再套白卡片，避免视觉琐碎沉重。
- **模态遮罩与关闭按钮**：模态遮罩使用轻雾半透明底（浅色 `rgb(15 23 42 / 24%)`，深色 `rgb(2 6 23 / 54%)`）配合 `backdrop-filter: blur(2px)`（`prefers-reduced-motion` 下关闭模糊）；抽屉关闭按钮统一为 `30×30` 圆角悬停块（`--radius-control` + `--color-bg-hover`）。
- **无遮罩主从检查器**：`SplitDetailInspector` 在 `>= 1100px` 宽屏下以 `var(--color-bg-card)` 卡片 + `var(--color-bg-subtle)` 头部呈现，与主列表平级并排，不叠加模态遮罩；窄屏自动回落 `DetailDrawer`。

## Element Plus 样式加载顺序

`main.ts` 整包引入 `element-plus/dist/index.css`，之后加载 `src/styles/` 的覆盖规则；`vite.config.ts` 的 `ElementPlusResolver` 必须保持 `importStyle: false`。若开启按需样式，组件 CSS 会在运行时排到覆盖规则之后，同优先级下覆盖主题（2026-11-04 抽屉头部、底色失效即此原因）。

## 品牌标志、加载动画与提示图标

三者使用同一套扁平视觉，不再各自带渐变、高光或卡通造型（2026-11-05 统一）。

- **品牌标志**：`public/icons/batch-mark.svg`（完整图标）与 `batch-mark-foreground.svg`（白色前景，叠在 `--brand-mark-fill` 上）。造型是三条错开起止的泳道，对应控制面板“业务日时刻轨道”。`--brand-mark-fill` 为 `--color-brand-mark-bg` 的纯色，明暗主题各一值，并随主色预设切换。浏览器标签页 favicon 由 `src/constants/theme.ts` 的 `applyThemeAccentFavicon` 按同一主色动态生成 SVG 数据地址，保证与侧栏品牌标志同步变色；`THEME_ACCENT_BRAND_COLORS` 须与 `tokens-handoff.css` 各主色预设的 `--button-primary-bg` 保持一致。改动标志后用 `scripts/gen-pwa-icons.mjs` 重新生成静态 favicon、PWA 图标和 iOS 启动图作为首屏与安装态兜底（需临时准备 `sharp`，不加入依赖），并同步 `index.html` 与 `manifest.webmanifest` 的 `theme-color`。SVG 注释中不得出现 `--`，否则浏览器整张丢弃。
- **加载动画**：`v-loading` 遮罩不再显示品牌标志，改为同一泳道意象的四段条依次铺满（`element-override.css` 的 `lane-loader-fill`）；遮罩高度不足 90px 时整体缩小。启动页（`public/app-startup.css`）的品牌方块内泳道依次绘出。两者都尊重 `prefers-reduced-motion`。按钮内的 loading 保留 Element Plus 原生图标。
- **提示块图标**：`el-alert` 的实心图标替换为与 lucide 一致的线性图标（CSS mask），只给图标上色；标题用正文色、说明用次级色，底色用 `--color-*-light` 状态浅底，随主题变化。

## 中文界面的大小写

描述列表标签与表格表头不做 `text-transform: uppercase`（2026-11-05 移除）。界面以中文为主，大写转换只会把混排的英文变成“WORKER 分组”“JOB CODE”这类写法；英文缩写按词条原样展示。

## 深色主题的文字对比度、表面层次与样式作用域

- `--color-primary-text` / `--color-success-text` / `--color-warning-text` / `--color-danger-text`：语义浅底（激活页签、浅底标签、磨砂降噪按钮、横幅、确认提示）上的前景文字，明暗双主题均须保证 WCAG AA ≥ 4.5:1 对比度；禁止在组件或 composable 中回退硬编码 `#f56c6c`、`#909399`、`#1677ff` 等历史裸色。`--button-primary-bg` / `--button-primary-text` 保留给节日特化渐变登录按钮与深色头像等豁免实底元素。
- `--color-on-status`：状态色实底（成功/失败/运行中/等待/取消）上的文字。浅色为白字；深色状态色较亮，白字仅 1.9–3.2:1，改为 `#111827`。Mermaid 节点文字读取该 token 的实际值。
- **四级文字阶梯与凹陷表面层次**：禁止将 `--el-fill-color-light` 映射为与卡片相同的纯白，避免表头、次级面板与卡片表面融成一片。查询条、选项卡槽、顶栏状态胶囊与代码预览等凹陷区域统一使用 `--surface-recessed`，代码/JSON 语法高亮使用 `--syntax-*` 令牌；`--color-text-tertiary` 与 `--color-text-placeholder`（同时供 Element Plus 未完成步骤标题 `.el-step__title.is-wait` 使用）须在白卡、凹陷底与暗卡上均达 ≥ 4.5:1。
- **派生软色与浅底令牌**：`--color-primary-soft`、`--color-primary-light`、`--color-danger-soft`、`--color-danger-light`、`--color-warning-light`、`--color-info-light`、`--color-border-lighter` 等别名统一在 `tokens-handoff.css` 中由语义色经 `color-mix(in srgb, ...)` 推导，并在 `html.dark` 中按对比度显式校准；禁止在组件样式中引用未定义 token 或回退硬编码 `#hex`。
- **动效、质感与边框细节**：统一使用 `--motion-duration-*` 与缓出曲线 `cubic-bezier(0.22, 1, 0.36, 1)`，侧栏、会话历史、节点库与抽屉等面板展开/折叠统一消费 `--motion-collapse-duration`（`240ms`）与 `--motion-collapse-ease`；明暗主题 View Transition 采用“旧视图静止 + 新视图单向 280ms 淡入”，避免交叉淡入中段亮度塌陷。控件保持扁平现代质感（剥离塑料渐变与 `.el-input-group` 双像素接缝，浅底 `.el-tag` 补微描边，暗色 `.el-popper` 浮层与箭头采用 `--color-border-strong` 增强边界识别）；圆角卡片的左侧强调条统一用圆角 `::before` 竖条而非 `border-left`（防止挤压圆角）；表格行悬停过渡挂在 `td.el-table__cell` 并配不透明固定列底色（`--table-row-hover-bg-opaque`），消除固定列透明接缝；顶栏胶囊避免外框套内框（内层 Select 去边框，聚焦环由外层承载）。
- **深色嵌套页签与表格选择器边界**：为顶层胶囊页签（`.pill-tabs`）编写深色覆盖时，必须限定直接子级（如 `html.dark .pill-tabs > .el-tabs__header > .el-tabs__nav-wrap`），禁止使用宽泛后代选择器污染内部嵌套的二级下划线页签；深色表格避免相互冲突的 `!important` 斑马纹覆盖。
- **焦点环完整性**：交互控件（顶栏按钮、搜索入口、用户名菜单、图标按钮、行内编辑触发器等）不得使用无替代方案的 `outline: none` 抹除全局 `:focus-visible` 焦点环；定制焦点态时须提供与当前背景具备清晰对比度的焦点描边。

## 双轴流体排版、间距与表格密度令牌

- `tokens-handoff.css` 的字号阶梯（`--font-size-xs` 至 `--font-size-2xl`）、间距阶梯（`--space-xs` 至 `--space-xl`）、浮层内边距/节距（`--overlay-*`）及表格表头/单元格纵距（`--table-header-py`、`--table-cell-py`）采用 `clamp(min, min(vw, dvh), max)` 双轴流体策略，同时响应视口宽度与高度变化：笔记本（`1280×720` / `1366×768`）保持清晰可读下限、`1440×900` 达标准字号、`1920+` / 2K / 4K 大屏舒展不膨胀。
- 桌面控制面板（`/ops/summary`）按侧栏、顶栏与提示条之外的实际空间等比缩小。各页签共用同一比例，空间充足时保持原尺寸。子面板按 `ops-card` 容器宽度切换布局，避免缩放后又按浏览器宽度增加行数。该规则仅用于屏幕展示。
- 整页表单与设置页在 2K / 超宽屏下应通过 `--form-readable-max-w`（如 `1120px`）限制阅读行宽并合理居中，避免输入框被拉宽至整屏造成扫读疲劳。
- 新增页面与公共组件优先消费上述流体令牌与 `src/styles/app.css` 中的 `.workspace-card`、`.cell-stack` / `.cell-range` 工具类，避免用固定大号 `px` 或写死 `max-height: 40rem` 破坏 `1280×720` 首屏容量。

## 四层语义排版与视觉层级

控制台不采用“全页同字号同字重”，而是按语义角色划分为四个层级（字号 × 字重 × 字色 × 字体族），确保信息在 1 秒内可扫读且明暗双主题均满足 WCAG AA 对比度：

| 层级 | 语义角色 | 字号令牌 | 字重 | 字色令牌 | 字体族与排版细节 | 典型落点 |
| --- | --- | --- | --- | --- | --- | --- |
| **L1 锚点层（加粗突出）** | 页面/卡片标题、KPI 大数字、表内主键链接、激活态 | 标题 `--font-size-md`~`--font-size-lg`<br>KPI `--font-size-xl`~`--font-size-2xl`<br>主键 `--font-size-sm` | `600`（标题/主键）<br>`700`（仅 KPI 大数与登录主标语） | `--color-text-primary` | 数字强制 `tabular-nums`，KPI 大数 `letter-spacing: -0.02em` | `.el-card__header`、`.cell-link`、`.cell-metric-pair__primary`、KPI 主值、当前激活页签/页码 |
| **L2 正文层（克制常规）** | 表格常规单元格、详情值、表单输入值、正文 | `--font-size-sm`（表体/详情）<br>`--font-size-md`（正文） | `400`（正文）<br>`500`（按钮/短控件） | `--color-text-primary` / `--color-text-secondary` | 保持高可读性，不额外加粗或虚化 | 表体普通值、`<el-descriptions>` value、输入框文字 |
| **L3 辅助层（微缩 + 轻虚化）** | 表头、字段标签、时间戳、次级编码、单位、副标题、分页统计、表单提示 | `--font-size-xs`（流体 `11.5–12.5px`） | 表头/字段名 `500–600`<br>时间/副文案/提示 `400` | `--color-text-secondary`（表头/时间/表单标签）<br>`--color-text-tertiary`（副文案/单位/提示） | 时间与技术编码用 `--font-mono` + `tabular-nums`，字距 `-0.01~-0.02em` | 表头、`<el-descriptions>` label、`ListPageQueryBar` label、`<DatetimeText>` / `<DatetimeColumn>`、`.cell-sub` / `.cell-inline-pair__sub`、`.field-hint` |
| **L4 弱化/占位层（最虚化）** | 空值 `—`、统计零值 `0`、配对分隔符 `/` `·`、禁用与次要占位 | `--font-size-xs` | `400` | `--color-text-placeholder` | 纯占位符 `user-select: none`；**禁止用 `opacity` 叠灰**（暗色下发糊且破坏对比度） | `.cell-empty`、`.cell-metric-pair__sep`、零值计数、空态说明 |

### 全局约束与复用工具类

- **禁止硬编码 `10px`/`11px` 中文小字**：次级副文案、徽标与时间统一使用 `var(--font-size-xs)`，不在页面样式中散写 `font-size: 11px`。
- **克制 `font-weight: 700`**：中文界面标题与表内主值统一 `600`（SemiBold），`700` 仅保留给 KPI 大数字与登录页主标语，避免非 Retina 屏字形糊边。
- **语义排版工具类（`src/styles/app.css`）**：
  - `.text-title`（L1 标题）、`.text-kpi-num`（L1 KPI 大数字）、`.text-meta`（L3 副信息/单位）、`.text-placeholder`（L4 占位虚化）、`.cell-metric-pair`（配对数字主强次弱）。
- **表格与详情自动分层（`src/styles/element-override.css`）**：
  - 表格内 `<DatetimeText>`（`time`）自动收口为 L3 等宽次色（与 `DatetimeColumn` 对齐）；`.cell-link` 自动提升为 `font-weight: 500`；`.cell-empty` 自动退至 `--color-text-placeholder`。
  - 筛选条（`ListPageQueryBar`）与表单 `.el-form-item__label` 统一 L3（`--font-size-xs` / `500` / `--color-text-secondary`），突出用户已填值（L2）。

## 控件色彩降噪与视觉克制基线

为避免控制台在多列表、多工具栏与多弹层场景中出现刺眼的大块高饱和实心色块，全站桌面端控件在 `src/styles/app.css` 根选择器统一收敛为磨砂浅底视觉层级（2026-12-25 确立），所有颜色均通过 `color-mix(in srgb, ...)` 由当前主题语义变量动态推导，保证 4 套主题色与浅/深色模式切换平滑自然：

- **主操作 / 成功 / 警告按钮统一磨砂浅底**：全站 `.el-button--primary`、`.el-button--success`、`.el-button--warning`（不含 `is-link` / `is-text` / `is-disabled`）采用 `color-mix(in srgb, var(--color-<semantic>) 13%, var(--color-bg-card))`（暗色 `18%`）浅底 + 柔和边框 + `--color-<semantic>-text` 前景字；抽屉、弹窗与确认框底部主按钮底色略加重至 `17%`、`font-weight: 600`，与「取消」明确拉开主次。
- **分页激活页码与分段单选同步降噪**：`.el-pagination.is-background .el-pager li.is-active` 与 `.el-radio-button.is-active` 统一采用 `14%`（暗色 `20%`）主色磨砂浅底 + `--color-primary-text` + `font-weight: 600`，消除翻页栏和筛选区深蓝实块。
- **自定义按钮对齐**：页面或布局中的自定义主操作/激活按钮（如导入主按钮、通知草稿提交、分组展开按钮等）必须沿用同一 `color-mix` 磨砂公式，禁止新写 `background: var(--color-primary)` 配白字的大面积实心按钮，也禁止在单页覆写回实心色块。
- **表格行内操作轻度降噪**：非焦点行的行内按钮默认 `opacity: 0.72` 退后，悬停（含固定列 `.hover-row`）、当前行（`.current-row`）、键盘选中（`[data-kb-active='true']`）与行内聚焦（`:focus-within`）立即恢复 `opacity: 1`。
- **显式豁免范围**：
  - **图表与统计数据可视化**：ECharts 柱状图/折线图/环形图、进度条、KPI 环、状态圆点等数据呈现 100% 豁免，保留原语义饱和度与辨识度。
  - **破坏性危险按钮**：`.el-button--danger` 保持清晰实心红警示，防止误操作弱化。
  - **登录页主按钮（桌面与移动共用）**：`.login-submit` 同样纳入统一 `color-mix` 磨砂浅底方案（浅色 17% / 暗色 20%，`font-weight: 600`），仅在开启节日氛围渐变（`.is-festive`）时使用节日渐变底与反白字。
