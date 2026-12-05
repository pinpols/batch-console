# 租户配置包 Excel 模板与导入向导体验优化方案

- **基线日期**：2026-11-29
- **当前状态**：小而准第一批前后端改造已实施，已通过前后端相关单元测试与静态门禁；高成本延后项待后续样例与兼容性验证后再定
- **权威契约来源**：配对后端 `ConfigPackageExcelSchema`、`ConfigPackageExcelWorkbookWriter`、`ConfigPackageWorkbookSupplementWriter`；前端 `TenantPackageImportWizard.vue`、`TenantPackageGuideDrawer.vue`

## 1. 现状核实（避免把已有能力误判为待新增）

经完整核查前后端源码，以下体验能力**已经存在**，本轮不重复建设：

- **前端已具备**：上传成功后自动触发预检；错误行支持在线内联编辑重校验、下载带批注错误工作簿及返回重新上传；已支持按业务场景选择精简模板与导出当前配置包；字段说明抽屉已具备工作表切换、搜索、场景过滤、必填/常用/高级层级筛选与短示例复制。
- **后端已具备**：数据 Sheet 首行冻结、自动筛选、必填列星标与 Excel 必填/枚举数据验证、字段说明 Sheet 逐列跳转超链接及 `fillExampleFor` 完整 JSON/SQL 片段。

## 2. 经源码证实的真实体验痛点

### 2.1 前端导入向导与字段说明抽屉

1. **按钮文案未准确表达自动预检**：上传按钮仍叫「开始上传」（实际点击后会自动进入预检），预检页按钮叫「获取预览」（实际用途为手动刷新预检结果）。
2. **两条准备路径区分度偏弱**：「导出当前配置包（作为底稿增量修改）」和「字段填写说明」以纯文字 `link` 排在模板范围下方，不如场景模板下载显眼。
3. **展开行“可复制填写示例”缺少一键复制按钮**：`TenantPackageGuideDrawer.vue` 第 106–108 行的 `<pre>` 标题为“可复制填写示例”，但实际只渲染了纯 `<pre>`，用户仍需手动框选几百字 JSON/SQL；短示例列虽有 `CopyableText`，但最需要复制的长 JSON 在展开行里没有按钮。

### 2.2 后端 Excel 模板生成器

1. **长 JSON/SQL 在「默认值/留空行为」列被整段重复，且产生 `。。` 双句号**：
   - 位置：`ConfigPackageExcelWorkbookWriter.defaultBehaviorFor`（第 599 行）直接拼接 `"可留空；建议值/常用值：" + guide.example() + "。"`。
   - 影响：`field_mappings`、`validation_rule_set`、`default_query_sql`、`query_param_schema` 等自带换行与“怎么填：...。”的长示例被整段重复写入第 10 列，造成三列文字墙与连续双句号 `。。`。
2. **「填写顺序」Sheet 残留已退役的 `pipeline` / `pipeline step` 术语**：
   - 位置：`ConfigPackageWorkbookSupplementWriter.java` 第 66、80 行仍写 `建议先于 pipeline step 填`、`pipeline 和 workflow node 都会引用 job_code`；而 `ConfigPackageExcelWorkbookWriter` 第 132–135 行已明确过滤退役的 `pipeline` / `pipeline_step` Sheet。
3. **`field_mappings` 适用范围标注偏窄**：
   - 位置：`ConfigPackageExcelWorkbookWriter.APPLIES_TO_OVERRIDE` 第 553 行写为 `"IMPORT 用"`，但同字段说明与示例明确同时覆盖 `IMPORT` 与 `EXPORT`。

## 3. 本轮实施范围（小而准）

### 3.1 前端改造
- [x] 对齐按钮文案（中英文同步）：`btnStartUpload` →「上传并预检」/ `Upload & preview`；`btnFetchPreview` →「刷新预检结果」/ `Refresh preview`。
- [x] 增强上传页「导出当前配置作为底稿修改」与「查看字段说明」的视觉引导与按钮辨识度（`plain` 紧凑按钮 + 一句增量修改引导）。
- [x] 在 `TenantPackageGuideDrawer.vue` 展开行的“可复制填写示例”头部增加一键复制按钮（复用 `src/utils/clipboard.ts` 的 `copyText`）。

### 3.2 后端改造
- [x] 优化 `ConfigPackageExcelWorkbookWriter.defaultBehaviorFor`：当 `guide.example()` 含换行或长度超过 60 字符时，改为提示 `"可留空；需要时参考右侧「填写示例」列。"`，不再重复整段长 JSON/SQL；短示例若末尾已有 `。` 则不重复拼接句号。
- [x] 更新 `ConfigPackageWorkbookSupplementWriter` 中 `FILE_REFERENCE_REASON` 与 `JOB_SHEET` 填写顺序说明，移除已退役的 `pipeline step` / `pipeline` 措辞。
- [x] 修正 `ConfigPackageExcelWorkbookWriter.APPLIES_TO_OVERRIDE` 中 `field_mappings` 为 `"IMPORT / EXPORT 用（结构不同，见填写示例）"`。

## 4. 明确延后项（需兼容性与样例验证后再定）

- **空白模板移除「校验」Sheet**：需先全面核实导入解析器、批注导出及后端集成测试是否依赖该 Sheet 存在。
- **跨 Sheet 动态下拉验证**：涉及场景模板裁剪、Excel 版本兼容性及有效范围维护成本，暂不纳入首批。
- **压缩「字段说明」11 列结构**：必填与填写层级、短示例与完整填写示例语义不同，保留原列结构，仅消除重复措辞。

## 5. 验证门禁

- **前端**：`TenantPackageImportWizard.test.ts` 等相关 Vitest 单测、`npm run typecheck`、`npm run check:i18n`、`npm run check:docs`、ESLint。
- **后端**：`ConfigPackageExcelSchemaConsistencyTest` 及 `batch-console-api` 相关 Excel 模板单元测试。

## 6. 本地下载产物复核（第二批，已在前后端工作区实施）

从 Console API 下载 `IMPORT_EXCEL` 空白包和示例包，解析实际 XLSX；另抽查 `IMPORT_FIXED_WIDTH`、`ALL` 空白包。下列验收建议针对生成物和向导入口，不代表已验证上传或应用。

| 优先级 | 用户可见问题 | 建议与验收条件 |
| --- | --- | --- |
| 高 | `IMPORT_EXCEL` 示例包实际只有两张业务表，但「填写说明」宣称有 11 张数据表，还列出已退役的 Pipeline 表。 | 示例包说明也用本次实际生成的业务表清单；回归检查空白和示例两种包的说明均与实际表名一致。 |
| 高 | 「填写顺序」把 `job_definition` 排在 `file_template_config` 之前，却在后一行建议先填文件模板；示例作业的 `default_params` 确实引用模板编码。 | 在文件导入场景先定义模板编码，再在作业参数中引用；验收工作表里的顺序与说明一致，无需调整后端应用顺序。 |
| 高 | `field_mappings` 示例把 JSON、自然语言说明和不同方向的示例放入同一单元格。整格复制不能作为 JSON 使用。 | 「可复制示例」只给当前方向的纯 JSON，解释移到说明列；分别对 IMPORT、EXPORT 单元格原值做 JSON 解析，并核对字段符合方向。 |
| 中 | 用户指南介绍示例下载，向导的下载动作实际只请求 `scenario-template`。示例 API 已有独立客户端。 | 在同一场景选择下区分「下载空白模板」与「查看填写示例」，示例明确含业务行；测试两种入口均保留所选场景并取得相应内容。 |

四项均已实施。场景空白包与示例包共用实际表清单；填写顺序独立于数据应用顺序。字段映射示例为纯 JSON，混合方向默认展示导入示例，示例包可查看对应业务行。前端为同一选择提供独立下载入口与文件名。Excel/WPS 客户端呈现、上传预检和应用结果未在本次复核范围内。

## 7. 首次填写走查（2026-12-05，已实施并定向验证）

基于当前工作区生成器、示例数据与行校验器核对，未执行桌面客户端回导。

- 优先纠正 `job_definition.schedule_expr`：模板给出五段 `0 2 * * *`，CRON 预检要求 Quartz 六或七段；必填提示也应随调度类型说明。
- `query_param_schema` 的完整示例仍将两种方向、JSON 和解释拼在同一格；凡标为可复制的 JSON 都应对单元格原值做严格解析。
- `IMPORT_EXCEL` 示例包的模板编码有 `_EXCEL` 后缀，字段说明中 `default_params` 却引用无后缀编码。建议同一场景的示例联动生成，标出改模板编码时需同步修改的位置。
- 开包默认第一张数据表与填写指引的第一步不同；建议默认打开「填写顺序」，首步链接到本场景的数据表。
- 字段说明中的列名链接统一落到目标表 `A1`；建议按裁剪后的实际列定位到对应表头。

上述五项已在工作区实施。回读生成的 XLSX 验证了默认打开页、表头链接、示例编码引用、CRON 示例校验和单方向/混合方向的 JSON 原值。五组后端定向测试共 75 项通过，无失败或跳过；未执行桌面客户端回导或真实租户应用。
