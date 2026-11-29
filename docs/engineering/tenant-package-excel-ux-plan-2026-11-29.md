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
