# 文件上传与 PR 门禁复核

2026-12-26 阶段记录。基线为 batch-console main `a6256c5be`。按业务写入和自动化漏检风险抽查桌面文件中心、OttoK 入口、PR 分片与工程检查。只记录评估和建议，进度见[待办总表](https://github.com/pinpols/batch-platform/blob/main/docs/plans/todo-master.md)。

## P1 Q1　改模板或必需文件后仍会续传旧会话

源码确认。选定文件组、日期、模板 A 和大文件，暂停分片上传后改为模板 B，或修改必需文件清单并保留当前文件名，再点继续。预期新绑定必须重新确认。实际表单恢复可编辑，继续直接调用 `submitManualUpload(true)`。断点键只含租户、通道、目标、日期和文件元数据。复用旧 fileId 时跳过唯一传递 binding 的 presignUpload，后续传输和确认均未发送新绑定。用户可能按新配置理解旧会话的成功提示。未验证后端最终落库。

证据见 `src/views/file-center/FileList.vue:288–304,396,520–526,713–775`、`chunkedFileUpload.ts:45–61` 和 `useChunkedFileUploadState.ts:41–61`。建议将模板、规范化文件清单和其余绑定字段一起保存为版本化快照，提交前核对。旧断点无法证明一致时要求重新确认。回归覆盖原样续传、仅换模板、仅改清单、刷新恢复及切租户，断言不同绑定不会向旧 fileId 发送内容或确认。

## P1 Q2　同一 PR 后续提交可能复用过期的检查结果

本地调用 `scripts/ci/classify-pr-scope.mjs` 的 classifyPaths 和 `scripts/ci/compute-pr-shard-hash.mjs:14–57` 的 listTreeEntries，分别对单路径分类并核对 HEAD 实际输入集合。以下每行均触发对应任务。

| 分片 | 未进入指纹的实际输入 | 已进入指纹的对照 |
| --- | --- | --- |
| build | scripts/check-release-compatibility.mjs、nginx/default.conf.template | vite.config.ts |
| reliability-s1/s2 | playwright.reliability.config.cjs、scripts/run-playwright.mjs | e2e/config.cjs |

清单使用了不存在的 check-release-compat.mjs 和 .ts 配置，缺失路径被静默过滤。发布检查默认读取 Nginx 模板（`scripts/check-release-compatibility.mjs:252`）。固定 PR 和 base SHA，仅修改漏列文件不会改变对应缓存键。已有成功缓存时，`.github/workflows/pr-gate.yml:350–381,437–483` 会跳过实际检查。未观察远端缓存命中。

建议先对未覆盖输入禁用复用，再补齐清单并让必需路径缺失时报错。用两次临时提交逐项验证上述输入变化使相应键变化，同时验证纯报告变更可保持键不变。

## P2 Q3　合并或确认期间仍显示暂停

源码确认。`FileUploadProgressPanel.vue:20–45` 按进度和 uploading 显示暂停。`chunkedFileUpload.ts:304–317` 在合并前最后检查中止信号，合并请求未接收该信号。此时点击会显示继续，但合并返回后仍会确认到达。确认和回读时控制器已经释放，点击暂停无效（`useChunkedFileUploadState.ts:71–75,141–143`、`FileList.vue:786–817`）。建议只在分片传输可中止阶段开放暂停。用延迟响应分别卡住传输、合并、确认及回读，验证暂停后不再进入合并，已进入合并时不显示可暂停状态。

## P2 Q4　运行进度夹具的 Vitest 用例漏跑

单独传入 `e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts`，classifyPaths 返回 run-unit=false、run-reliability=true。该文件属于 `vite.config.ts:57` 的 Vitest 范围，可靠性套件只匹配 `performance-*.spec.ts`（`playwright.reliability.config.cjs:14`）。四个单测分片的输入集合也均不含此文件。建议同步修正 `scripts/ci/classify-pr-scope.mjs:101–108` 与单测缓存清单，覆盖测试和被测夹具。验收时分别只改用例、只改夹具，核实单测触发、缓存失效和报告中的用例名称。

## P3 Q5　OttoK 模板上下文需联验

`FileTemplateDetailDrawer.vue:8` 传入 templateCode。本机 batch-toolkit `9540c34` 的 `src-tauri/src/deep_link.rs:73–84` 解析该字段，`src/components/PlatformLinkModal.vue:227–239` 只切换模板页，未使用编码定位模板。建议在目标客户端用两份不同模板验证冷启动定位和模板不存在时的反馈。尚未验证发布版行为。

## 工程取舍与验证

- 通过：npm run check:architecture、check:maintainability、check:workflows、check:i18n、check:ui-antipatterns。可维护性检查列出 30 个接近上限的文件和 2 个已登记大文件。FileList.vue 为 1198/1200 行。建议借 Q1/Q3 将绑定快照与上传阶段判断移入现有上传模块，页面保留表单与反馈，优先补行为测试。
- 通过：`node_modules/.bin/vitest run src/views/file-center/ src/utils/ottokLink.test.ts src/composables/useTenantRequestScope.test.ts`，13 个文件、91 项。现有测试通过不能证明上述新增场景已覆盖。
- 未运行全量 verify:local、远端 CI、真实后端、浏览器视觉及客户端联验。本轮未对全站可访问性、所有角色或租户切换作验收结论。

## 整改实施与复核结果（2026-12-26）

- **P1 Q1（已落地并复核）**：在 `chunkedFileUpload.ts` 新增 `CHECKPOINT_SCHEMA_VERSION = 2`、`UploadBindingSnapshot`、`normalizeRequiredFileNames`、`createUploadBindingSnapshot`、`serializeUploadBindingSnapshot` 与 `areUploadBindingSnapshotsEqual`，将模板、规范化必需文件清单与其余绑定字段纳入断点指纹和持久化校验；旧版 v1 检查点在 `readUploadCheckpoint` 中自动拒绝并清理。在 `useChunkedFileUploadState.ts` 与新抽离的 `useManualFileUpload.ts` 中，修改模板、必需文件清单或目标后立即失效旧断点，强制重新弹出确认并经 `presignUpload` 创建新会话，不会向旧 `fileId` 传输或确认。
- **P1 Q2（已落地并复核）**：升级 `scripts/ci/compute-pr-shard-hash.mjs` 至 `CACHE_SCHEMA_VERSION = 'v2'`，补齐 `build` 分片真实输入（`scripts/check-release-compatibility.mjs`、`nginx/default.conf.template`）、`reliability-s1/s2` 真实输入（`playwright.config.cjs`、`playwright.reliability.config.cjs`、`scripts/run-playwright.mjs`、`scripts/report-task-performance.mjs`）及 `unit-s1..4` 运行脚本与运行进度夹具路径；`listTreeEntries` 改为缺失声明路径时 fail-closed 抛错，杜绝拼写错误被静默过滤。新增 `scripts/tests/compute-pr-shard-hash.test.mjs` 使用临时 Git 仓库逐项验证上述输入变化均使对应缓存键失效、纯报告变更保持键不变。
- **P2 Q3（已落地并复核）**：在 `useChunkedFileUploadState.ts` 引入上传阶段状态机 `phase` 与 `canPause`（仅 `transferring` 阶段为 `true`），进入 `onMerging` 前立即撤销 `AbortController` 并将阶段切换为 `merging`，在 `confirming` / `verifying` 阶段同样保持不可暂停；`FileUploadProgressPanel.vue` 按 `canPause` 控制暂停按钮显隐。
- **P2 Q4（已落地并复核）**：修正 `scripts/ci/classify-pr-scope.mjs` 的 `isUnitTestPath` 与 `isReliabilityPath`，将 `e2e/fixtures/runtime-progress/**/*.test.ts` 正确归类为 Vitest 单测（`run-unit=true`、`run-reliability=false`），同时让夹具实现文件同时触发单测与可靠性检查，并在 `compute-pr-shard-hash.mjs` 的 `unit-s1..4` 输入与 `reliability` 排除正则中同步对齐。
- **工程拆分（已落地并复核）**：将手工上传表单状态、绑定快照、阶段切换与提交逻辑抽离至 `src/views/file-center/useManualFileUpload.ts`，`FileList.vue` 由 `1198/1200` 行降至约 `880` 行，已退出可维护性预警清单。
- **P3 Q5（待客户端联验）**：`FileTemplateDetailDrawer.vue` 已透传 `templateCode`，实际定位模板需在桌面客户端仓库 `batch-toolkit` 完成并做冷启动与缺失模板联验。
- **本轮整改验证证据**：
  - `npx vitest run src/views/file-center/ e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts`：13 个文件全部通过（含新增 `useManualFileUpload.test.ts` 覆盖原样续传、换模板、改必需文件清单、切租户与传输/合并/确认/回读 4 阶段延迟暂停验证，以及 `chunkedFileUpload.test.ts` 旧版 v1 断点拒绝测试）；
  - `node --test scripts/tests/compute-pr-shard-hash.test.mjs scripts/tests/classify-pr-scope.test.mjs`：17/17 通过；
  - `eslint --max-warnings=0`、`typecheck`、`check:maintainability`、`check:readability-calls`、`check:docs`、`check:docs-freshness` 全部通过。

## 2026-12-26 整改后独立复核

复核对象为 `a6256c5be` 上的未提交工作区，包含新增文件。Q1 原绑定变更、Q3 暂停阶段和 Q4 测试分类的定向回归通过。Q2 原先列出的路径已补齐，仍有下列测试与输入范围问题。Q5 在 batch-toolkit `2aacf1c` 的 PlatformLinkModal.vue:230–235 仍仅切换模板页，未做客户端联验。

### 上传状态边界（沿用原有逻辑，本次补测发现）

复用 useManualFileUpload.test.ts 的 setupUpload 与 API 桩，临时 Vitest 反例均复现，未保留临时文件。以下是组合函数层证据，未验证浏览器是否可触发所有时序或后端是否接受请求。

- P1 R1：延迟 fileApi.list，租户 A 切 B 后释放 A 的响应，uploadDialogVisible 仍为 true，uploadResult.id 回写为 401。useManualFileUpload.ts:146–164 在上传中提前返回，377–391 仅限制刷新。切换时应隔离弹窗及反馈，按启动时的断点键清理，补 A→B→A 和迟到失败测试。
- P1 R2：确认返回前将 canMutateConfig 改为 false，presignUpload 仍调用 1 次。并发两次进入提交并均确认，调用 2 次。useManualFileUpload.ts:271–323 在确认后才置忙，未复核可写状态。确认前按目标互斥，确认后复核身份、权限、冻结与目标，取消或异常时释放。验收预期分别为 0 次和 1 次。

### CI 与测试

- P2 R3：运行 `node --test scripts/ci/compute-pr-shard-hash.test.mjs`，HEAD 导出对照 3/3 通过，工作区 1/3 通过。第 49、93 行用例在缺失路径检查处提前失败，未执行原隔离断言。建议将原用例迁入 scripts/tests 下的新套件，复用完整夹具并保留 base SHA 变化等断言。verify-governance.sh 自动发现范围为 scripts/tests，未包含该旧文件。
- P2 R4：scripts/ci/run-gate.sh:8 加载 scripts/lib/gate-result.sh，后者包含 gate_run 与 gate_assert_collected。单独对该路径调用 classifyPaths，三个 run 开关均为 false，七个分片也均未纳入此输入。同 PR 已有业务改动时，仅更新该脚本仍可能复用旧结果。建议同步分类与指纹并测试脚本单改和组合改动。
- 本轮通过：`node --test scripts/tests/{compute-pr-shard-hash,classify-pr-scope}.test.mjs` 17/17，`vitest run src/views/file-center/ e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts src/utils/ottokLink.test.ts` 14 文件 88/88。未跑全量门禁、远端 CI 或真实业务验收。

### R1–R4 修复与复核收口（2026-12-26）

- **P1 R1（已修复并验证）**：`useManualFileUpload.ts` 引入 `tenantSessionEpoch` 与 `activeUploadToken`，切租户时无条件递增 epoch、重置弹窗表单/状态并中止在途分片上传；提交前捕获 `runEpoch` 与 `runFingerprint`，旧租户迟到成功按 `runFingerprint` 清理原断点但不回写当前弹窗、不触发 `onUploaded()`，迟到失败亦不污染新租户（含 A→B→A 往返回归）。
- **P1 R2（已修复并验证）**：`useManualFileUpload.ts` 新增确认前目标互斥锁 `activeSubmissionLock` 与 `confirming` 状态（在 `finally` 释放），确认返回后强制复核 `canMutateConfig`、租户 epoch、目标与绑定快照；确认期间撤权 `presignUpload` 调用 `0` 次，并发双提交仅调用 `1` 次，取消确认自动释放锁。
- **P2 R3（已修复并验证）**：将原 `scripts/ci/compute-pr-shard-hash.test.mjs` 全部 3 项断言（非 PR fail-closed、单测/E2E 隔离、`base_sha` 失效）迁移合入 `scripts/tests/compute-pr-shard-hash.test.mjs`（复用完整夹具并纳入 `verify-governance.sh` 自动发现），移除旧孤立文件。
- **P2 R4（已修复并验证）**：将 `scripts/lib/gate-result.sh` 纳入 `compute-pr-shard-hash.mjs` 的 `SHARED_CONFIG_PATHS`（覆盖全部 7 个分片）与 `classify-pr-scope.mjs` 的 `UNIT/BUILD/RELIABILITY_RUNNER_SCRIPTS`，并补齐单改与组合改动测试。
- **本轮验证证据**：
  - `npx vitest run src/views/file-center/ e2e/fixtures/runtime-progress/throttledObjectProxy.test.ts src/utils/ottokLink.test.ts`：14/14 文件通过（`useManualFileUpload.test.ts` 5/5 覆盖 Q1/Q3/R1/R2）；
  - `node --test scripts/tests/compute-pr-shard-hash.test.mjs scripts/tests/classify-pr-scope.test.mjs`：20/20 通过；
  - `eslint --max-warnings=0`、`typecheck`、`bash scripts/verify-governance.sh`（含 165/165 脚本全量自测）全部通过。

## 2026-12-26 R1–R4 再复核

基线为 `a6256c5be` 上第二轮未提交整改。上轮撤权、重复确认、切租户后旧回读成功三个临时反例已通过。R2 原场景与 R3/R4 通过，R1 的回读保护有效，传输和合并阶段仍需处理。

- **P1 R1a**　延迟租户 A 的 completeChunks，切到 B 后释放合并响应。组合函数仍调用一次 confirmFileArrival(501, tenant-a, …)。`src/views/file-center/useManualFileUpload.ts:398–408` 仅保护阶段显示，未保护后续确认和回读。目标仍为 A，未证明后端接受写入。建议在发起新写请求前检查本次租户会话和可写状态，失效时停止后续提交，保留待核实状态。补测直传、合并期间切租户和写冻结。
- **P2 R1b**　挂起 A 的分片请求，切到 B 并打开上传弹窗，确认 progress 为空，再让 A 的分片中止返回，progress 重新非空。单独复跑同样失败。`chunkedFileUpload.ts:357–359` 在识别中止前发送进度，`useChunkedFileUploadState.ts:182–204` 未校验回调所属传输。建议 reset 时使旧传输失效，对进度、阶段、异常和断点清理统一校验传输标识。验收时同时覆盖 B 尚未选文件和 B 已开始新上传。
- 定向 Vitest 14 文件 90/90，分片缓存和分类脚本 20/20。复核了旧测试迁移后的隔离、非 PR 和基线变化断言。上述两个新增时序使用临时 Vitest API 桩，未保留临时文件。未执行真实后端写入、浏览器联验或远端 CI。

### R1a / R1b 收口修复（2026-12-26）

- **P1 R1a（已修复并验证）**：`useManualFileUpload.ts` 在 `transferFileContent` 返回后、发起 `confirmFileArrival` 前及 `confirmFileArrival` 返回后、发起 `fileApi.list` 前均新增 `isCurrentRun()` 守卫，并在发起 `confirmFileArrival` 前复核 `canMutateConfig`（失效时停止后续提交并保留 `uploadStepUnconfirmed` + `fileId` 待核实态）。
- **P2 R1b（已修复并验证）**：`useChunkedFileUploadState.ts` 引入 `transferSequence` 传输世代号，`reset()`、`watch(fingerprint)`、`discardCheckpoint()` 与 `onScopeDispose()` 均立即递增世代号；`onProgress`、`onMerging`、`catch` 与小文件直传 `finally` 均校验 `seq === transferSequence`，彻底隔离旧分片中止回调对新租户进度与状态的污染。
- **验证证据**：`useManualFileUpload.test.ts` 新增 R1a（合并期切租户后 `confirmFileArrival` 调用 `0` 次）与 R1b（切租户重开弹窗后旧分片中止回调不污染 `progress`/`phase`），定向 Vitest 14 文件 **92/92**、`eslint --max-warnings=0`、`typecheck`、`check:docs`、`check:docs-freshness` 全部通过。

### Q5 OttoK 模板定位收口（2026-12-30，本地待评审）

- **P3 Q5（桌面端 `batch-toolkit` 已补齐并验证，待评审合入）**：在独立工作树 `batch-toolkit-wt-q5-template`（`fix/q5-deeplink-template-code-selection`）完成 React 19 桌面端模板深链闭环：`usePlatformLinkModal.ts` 接入 `deepLink.templateCode`（冷启动自动带入 `templateKeywordRef`、已连接状态收到新模板深链立即重查第 1 页），`PlatformTemplatesTab.tsx` 为精确匹配项补齐高亮与「已定位」徽标、缺失时展示「未找到匹配『xxx』的文件模板」，`src-tauri/src/deep_link.rs` 补齐 `ottok://template?server=...&templateCode=...` 解析测试。
- **验证证据**：`batch-toolkit` Vitest `PlatformLinkModal.react.test.tsx` + `PlatformTemplatesTab.react.test.tsx` **17/17 通过**、`tsc --noEmit` 通过、Rust `cargo test deep_link` **2/2 通过**；仅余发布版安装包真机冷启动抽验。
