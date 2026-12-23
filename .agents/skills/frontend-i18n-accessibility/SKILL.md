---
name: frontend-i18n-accessibility
description: 修改或审查前端用户文案、国际化词条、表单提示、可访问性、键盘交互、安全 HTML 渲染和用户友好错误展示时使用。
---

# i18n 与可访问性治理

## 国际化

- 所有用户可见文本走 `t('namespace.key')`，不要在 `.vue` 或业务 `.ts` 中硬编码中文/英文。
- zh-CN 和 en-US key 必须一一对齐；新增页面优先用页面级 namespace，公共动作和状态放 `common.*`。中文文案避免混排裸技术标识或括号英译（如 `tenantId`、`策略(policies)`），筛选 placeholder 保持精炼以防窄输入框裁切；动态拼接动词与目标（如危险确认标题）须按语言处理英文词间空格。
- 表单校验规则与后端枚举、状态、错误码文案必须动态响应当前 locale（共享规则的 `message` 用 getter 求值而非构造时静态缓存旧语言），不在多个页面重复写文案。
- 审批类型、动作类型、目标类型、状态、角色等业务枚举统一走 `useEnumLabel`（或 `statusTagResolve` / `useEnumOptions`），解析顺序固定为 **i18n 词条 → 后端 `metaEnums` 标签 → 原始值**；桌面与移动共用同一顺序，已知词条/仅元数据/完全未知三类输入都要有预期。解析结果仅用于展示，提交、路由和接口参数保持真实枚举值，未知值不静默改写。

## 可访问性与交互

- 表单字段要有 label、placeholder、帮助说明、必填/默认值/限制提示和可操作错误；长表单折叠的高阶分节使用 `v-show` 保留 DOM 挂载，避免校验遗漏；首字段与首个报错项自动聚焦须覆盖 Element Plus 2.7+ 的 `.el-select__wrapper[tabindex]:not(.is-disabled)` 与 `.el-select__input:not([disabled])`。
- 图标按钮要提供可理解名称或 tooltip；不要只靠颜色表达状态。`<el-tooltip>` 包裹按钮时传 `:trigger-keys="[]"`，避免劫持按钮原生的 `Enter`/`Space` 键盘激活。
- 可点击的交互触发器（行内编辑、快捷切换编码、画布操作徽章、按需预测触发器等）必须使用原生 `<button type="button">`，或补齐 `role="button"`、`tabindex="0"` 与 `Enter`/`Space` 键盘触发；禁止用无替代样式的 `outline: none` 抹除 `:focus-visible` 焦点环。
- 悬停类子菜单与预览浮层（如侧栏三级浮层、触发器下次执行预览）不得仅支持 `hover`：须支持键盘 `focus` / `ArrowRight` 展开、`blur` / `Escape` 收起，并按角色补齐 `aria-haspopup="menu"`、`aria-expanded`、`role="menu"` / `role="menuitem"` 或 `role="region"`。
- 弹窗、抽屉、下拉、表格、分页和上传优先使用 Element Plus 组件及共享封装，保持键盘焦点和 ARIA 行为；窄屏横向滚动表容器需带 `role="region" tabindex="0"` 以支持键盘滚动。
- 移动端 `/m/*` 遵守 [移动端开发范式](../../../docs/engineering/mobile-ui-paradigm.md)：词条维护在 `src/locales/mobile.zh-CN.ts` / `mobile.en-US.ts`，枚举经 `useEnumLabel` 展示不裸露大写英文码；抽屉/节点弹层/`MActionSheet` 统一走 `useMobileDialogFocus` 管理焦点进入、Esc 与关闭归还；`useWalletStack` 折叠正文必须绑定 `:aria-hidden` 与 `:inert` 避免隐藏按钮截获焦点；3D 翻开动效遵循 `prefers-reduced-motion` 降级。
- **动效降级**：所有非必要动效（区域展开、抽屉/弹层过渡、路由过渡、手势/3D 叠卡、持续状态脉冲）尊重 `prefers-reduced-motion: reduce`；开启后停止循环与位移/缩放动画，保留静态形态、颜色和文案表达同一状态，业务结果不得依赖动画结束，焦点与非动画命中区不变。正常模式时长与外观不变；该降级不改变状态语义且不能仅靠颜色表达。当前侧栏状态点 EX02 为已登记待决策例外，未经用户明确确认不得修改生产样式；验收同时覆盖正常与减少动效模式，`test.fixme` 不计为通过。

## 与UI专项的衔接

布局、视觉层级和弹层操作步骤由 `frontend-ui-ia-review` 的常见问题表维护；本技能深查实际DOM语义、可访问名称、字段/错误关联、键盘与语言反馈，复用同一页面证据。tooltip可见不自动证明图标按钮有可访问名称，axe通过也不替代手工键盘路径。

语言切换核对已打开弹层、动态内容、日期/数字、状态/错误映射、长译文和fallback；普通业务测试按共享locale key，翻译专项保留独立预期，恢复Locale/环境上下文。只查源码时标记视觉/键盘待浏览器复核。

## 安全渲染

- `v-html` 被禁用（ESLint `vue/no-v-html`）；HTML 内容使用 `v-safe-html`，手动 `innerHTML` 仅允许清空 `''` 或经 `purifyHtml()` 净化，且禁止 `outerHTML` / `insertAdjacentHTML` / `document.write`（ESLint `no-restricted-syntax` 全仓拦截）。
- 不信任后端已转义；错误详情、日志片段、SQL/JSON 预览和文档片段都按不可信内容处理。

## 验证

- 文案或 key 变化运行 `npm run check:i18n`，复杂页面再跑 `npm run typecheck`。
- 无障碍与动效专项回归按改动运行 `e2e/accessibility-motion.spec.ts`（正常/减少动效、K02/K04/K05、等效缩放视口；EX02 待决策 `test.fixme` 隔离不计通过）与 `e2e/mobile-accessibility.spec.ts`（移动焦点、叠卡与窄屏触控）。结果区分 Mock/Chromium 与真机/读屏/输入法人工复核。
- 按钮 Tooltip `:trigger-keys="[]"`、叠卡 `:inert`/`:aria-hidden` 与移动端原生 `<select>` 由 `npm run check:ui-antipatterns` 全仓强拦截；焦点环 `outline: none` 与裸 `#hex` 由 `npm run check:css-tokens` 全仓强拦截。
- 用户路径变化要检查空态、加载态、错误态、权限不足、移动端窄屏和长文本换行。
