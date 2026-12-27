# ⑩ 个性化定制评审与实施

2026-12-22 · 建树基线 `a5344ea16`，实施基线 `d4fa53c74`（⑤⑥⑦）→ `4d27c8d60`（#537，⑧⑨）。分支 `feature/personalization`。进度回填[双仓工作树安排](https://github.com/pinpols/batch-platform/blob/main/docs/plans/todo-master.md#前端工作树执行安排)与[执行记录](../reports/2026-12-22-personalization.md)。

**状态**：本机个性化偏好底座、租户隔离已保存筛选、账户页重置入口与**多标签页实时同步**（`src/composables/usePersonalizationSync.ts`，监听 `storage` 事件即时生效且不打断草稿）均已实施；租户策略下发、服务端偏好契约与跨端同步按 2026-12-23 决策暂缓（不新增后端 API），四层解析契约保留。保持现有默认主题、语言、密度、时区、键盘、侧栏与页面布局行为不变；仅新增账户页「偏好与重置」卡片，复用既有表面、按钮与确认交互。

## 1. 评审结论与作用域决定

| 偏好域 | 现有入口/存储 | 归属与作用域 | 默认值 | 重置与保留 | 决策 |
| --- | --- | --- | --- | --- | --- |
| 主题、主色、密度、语言、展示时区、键盘偏好、侧栏折叠、专注模式 | 顶栏/命令面板/账户页/展示时区菜单；`storageKeys.json` 精确键 | 浏览器展示偏好，跨账号与租户保留，退出登录不清除 | 主题跟随系统、主色 `blue`、密度 `comfortable`、语言按浏览器检测、时区按 `VITE_DISPLAY_TIMEZONE` 或浏览器时区、键盘开启、侧栏折叠 | 「恢复默认偏好」清除对应键并刷新；不删除草稿、筛选、其他租户数据或登录状态 | 采纳，保持默认体验 |
| 表格页大小、列显隐、列宽；租户分片视图、执行日志自动轮询、实时刷新暂停、设计器折叠/小地图、JSON 模式等 | `ProTable`、各页面 `useLocalBooleanPreference`/`useLocalEnumPreference` | 浏览器页面布局偏好，按页面键共享，不含业务过滤内容 | 各页面默认值不变（如分页默认 15） | 纳入「恢复默认偏好」清除精确键与 `pro-table:pageSize:` / `protable-cols:` / `protable-col-widths:` 前缀 | 采纳，持久化键集中登记 `storageKeys.json` |
| 列表已保存筛选 | `useSavedFilters` + `SavedFiltersMenu`；`bc:saved-filters:*` | **租户 + 用户 + 页面**隔离；含过滤条件，不得跨租户 | 无已保存筛选 | 「清除已保存筛选」只清理当前租户 + 当前账号的已保存筛选，不改其他租户、旧格式键、草稿或展示偏好 | 采纳，升级为 `bc:saved-filters:v1:*` |
| 长表单草稿、最近访问页面、租户选择、会话标记 | `useLocalPreference` 草稿前缀、`tabsStore`、`authStore` | 用户/会话/业务上下文，不属于展示偏好 | 空 | 展示重置不触碰；登出沿用 `clearUserScopedBrowserCache()` 清理业务草稿与最近访问，保留纯展示偏好 | 保持现状 |
| 初次引导、更新日志已读、移动端安装提示 | `onboardingDone`、`releaseNotesSeenVersion`、`mobileInstallHintDismissedAt` | 浏览器状态与内容已读标记，非外观偏好 | 未完成/未读/未关闭 | 展示重置不清除，避免误触发引导或提示 | 保持现状 |
| 系统/租户/用户/页面四层继承 | `src/utils/personalization.ts` 纯解析器 | 租户锁定 > 页面覆盖 > 用户偏好 > 租户默认 > 系统默认；非法值忽略并逐层回退 | 系统默认 | 当前运行时只接入浏览器用户/页面值与系统默认 | 解析契约已实现；**2026-12-23 决策：租户策略来源与服务端同步暂缓**，不新增后端接口或假数据；后续重启需先确认配对后端契约与产品方案 |

### 隔离、迁移与重置规则

- **用户/租户切换**：`useSavedFilters` 监听租户、用户与页面标识变化重新加载当前桶；`A→B→A` 不串其他租户筛选。
- **旧格式迁移**：旧键 `bc:saved-filters:{user}:{page}` 首次读取时复制到新键 `bc:saved-filters:v1:{tenant}:{user}:{page}`，并登记一次性归属租户；旧键原值保留用于回退，不会迁入第二个租户，重复读取幂等。
- **重置保护**：清除当前租户筛选时写入重置标记并删除当前租户 + 用户的新键；后续读取不会从旧键重新迁回。展示偏好重置只清理登记键与表格前缀，不删除草稿、租户、会话、已保存筛选与其他租户数据。
- **存储降级**：`src/utils/safeStorage.ts` 统一安全读写；隐私模式、配额异常、损坏 JSON 或非法值时回退默认值/空集，采集与页面不崩溃。应用启动会把主题、主色、密度写入默认值，属于既有行为，重置后有效值与首次默认一致。
- **多标签页同步**：`src/composables/usePersonalizationSync.ts` 在 `App.vue` 挂载全局 `storage` 监听器，实时同步主题、主色、密度、侧栏、专注模式、语言、展示时区与键盘偏好变更；仅更新展示偏好内存态，绝不自动刷新页面或打断其他标签页的表单草稿。页面级布局/表格列宽在下次进入或刷新后读取最新持久化值。

## 2. 实施内容

- **偏好登记与解析**：`src/constants/personalization.ts` 登记展示与页面布局重置键/前缀；`src/utils/personalization.ts` 实现四层解析与 `resetDisplayPreferences()`。
- **安全存储**：新增 `src/utils/safeStorage.ts`；`useLocalPreference.ts` 复用并保留导出；主题、密度、应用 Store 的偏好读写改用安全读写。
- **筛选隔离迁移**：重写 `src/composables/useSavedFilters.ts`（v1 键、旧格式幂等迁移、重置标记、租户/用户监听、`parseJsonSafe`），三个列表页（`AlertList.vue`、`WorkflowRunList.vue`、`JobInstanceList.vue`）传入当前租户标识；`ProTable.vue` 改用集中登记的存储前缀。
- **账户页入口**：`MyAccount.vue`（桌面端）提供「偏好与重置」卡片：恢复默认偏好、清除当前租户已保存筛选；操作前确认，完成后刷新页面以同步 KeepAlive 缓存与各模块内存状态。**2026-12-27 产品范围明确**：移动端无已保存筛选器功能且展示偏好仅含主题/语言/时区，因此 `MMyAccount.vue` 不再堆叠桌面端偏好重置与筛选清理入口，仅保留简洁的「偏好设置 → 时区」（主题/语言/通知统一在右上角头像快捷抽屉切换）。新增中英文 `myAccount.preferences.*` 词条。
- **测试**：`src/utils/personalization.test.ts` 覆盖继承/锁定/非法值、重置保留边界与存储异常；`src/composables/useSavedFilters.test.ts` 补充租户隔离、响应式切换、旧格式迁移、重置、损坏 JSON 与存储不可用；`e2e/personalization.spec.ts` 覆盖桌面端重置与保留边界，以及移动端账户页精简边界。

## 3. 验收与未验

本地证据、命令与结果见[执行记录](../reports/2026-12-22-personalization.md)。覆盖默认与重置、隔离与迁移、存储不可用、多标签页实时同步、桌面与手机入口，并完成⑤–⑩联合回归。真实后端/双租户联验、真机/PWA 与隔离环境演练不在本轮通过范围；租户策略接口、服务端偏好同步与跨端同步按 2026-12-23 决策暂缓（未实施、不新增 API）；D08 业务口径仍待业务确认。

## 4. 长期规则（沉淀）

- 浏览器展示偏好（主题、主色、密度、语言、时区、键盘、侧栏、专注模式）与页面布局偏好跨账号/租户保留；表格页大小、列显隐/列宽走 `ProTable` 登记前缀；已保存筛选按 **租户 + 用户 + 页面** 隔离。草稿、最近访问、租户与会话标记不属于展示偏好，重置不触碰。
- 新增偏好或草稿键必须登记 `src/constants/storageKeys.json`，通过 `STORAGE_KEYS` 引用；本地存储读写统一走 `src/utils/safeStorage.ts`，对隐私模式、配额、损坏 JSON 与非法枚举回退默认值/空集，不抛错阻塞页面。
- 已保存筛选旧键 `bc:saved-filters:{user}:{page}` 仅在首次读取时幂等迁移到 `bc:saved-filters:v1:{tenant}:{user}:{page}` 并登记归属租户；重置当前租户筛选时写重置标记，阻止旧键回流。`useSavedFilters` 监听租户、用户与页面标识变化重新加载当前桶，`A→B→A` 不串租户。
- 账户页「偏好与重置」仅清理登记的展示/页面布局键或当前租户 + 用户已保存筛选，不删除草稿、其他租户数据、会话标记、引导与已读提示；操作前确认，完成后刷新以同步 KeepAlive 缓存与内存状态。其他已打开标签页通过 `usePersonalizationSync` 实时同步全局展示偏好（主题、主色、密度、侧栏、专注模式、语言、展示时区与键盘偏好），且不自动刷新或打断草稿。
- 四层继承解析顺序固定为 **租户锁定 > 页面覆盖 > 用户偏好 > 租户默认 > 系统默认**，非法值逐层回退；当前运行时只接入浏览器用户/页面值与系统默认。租户策略下发、服务端偏好同步与跨端同步按 2026-12-23 决策暂缓，未新增后端 API；后续新增前须先确认配对后端契约与产品方案。
- 证据与边界见[执行记录](../reports/2026-12-22-personalization.md)；本地状态约定见[交互约定 · 浏览器本地状态与草稿持久化](./ui-interaction-conventions.md#浏览器本地状态与草稿持久化)。
