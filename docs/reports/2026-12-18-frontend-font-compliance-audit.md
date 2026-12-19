# 前端字体版权与合规审查报告

- **审查日期**：2026-12-18
- **代码基线**：`batch-console@92f3e8891`（分支 `fix/table-pagination-and-ui-polish`，含当前工作区静态与构建产物核查）
- **审查性质**：只读评估（仅记录事实、风险分级与整改建议，不自动授权实施）
- **审查范围**：`package.json`、`src/`、`public/`、`index.html`、`nginx/`、`scripts/`、`docs/compliance/` 与本地构建产物 `dist/assets/`（排除 `docs/archive/` 历史原型与 `design/` 只读设计快照）

---

## 1. 总体结论

| 核查层面 | 结论 | 风险等级 |
| --- | --- | --- |
| 随包分发的字体二进制文件（`dist/assets/`） | 仅包含 `barlow` 与 `ibm-plex-mono` 两款 **SIL OFL-1.1** 开源可商用字体，均已纳入 SBOM 与第三方许可证清单 | **无风险** |
| 仓库自放字体文件与依赖内嵌字体 | `src/`、`public/` 下 **0 个** `.woff/.woff2/.ttf/.otf/.eot` 文件；依赖树中的 `katex`（MIT）未向 `dist/assets/` 打包任何字体 | **无风险** |
| 外部字体 CDN 与浏览器 CSP | 源码与 `index.html` 中 **0 处** Google Fonts / Typekit / 第三方字体 CDN；Nginx CSP 强制 `font-src 'self' data:` | **无风险** |
| 品牌标志、PWA 图标与启动图 | `public/icons/batch-mark.svg` 及生成的所有 PNG 均为纯几何图形（三条泳道），不含文字或字形轮廓 | **无风险** |
| CSS 与 Canvas 显式系统字体栈 | 2 处显式声明 `'Microsoft YaHei'`（微软雅黑）及 `'Hiragino Sans GB'` / `'Helvetica Neue'` 等系统回落字库名 | **低风险（合规敏感项）** |
| Mermaid SVG 导出 | 导出时仅将浏览器计算后的 `font-family` 字符串写入 SVG 属性（不嵌入字库文件）；若导出物用于对外商业宣传/交付需注意字库名 | **低风险（场景相关）** |
| 样式 Token 统一性（非版权项） | 移动端与个别桌面样式手写系统字体栈，未统一复用 `--m-font-sans` / `--font-mono` | **工程规范建议** |

---

## 2. 逐项核查证据

### 2.1 随包分发与依赖字体清单

1. **`@fontsource/barlow` (`^5.3.0`)**
   - **许可证**：`OFL-1.1`（SIL Open Font License Version 1.1），允许免费商用、修改及随 Web 产品自托管分发（不得单独出售字体软件本身）。
   - **引入位置**：`src/main.ts`（第 6–9 行，引入 400 / 500 / 600 / 700 字重）。
   - **合规登记**：已登记在 [THIRD-PARTY-LICENSES.md](../compliance/THIRD-PARTY-LICENSES.md) 与 `docs/compliance/sbom.json`。
2. **`@fontsource/ibm-plex-mono` (`^5.3.0`)**
   - **许可证**：`OFL-1.1`（Copyright 2017 IBM Corp.），允许免费商用与 Web 自托管分发。
   - **引入位置**：`src/main.ts`（第 10–13 行，引入 400 / 500 / 600 / 700 字重）。
   - **合规登记**：已登记在 [THIRD-PARTY-LICENSES.md](../compliance/THIRD-PARTY-LICENSES.md) 与 `docs/compliance/sbom.json`。
3. **间接依赖 `katex` (`0.18.2`)**
   - **许可证**：`MIT`（其字体衍生自 Computer Modern，采用 OFL/MIT 许可）。
   - **产物核查**：扫描 `dist/assets/` 下全部 `.woff/.woff2/.ttf/.otf/.eot` 产物，仅存在 `barlow-*` 与 `ibm-plex-mono-*`，**无 `katex` 字体文件进入构建产物**。

### 2.2 外部 CDN 与安全策略（CSP）

- `index.html` 与 `src/`、`public/`、`scripts/` 全量检索：`0` 处 `fonts.googleapis.com`、`fonts.gstatic.com`、`use.typekit.net` 或第三方公共 CDN 字体外链。
- `nginx/snippets/security-headers.conf`（第 5 行）已配置：
  `Content-Security-Policy ... font-src 'self' data: ...`，从运行时阻断任何未授权外部字体域加载。

### 2.3 品牌图形、PWA 图标与导出链路

- **品牌图形与 PWA 资产**：`public/icons/batch-mark.svg`、`public/icons/batch-mark-foreground.svg` 及由 `scripts/gen-pwa-icons.mjs` 生成的 26 个 favicon / PWA / iOS splash PNG 全部为纯矢量几何图形，不含 `<text>` 元素或商业字形轮廓。
- **Mermaid SVG 导出**：`src/views/workflow/WorkflowMermaidViewer.vue` 的 `downloadSvg()`（第 881–915 行）通过 `getComputedStyle(element).getPropertyValue('font-family')` 将当前计算的字体栈写入导出 SVG 属性，**不嵌入任何字体二进制**；但若用户在 Windows 环境导出 SVG 并将其作为对外商用宣传图/客户交付物料再发布，SVG 文本属性中会保留计算出的 `font-family` 字符串。

### 2.4 显式商业系统字体名称分布（合规敏感项）

| 文件位置 | 当前声明 | 说明 |
| --- | --- | --- |
| `src/styles/tokens-handoff.css`（L5–L7） | `Barlow, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif` | 桌面主无衬线字体栈，显式包含 `'Microsoft YaHei'` |
| `src/charts/echarts.ts`（L28） | `Barlow, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` | ECharts Canvas 主题字体栈，显式包含 `'Microsoft YaHei'` |
| `src/layout-mobile/styles/mobile-tokens.css`（L68–L70） | `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'PingFang SC', 'Helvetica Neue', 'Segoe UI', sans-serif` | 移动端无衬线字体栈（不含微软雅黑，但显式点名了苹果/商业系统字体名） |

> **风险边界说明**：在浏览器网页 CSS `font-family` 中仅声明系统回落名称（不打包、不托管 `.ttf/.woff2` 字体文件）一般不构成对字体软件的复制发行侵权；但国内企业客户/法务/代码合规扫描普遍将 `'Microsoft YaHei'`（微软雅黑，北大方正版权，仅授权 Windows 系统内显示）标记为高敏感关键字，且若涉及 **页面截图、ECharts 导出图、Mermaid 导出 SVG** 用于对外商业宣传或交付材料，仍存在字库维权摩擦风险。

### 2.5 附带发现：绕过字体 Token 的手写声明（非版权风险）

以下位置手写了系统字体回落串，未统一消费 `--m-font-sans` 或 `--font-mono`：

- 移动端无衬线重复手写：`src/layout-mobile/styles/mobile-common.css`（L422、L454、L2184）、`src/layout-mobile/MPickerSheet.vue`（L208）、`src/layout-mobile/MobileAppBar.vue`（L681）、`src/views-mobile/MMyAccount.vue`（L451）、`src/views-mobile/MTenantDailyProgress.vue`（L170）。
- 桌面等宽重复手写：`src/views/job/JobDefinitionDetail.css`（L122）、`src/views/job/components/JobConfigBasicSection.vue`（L191）、`src/components/diagnosis/jobInstanceDiagnosisPanel.css`（L404）、`src/views/observability/AuditList.vue`（L278）、`src/views/ops/OpsDiagnostic.css`（L234）、`src/views/system/ApiKeyList.vue`（L557）、`src/views/system/components/ConfigSyncLogsTab.vue`（L372、L378）、`src/styles/element-override.css`（L539）。

---

## 3. 整改建议与优先级

| 优先级 | 方案 | 改动内容 | 收益与代价 |
| --- | --- | --- | --- |
| **P1（推荐）** | **清理显式商业系统字体名** | ✅ **2026-12-18 已完成**：将 `src/styles/tokens-handoff.css` 的 `--font-sans`、`src/charts/echarts.ts` 的 `FONT` 与 `src/layout-mobile/styles/mobile-tokens.css` 的 `--m-font-sans` 收敛为通用系统与开源 CJK 回落栈，移除 `'Microsoft YaHei'`、`'Hiragino Sans GB'`、`'Helvetica Neue'`、`'SF Pro'`、`'PingFang SC'` 等显式商业系统字库名 | **0 体积增加**；在 macOS / Windows / Linux 上均走原生系统无衬线体，彻底消除企业合规扫描告警 |
| **P2（顺手收口）** | **收敛手写 `font-family` 到 Token** | ✅ **2026-12-18 已完成**：将第 2.5 节列出的全部 16 处手写系统字体栈统一替换为 `var(--m-font-sans)` 或 `var(--font-mono)` | 消除多处字体定义漂移，后续字体策略调整只需改权威 token |
| **P3（决策收口）** | **对外导出成品的开源中文字体** | ✅ **2026-12-19 决策收口（不引入）**：P1 清理 `--font-sans` 后，`WorkflowMermaidViewer.downloadSvg()` 导出的 `font-family` 已仅含开源/通用无衬线栈，无商业字库名残留；本系统为内部运维控制台，不引入数 MB 中文字库首屏体积，归入条件暂缓（仅未来新增对外商用 PDF/宣传图需求时再按 `unicode-range` 评估） | 零体积增加且零商业字库名残留 |

---

## 4. 未核查与边界说明

- 本次仅核查前端仓库 `batch-console`；配对后端 `file-batch-system` 若存在服务端 PDF/Excel/图片渲染（如 Apache POI / Jasper / 报表导出）所使用的系统或内嵌字体，需在后端仓库单独核查。
- `docs/archive/` 与 `design/` 为历史归档及静态只读设计稿，不参与生产构建，未纳入本报告整改范围。
