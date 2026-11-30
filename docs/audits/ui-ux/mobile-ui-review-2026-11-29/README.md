# 手机端 UI 审查（2026-11-29）

以 `batch-console` 的 `main` 提交 `5752aa357` 为基线，确认 5 项 P2 和 3 项 P3。优先处理审批、告警筛选裁切和横屏账户菜单，再处理排障链路与工作流弹层。P2 表示具体设备或任务中出现操作阻碍，P3 表示局部可读性、键盘效率或状态反馈问题。本轮记录发现及验收条件。

## 范围与证据

- 使用 `npm run build:fast -- --outDir <临时目录>` 构建当前前端，`version.json` 中的 Git SHA 为 `5752aa357`。独立 Playwright Chromium 以 Pixel 5 参数启用触控，视口分别为 320 × 640 英文浅色、393 × 852 中文浅色、393 × 852 英文深色及 667 × 375 英文横屏。尺寸均为 CSS px。
- 复用现有移动端夹具并补充租户菜单、多状态计数、长 ID、Trace 和两节点工作流。使用合成租户 `tc`，在浏览器内拦截静态资源与 API。主要角色为租户管理员，另用租户普通用户夹具核对首页、告警、作业以及审批和 Worker 入口。截图中的业务标识均为夹具。
- 三组竖屏组合各访问 13 个地址，覆盖 12 个独立页面和一个兼容重定向。包括运营概览、审批、告警、作业列表及详情、Workflow 运行进度及定义图、文件、Worker、Outbox、执行日志、桌面功能提示，以及旧补跑审批深链。横屏抽查审批、作业、账户菜单。覆盖依据为[移动端路由](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/router/index.ts#L876)。

## 问题与验收条件

| 编号 | 优先级 | 复现与影响 | 修复验收条件 | 证据 |
| --- | --- | --- | --- | --- |
| MUI-01 | P2 | 审批状态均有 `99+` 徽章时，320 px 英文界面的分段可用宽度为 288 px，内容占 432 px。Rejected 被裁，All 完全消失。393 px 下英文 All 也不可见，中文「全部」的右侧徽章被裁。320 px 英文告警即使各分段只有一位数徽章，内容也达 377 px，Closed 被裁，All 不可见。共享分段的网格最小宽度受文字和徽章撑开，外层下拉刷新容器裁切溢出。 | 320 px 中英文、单个与多个 `99+` 徽章下，每个筛选项和选中状态均能看到并触达。若采用横向滚动，给出可滑动提示，并在选中或聚焦时把该项滚入视野。 | [审批截图](assets/approvals-320-en.png)、[告警截图](assets/alerts-320-en.png)、[分段样式](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/layout-mobile/styles/mobile-common.css#L792)、[裁切容器](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/layout-mobile/MPullRefresh.vue#L109) |
| MUI-02 | P2 | 667 × 375 英文横屏，在作业页展开账户菜单。浮层从 y=56 延伸至 y=429，退出按钮延伸至 y=412。浮层 `clientHeight` 和 `scrollHeight` 同为 371 px，底部截出视口且浮层内部无可滚动区。键盘用 Enter 打开菜单后，下一次 Tab 跳到底层页面的搜索按钮。 | 横屏时菜单在可用高度内滚动，能看到退出标签并打开确认。用键盘打开后，Tab 可直接进入菜单，关闭后焦点回到账户按钮。 | [横屏截图](assets/account-landscape-en.png)、[浮层入口](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/layout-mobile/MobileAppBar.vue#L11)、[浮层样式](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/layout-mobile/MobileAppBar.vue#L377) |
| MUI-03 | P2 | 320 px 英文视口从失败作业详情点击「按链路 ID 排障」，进入 `/observability/trace?traceId=…`。完整 ID 预填并随快照请求发送，随后出现桌面图标侧栏，移动底栏消失，结果被挤到首屏下方。告警按钮与作业详情中的 ID 按钮指向同一地址。此项影响手机端应急排障的可读性和导航连续性。 | 从告警和作业详情打开手机适配的 Trace 诊断，保留完整 ID、跨域诊断结果及清晰的返回路径。若产品保留桌面交接，手机端按已有桌面功能提示给出明确入口。 | [实际落点](assets/jobs-view-logs-320-en.png)、[作业详情入口](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MJobInstanceDetail.vue#L100)、[告警入口](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MAlerts.vue#L93)、[移动深链映射](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/router/index.ts#L45) |
| MUI-04 | P2 | 打开文件列表，夹具返回 32 字符的 Trace ID，卡片只渲染前 8 位。截断发生在渲染值生成时，`CopyableText` 测量发现这 8 位可以完整显示，因而不渲染查看入口。复制也被显式关闭。值班人员无法从该文件卡片取得完整的关联标识。 | 短屏可以显示缩略值，点击或键盘激活后能查看并复制接口返回的完整值，且两个前缀相同的 ID 可以区分。 | [文件卡片](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MFileList.vue#L56)、[省略检测](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/components/common/CopyableText.vue#L100) |
| MUI-05 | P2 | 打开 `/m/workflow/7`，点定义图中的 Receive files 节点。遮罩只覆盖页面正文，抽屉停在内容区底部，顶栏和底栏留在遮罩外。外层 `translateY(0)` 让固定定位的遮罩以正文为包含块。SVG 节点没有角色或 `tabindex`，只能点击打开。弹层打开后焦点留在 body，按 Escape 无法关闭。 | 节点可用触控和键盘打开。节点详情覆盖约定的视口区域并正确避让安全区。打开即聚焦，Escape 或关闭按钮可关闭并归还焦点。 | [弹层截图](assets/workflow-sheet-320-en.png)、[弹层结构](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MWorkflowViewer.vue#L48)、[节点事件](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MWorkflowViewer.vue#L175)、[祖先变换](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/layout-mobile/MPullRefresh.vue#L52) |
| MUI-06 | P3 | 在 320 px 英文视口打开 Workflow 运行进度，夹具提供最近一次快照并断开事件流。卡头标题被挤成四行，「Reconnecting · Updated 8h ago」右侧被截断，值班人员无法完整读取快照更新时间。 | 卡头在窄屏允许标题、在线状态和刷新按钮分行，断连并保留旧快照时，重连状态、完整更新时间和刷新按钮同时可读。 | [运行进度截图](assets/workflow-run-7-320-en.png)、[卡头](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/components/workflow/WorkflowExecutionPanel.vue#L2)、[状态不换行](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/components/common/LiveStatusBadge.vue#L50) |
| MUI-07 | P3 | 在作业列表聚焦 All 后按右方向键，焦点和选中态仍为 All，四个分段均占一个 Tab 停靠点。审批、告警和 Worker 的源码也使用同样的 `tablist/tab` 结构，只有点击处理。 | 状态筛选若保留页签语义，方向键可在分段内移动焦点，选中态与实际筛选一致。若使用筛选按钮组，辅助技术能识别已选项和控件用途。 | [作业](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MJobInstances.vue#L23)、[审批](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MApprovals.vue#L31)、[告警](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MAlerts.vue#L26)、[Worker](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MWorkers.vue#L40) |
| MUI-08 | P3 | 延迟文件首屏响应 1.3 秒，骨架屏期间即显示「0 total」。请求完成前总数未知，用户会先看到一个已确认的零值。 | 初次加载时隐藏总数或显示加载提示。收到成功的空列表后才显示总数 0，非空响应显示返回的总数。 | [加载截图](assets/files-loading-320-en.png)、[文件页计数](https://github.com/pinpols/batch-console/blob/5752aa35702dc3183a61e7991afe4c2742d6b56a/src/views-mobile/MFileList.vue#L6) |

## 已核对的行为

- 从 `/m/jobs?status=FAILED` 进入失败实例，再用页面返回按钮返回。URL 恢复 `status=FAILED`，列表恢复为该状态的一条夹具记录。
- 模拟作业列表暂时返回 503，页面显示加载失败和重试入口。恢复夹具后，通过重试重新显示两条作业记录。
- 旧地址 `/m/catchup` 落到 `/m/approvals?tab=catch-up` 并显示补跑夹具。带 Trace ID 直接进入 `/m/logs` 时预填筛选并渲染夹具记录。
- 在普通用户夹具中，审批和 Worker 入口从底栏消失，直接访问这两页回到移动运营概览。
- 最终一次浏览器采样无未捕获的页面异常。模拟事件流在握手后结束，用于观察重连与陈旧快照。真机 iOS Safari、Android Chrome、安全区、软键盘、真实后端业务操作和在线推送均未验证。
