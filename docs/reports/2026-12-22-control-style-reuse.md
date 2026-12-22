# 基础控件和样式复用粒度复核

2026-12-22 · 以公共抽取工作树 bcc13dc3f 为主，对照 main 8a1d12f48 及其当前工作区。检查布局分支 137b69f1e、数据分支 72a17ee6b 的共享样式差异。各树独立，未模拟合并。只做静态复核，不改变 UI 或交互。

整改与验收统一维护在[公共能力治理方案 §3.4](../engineering/frontend-reuse-governance.md#control-style-reuse)，本报告保留审查时点的证据。2026-12-22 同日已完成 A5 实施与本地等价验证，迁移/保留项、验证命令与前后截图证据见[实施与验证记录](2026-12-22-frontend-reuse-governance.md)及[对照资产](assets/control-style-reuse-2026-12-22/style-equivalence-evidence.json)；本报告统计与建议保持审查时点口径，不代表自动化替代真实环境验收。

## 结论

六类细节均有公共定义。桌面主要通过 Element Plus、全局样式和语义变量复用，移动端有独立控件和样式。控件默认外观集中，局部覆盖、几何常量和分隔线规则仍分散。修改一个变量不能保证所有入口同步变化。

| 对象 | 已有公共定义 | 实际调用及限制 |
| --- | --- | --- |
| 按钮 | src/styles/element-override.css 的 .el-button、尺寸、类型、禁用与焦点，RowActions 负责表格操作 | 桌面 609 个 el-button，186 个文件。另有 265 个原生 button，包含图标、卡片和特殊操作。手机 .m-btn 在 15 个文件出现 58 次 |
| 下拉 | .el-select__wrapper、MetaSelect、TenantSelect，菜单另用 el-dropdown | 桌面 123 个 el-select、53 个 MetaSelect、3 个 TenantSelect、9 个 el-dropdown。手机 MPickerSheet 有 3 处。选择值与菜单动作语义不同 |
| 输入 | .el-input__wrapper、.el-textarea__inner 共用控件高度、圆角、边框和焦点，另有 TraceIdInput、TenantIdInput | 桌面 235 个 el-input，103 个文件。登录页等定制内部样式。手机 MSearchBar 有 6 处 |
| Tab | src/styles/app.css 的 .pill-tabs、element-override.css 的 .sub-tabs-underline，手机 .m-tabs | 桌面 30 个 el-tabs，24 处静态 pill-tabs 类。审批和运维总览主 Tab 复用，作业定义详情另有 detail-tabs。手机 .m-tabs 有 8 处静态类 |
| 圆角 | tokens-handoff.css 的 --radius-control 派生 --radius-button 与 --radius-input，另有内容、卡片、胶囊圆角。手机 mobile-tokens.css 有 --m-radius-* | 抽取树桌面 942 条 border-radius 简写中 406 条为单个整数 px，其中 219 条为 999px。手机 143 条中 125 条为单个整数 px，其中 60 条为 999px。main 工作区对应桌面为 408/948、手机为 125/143 |
| 分割线 | --color-border、--color-border-light、--ios-separator、.section-divider、.subview-leading__sep 和表单 el-divider | 桌面单边 1px solid 声明 154 条，153 条引用变量。LiveMonitorBar、FloatingBulkBar、ListPageQueryBar、OpsFilterToolbar 分隔竖线分别为 12、14、16、18px，颜色及窄屏隐藏策略存在差异 |

## 建议

1. 优先复核 999px 的胶囊圆角，确认当前主题、密度、作用域、弹层挂载位置和回退值等价后再使用现有语义变量。圆点、圆形头像、特殊图形保留原语义。
2. 工具栏竖线复用基础样式，保留高度、颜色、边距和隐藏策略。表单分组、卡片边缘与工具栏分隔分别处理。
3. 优先减少重复覆盖规则。已有组件满足用途时继续使用，只有重复的行为、语义或完整结构才值得增加包装。抽取前后对比双端明暗、密度、键盘焦点、禁用、校验、弹层和长文本。尚未进行视觉或交互等价验收。

## 统计范围

用 Vue 模板 AST 统计源标签和静态 class，使用 PostCSS 解析 Vue style 块及目录内独立 CSS。桌面统计范围为 src/views、src/components、src/layout，含双端共享文件。手机为 src/views-mobile、src/layout-mobile。src/styles 作为全局定义单独查阅。计数不展开循环、动态绑定或组件内部渲染，未统计运行时内联样式。单个整数 px 不含百分比、零值无单位、组合圆角和计算表达式。静态次数不等于运行时覆盖率或缺陷数。
