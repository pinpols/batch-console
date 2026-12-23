# 全年 13 个节日氛围与轻特效前后端设计方案

2026-12-24 · **已实施（F0–F4 本地前后端联调与单测/静态门禁通过）**。本方案定义 `batch-console` 桌面端与移动端全年 13 个节日（7 个中国传统节日 + 3 个中国公历法定节日 + 3 个国际通用节日）的 UI 视觉、交互细节、动效物理参数、农历/公历自动判定、后端全站总开关契约及验收回退办法。

> 遵循[控制台 UI/UX 第二阶段评审与治理方案](./ui-ux-governance.md)红线：任何可见视觉、动效或文案变更均需用户明确确认后才按批准范围实施；未获实施授权前不修改现有 UI 与业务代码。

## 1. 目标、业界对标与非目标

### 目标

- **零业务页入侵**：通过全局壳层与登录页挂载，覆盖全站桌面与移动页面，不改动任何业务视图代码。
- **全年免维护**：基于浏览器原生农历与公历算法自动识别 13 个节日，跨年无需人工改表或发版。
- **克制且不干扰运维**：低透明度、偏边缘分布、零点击拦截，明暗双主题自适应，不影响高密表格、告警数字、审批按钮与 `1440×900` 基准布局。
- **两级可控、合乎规范**：管理员后端全站总开关 + 个人本机偏好开关，严格遵循 `prefers-reduced-motion`、切后台暂停、维护/故障态静默与打印隐藏。

### 1.1 业界成熟 B 端 / 控制台做法对标

对标 GitHub、Stripe、Linear、飞书、阿里云/腾讯云控制台、Slack、微信等成熟产品，结合本系统「高密数据 + 运维排障 + 严肃审批」定位裁决如下：

| 业界做法 | 代表产品 | 裁决 | 适配 `batch-console` 的理由与边界 |
| --- | --- | --- | --- |
| **登录页“重装”、工作台“轻装”**（背景光晕、矢量暗纹、卡片顶部季节檐角、温润问候） | 飞书、Stripe、腾讯文档 | **采纳** | 登录页无表格与告警，最适合承载仪式感；登录后立刻回归高效清爽工作台 |
| **顶栏品牌旁微徽标 + 1.5px 氛围细光带** | 阿里云、Google、钉钉 | **采纳** | 仅改壳层零布局增高、不裁切原有 `BatchMark` 标识，820px 窄屏自动收起防碰撞 |
| **主动触发式微彩蛋**（点击顶栏徽标触发 1.4s 局部散落） | GitHub、Slack、Linear | **采纳** | 平时零干扰；点击即有细腻反馈；清明节禁用烟花类彩蛋、仅展静态素雅祝福 |
| **边缘低透明轻飘粒子**（左右边缘权重、30fps、切后台暂停） | 微信、B 端节日皮肤 | **采纳（严格限流）** | 压低中间 56% 主数据区权重与透明度，`pointer-events: none`，不挡表格与点击 |
| **当年首次打开轻问候**（每节日当年仅弹一次） | 飞书、Notion | **采纳** | 延迟 900ms 轻出、悬停暂停倒计时、附一键关闭入口，跨刷新不重复打扰 |
| **管理员全站总开关 + 个人关闭 + 减少动态效果** | 金融/政企级 SaaS 标配 | **采纳** | 严肃汇报或生产事故期管理员可秒级全站关闭；平时允许个人自由关闭 |
| **业务按钮/表格表头堆积雪花或挂饰** | 部分 C 端活动页/博客 | **否决** | 上百个动态宽表/固定列/三档密度易遮挡排序箭头、角标和焦点环；仅在**登录页卡片顶部边缘**做季节檐角替代 |
| **全站大面积红底换肤 / 阻断式开屏弹窗 / 音效** | 电商大促/C 端娱乐页 | **否决** | 高饱和红底与严重告警/失败红语义冲突；阻断弹窗拖慢应急排障；音效不适合运维场景 |

### 1.2 非目标与避坑红线

- 不引入第三方农历计算库或外部图片/音频/字体资源（内网/离线环境零外链）。
- 不更改核心业务语义色（成功/告警/危险/主按钮色），不改变任何业务表单、表格与导航交互流程。
- 全站总开关仅管理布尔开关，不演变为复杂皮肤编辑器或运营活动配置平台。

## 2. 全年 13 个节日矩阵与自动判定

### 2.1 全年 13 个节日清单（7 传统 + 3 法定 + 3 国际，中英双语通用）

| # | 标识 | 节日 | 触发窗口（按展示时区） | 动效形态与物理模型 | 顶栏徽标（18px 线框 SVG）& 细光带 | 登录卡片檐角 | 中 / 英短问候 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `newYear` | 元旦 | 公历 1.1 ～ 1.3 | 浅金/银白菱形星芒缓落 + 轻呼吸闪烁 | 星辉 · 暖金淡银光带 | 极简雪檐与星点 | 元旦快乐 / Happy New Year |
| 2 | `spring` | 春节 | 除夕 ～ 正月初七 | 暖金微尘 + 极少红金细瓣随风缓落 | 小灯笼 · 暖金渐隐光带 | 红金灯影微檐 | 新春快乐 / Happy Spring Festival |
| 3 | `lantern` | 元宵节 | 农历 正月十五 | 暖琥珀光点低速**上浮**（灯火意象） | 暖灯笼 · 琥珀柔光带 | 暖灯光晕角饰 | 元宵喜乐 / Happy Lantern Festival |
| 4 | `qingming` | 清明节 | 公历 4.4 ～ 4.6 | **极克制**：淡青斜细雨丝（粒子减半、无彩蛋） | 青柳叶 · 素雅青灰光带 | 淡青柳丝角饰 | 清明安康 / Qingming Festival |
| 5 | `laborDay` | 劳动节 | 公历 5.1 ～ 5.3 | 暖阳微粒 + 浅绿新叶随风轻飘 | 麦穗星叶 · 暖阳淡绿光带 | 新绿叶影角饰 | 劳动节快乐 / Happy Labor Day |
| 6 | `dragonBoat` | 端午节 | 农历 五月初四 ～ 初六 | 淡青竹叶弧线缓飘 | 竹叶粽纹 · 青翠微光带 | 青竹叶影角饰 | 端午安康 / Dragon Boat Festival |
| 7 | `qixi` | 七夕节 | 农历 七月初七 | 靛紫/淡金星尘轻闪漂浮（暗色模式更突出） | 星月 · 靛紫柔光带 | 星月柔光角饰 | 七夕安康 / Qixi Festival |
| 8 | `midAutumn` | 中秋节 | 农历 八月十四 ～ 十六 | 暖金桂花微瓣缓落轻旋 | 弯月桂花 · 月辉暖金光带 | 桂枝月影角饰 | 中秋团圆 / Mid-Autumn Festival |
| 9 | `nationalDay` | 国庆节 | 公历 10.1 ～ 10.3 | 暖红与浅金星点缓落（低透明不冲淡告警红） | 礼花星徽 · 暖金红光带 | 暖金星芒角饰 | 国庆快乐 / Happy National Day |
| 10 | `doubleNinth` | 重阳节 | 农历 九月初九 | 浅秋枫叶/菊金微瓣轻摇缓落 | 菊纹枫叶 · 浅秋琥珀光带 | 秋枫角饰 | 重阳安康 / Double Ninth Festival |
| 11 | `halloween` | 万圣节 | 公历 10.31 | 微紫/暖橙星尘轻闪缓飘（无恐怖元素） | 星月微南瓜 · 暗紫暖橙光带 | 星月暗纹角饰 | 万圣夜愉快 / Happy Halloween |
| 12 | `thanksgiving` | 感恩节 | 11 月第 4 个星期四 | 暖秋金叶与麦穗微粒缓飘 | 暖秋麦穗 · 暖棕琥珀光带 | 麦穗秋叶角饰 | 感恩同行 / Happy Thanksgiving |
| 13 | `christmas` | 圣诞节 | 公历 12.24 ～ 12.26 | 柔和六角雪花边缘缓落轻摆 | 冷杉雪星 · 冰蓝暖白光带 | 半透明冬季雪檐 | 圣诞快乐 / Merry Christmas |

> **双节重叠规则**：当农历中秋（八月十四～十六）与公历国庆（10.1～10.3）重叠时，**八月十五当日**优先展示中秋视觉、其余重叠日优先展示国庆视觉，且问候语自动采用「双节同庆 / Happy Mid-Autumn & National Day」。

### 2.2 农历与浮动节日自动判定（零依赖 + 跨浏览器兼容）

- **时区口径**：优先复用平台/用户展示时区（`displayTimezone`，默认 `Asia/Shanghai`），避免跨时区运维人员看到错位日期。
- **跨浏览器农历解析**：使用 `Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone }).formatToParts(date)`，解析器同时兼容不同引擎输出差异：
  - 月份兼容中文月名（`正月`～`腊月`）与阿拉伯数字（`1`～`12`）；
  - 闰月兼容 `闰` 与 `bis` 标记，命中闰月时不触发对应正月的传统节日。
- **除夕判定**：按「次日农历为正月初一」自动判定，天然适配大小月。
- **感恩节判定**：纯公历计算 11 月第 4 个星期四（`month === 11 && weekday === 4 && day >= 22 && day <= 28`）。
- **跨午夜自动收敛**：低频跨日检查（每小时及 `visibilitychange` 切回前台时重算日期），长期常开的值班大屏跨过零点自动入场/退场。
- **异常降级**：宿主环境不支持 `chinese` 日历时，农历节日安全跳过、公历节日正常生效，不抛错。

## 3. UI、交互与动效精细打磨规格（桌面 + 移动双端）

### 3.1 边缘轻飘动效层（`FestiveOverlay.vue`）

- **空间分布（防遮挡核心）**：
  - 视口横向分三区：左边缘 `0%–22%`（37.5% 粒子）、右边缘 `78%–100%`（37.5% 粒子）、中间主内容区 `22%–78%`（仅 25% 粒子且透明度额外乘以 `0.65`），保证中间高密表格、告警数字和审批卡片始终清晰锐利。
- **物理与节奏参数**：
  - 粒子上限：桌面端 `18–24`（清明减半至 `10`），移动端 `10–14`（清明 `6`）。
  - 帧率与缓动：节流至 `30fps`，基于真实 `deltaTime` 推进避免不同刷新率屏速度漂移；下落类带正弦微风水平摆动（振幅 `8–18px`）与缓慢自转，上浮类（元宵）带柔和呼吸透明度，星尘类（七夕/万圣）带低频闪烁。
  - 淡入淡出：入场 `600ms ease-out` 柔和淡入；用户关闭开关或进入维护态时 `300ms ease-in` 淡出后再销毁 `rAF`，绝不生硬闪断。
- **明暗双主题与对比度**：
  - 浅色主题粒子透明度 `0.14–0.22`，避免在浅灰背景上脏乱；深色主题透明度 `0.16–0.26`，呈现轻盈微光质感。
- **层级与零拦截**：
  - `position: fixed; inset: 0; pointer-events: none; user-select: none; aria-hidden="true"`；`z-index` 置于普通业务内容之上，但**严格低于** `el-dialog`、`el-drawer`、危险确认弹窗、下拉菜单与 Toast。

### 3.2 顶栏微徽标与主动彩蛋（`FestiveBadge.vue`）

- **布局与尺寸**：
  - 桌面端挂载于 `DefaultLayout.vue` 顶栏（不裁切或覆盖既有 `BatchMark` 品牌蚂蚁标识），移动端挂载于 `MobileAppBar.vue`；控件命中区满足 `24×24` CSS px 无障碍下限，内嵌 `16–18px` 精致线框 SVG，不增加顶栏高度。
  - **窄屏防碰撞**：桌面 `≤ 860px`（覆盖 820×900 半屏）及移动端标题拥挤时自动优雅隐藏，确保顶栏标题、搜索与通知 `99+` 徽标零碰撞。
- **悬停、聚焦与点击交互**：
  - 悬停/键盘聚焦：`scale(1.06)`（`200ms cubic-bezier(0.22, 1, 0.36, 1)`）+ 标准 `--button-focus-ring` 焦点环 + Tooltip 展示「节日名 · 问候语」。
  - **主动点击彩蛋**：
    - 非清明节日：在徽标坐标处向下方扇形轻散 `12–16` 颗对应节日粒子（抛物线初速度 + 空气阻力，`1.4s` 自然消隐，内置 `800ms` 节流防连点），同时展开轻量 Popover（节日名 + 问候 +「关闭节日氛围」快捷入口）。
    - **清明节 & `prefers-reduced-motion: reduce`**：不触发粒子爆发，点击仅平滑展开静态素雅祝福 Popover。

### 3.3 顶栏 1.5px 氛围细光带（`festive.css`）

- 通过 `html[data-festive="<id>"]` 驱动桌面/移动顶栏底部 `::after` 渲染 `1.5px` 宽幅低饱和渐隐细光带（两端透明、中段柔光），**零布局高度占用**，明暗双主题各自校准色值与透明度。

### 3.4 登录页专属仪式感（`LoginFestiveBackdrop.vue`）

- **背景柔光与暗纹**：登录页外层叠加低透明（`≤ 10%`）径向柔光与边缘极简矢量暗纹。
- **登录卡片顶部季节檐角**：仅在 `Login.vue` 登录卡片顶部边缘渲染 `16–20px` 高的半透明矢量角饰（与卡片圆角无缝贴合，`pointer-events: none`），如圣诞/元旦半透明雪檐、春节灯影、中秋桂枝月影、端午竹叶、感恩麦穗、清明素青柳丝；**绝不延伸到任何业务按钮或表格**。
- **温润问候语**：在登录卡片副标题区展示一行节日问候（如「圣诞快乐 · 批量调度平稳运行」），不影响表单输入框对比度、密码提示与键盘焦点顺序。

### 3.5 当年首次打开轻问候（`useFestivalAtmosphere.ts`）

- 每个节日仅在用户**当年首次进入工作台**（非登录页、非维护/离线页）时触发一次。
- **节奏打磨**：首屏挂载后延迟 `900ms` 柔和淡入（避开页面初始骨架切换），以轻量非阻断浮条/Toast 展示，停留 `3.2s` 自动消退（鼠标悬停暂停倒计时），提供「关闭节日氛围」单步快捷按钮。
- 持久化记录到 `batch-console:festive-greeted`（`{ year, festivalId }`），本机跨刷新不重复弹；用户点账户页「恢复默认偏好」时可一并重置。

### 3.6 管理员总开关与个人预览交互

- **平台设置（`/system/settings`，仅 `ROLE_ADMIN`）**：
  - 独立「全站节日氛围」卡片：开关控制 `enabled`、展示当前生效节日预览标签与上次修改人/时间，点击保存后实时失效后端 Redis 缓存并弹出明确操作结果提示。
- **账户页（桌面 `MyAccount.vue` / 移动 `MMyAccount.vue`「偏好与重置」卡片）**：
  - 「节日氛围特效」开关：默认开启，多标签页实时同步；当管理员关闭全站总开关时，该开关置灰并说明「平台管理员已关闭全站节日氛围」。
  - **13 节日临时预览选择器**（仅影响当前标签页内存态，不写持久化，退出或刷新即恢复真实日期）：全站开启时所有用户可体验，全站关闭时仅 `ROLE_ADMIN` 可预览。

## 4. 架构、后端全站总开关与文件规划

### 4.1 两级开关与运行态裁决（无闪烁）

| 管理员全站总开关（后端全局配置） | 个人本机开关（`batch-console:festive-atmosphere`） | 维护态 / 离线页 / 自动化测试 | 最终生效结果 | 账户页开关提示 |
| --- | --- | --- | --- | --- |
| `false`（管理员关闭） | 任意 | 任意 | **全站关闭**（含登录页、桌面端、移动端） | 置灰禁用，提示「平台管理员已关闭全站节日氛围」 |
| `true`（默认开启） | 任意 | **维护模式生效或处于 `/maintenance`、`/system/status`** | **自动静默暂停**（严肃故障/维护期不展示节日氛围与问候） | — |
| `true`（默认开启） | `true`（默认） | 正常（非自动化测试） | **生效**（接口确认后 600ms 柔和淡入，避免加载闪烁） | 正常开启，可一键关闭 |
| `true`（默认开启） | `false`（用户手动关） | 正常 | **当前浏览器关闭**（多标签实时同步） | 正常关闭，可随时重开 |
| 请求在途 / 离线降级 | 任意 | 正常 | **先静默不渲染**；若本机有上次缓存态则平滑衔接，失败不抛错不阻塞 | — |

> **预览权限边界**：URL 预览参数 `?festival=<id>` 仅在全站总开关为 `true` 时对普通用户生效；管理员关闭全站总开关后，仅 `ROLE_ADMIN`（或本地 `DEV` 模式）允许临时预览。

### 4.2 配对后端契约（`file-batch-system`）

- **独立全局配置（不混用租户级 `system_parameter`）**：`ConsoleSystemParameterService` 强绑定 `tenantGuard.resolveTenant(tenantId)` 属租户隔离表；全站总开关参照 `maintenance_state` 单例表模式，通过 Flyway 迁移建平台全局配置表（含 `enabled`、`updated_by`、`updated_at`、`version`），默认 `enabled = true`，并接入既有 `ConsoleQueryCacheService` Redis 缓存。
- **API 契约**：
  - `GET /api/console/system/festive-config`（`permitAll`，只读，纳入 `ConsoleSecurityConfiguration`、`ConsoleAuthenticationFilter`、`MaintenanceModeFilter` 白名单，走 Redis 缓存，返回 `{ enabled: boolean, updatedAt?: string, updatedBy?: string }`）。
  - `PUT /api/console/admin/system/festive-config`（仅 `ROLE_ADMIN`，校验权限、写操作审计日志、更新 DB 并主动失效 Redis 缓存）。
  - 同步更新 `../file-batch-system/docs/api/console-api.openapi.yaml`，前端执行 `npm run gen:api` 生成类型。

```mermaid
flowchart LR
  S["平台全局开关表 + Redis 缓存<br/>platform_festive_config"]:::store --> API["GET /system/festive-config<br/>PUT /admin/system/festive-config"]:::control
  API --> C["13 节日判定与两级开关裁决<br/>chineseFestivals + useFestivalAtmosphere"]:::control
  P["本机偏好与多标签同步<br/>storageKeys + safeStorage"]:::store --> C
  C --> O["边缘轻飘 + 彩蛋爆发层<br/>FestiveOverlay.vue"]:::entry
  C --> B["顶栏微徽标与 Popover<br/>FestiveBadge.vue"]:::entry
  C --> L["登录页光晕与卡片檐角<br/>LoginFestiveBackdrop.vue"]:::entry
  O --> APP["App.vue<br/>一处挂载覆盖全站"]:::lib
  B --> DL["DefaultLayout.vue<br/>桌面顶栏 + 1.5px 光带"]:::lib
  B --> ML["MobileAppBar.vue<br/>移动顶栏 + 1.5px 光带"]:::lib

  classDef entry fill:#6366f11f,stroke:#6366f1,stroke-width:1.5px
  classDef control fill:#0284c71f,stroke:#0284c7,stroke-width:1.5px
  classDef store fill:#7c3aed1f,stroke:#7c3aed,stroke-width:1.5px
  classDef lib fill:#64748b14,stroke:#64748b,stroke-width:1.2px
```

### 4.3 计划新增 / 修改文件

**后端（`../file-batch-system`）：**

| 路径 | 职责 | 变更性质 |
| --- | --- | --- |
| Flyway 迁移 + `PlatformFestiveConfigEntity` / Mapper / Service | 平台全局单例配置读写（默认 `enabled = true`）+ Redis 缓存与失效 + 审计 | 新增 |
| `batch-console-api/.../domain/ops/web/ConsoleFestiveConfigController.java` | `GET /api/console/system/festive-config`（`permitAll`）与 `PUT /api/console/admin/system/festive-config`（`ROLE_ADMIN`） | 新增 |
| `ConsoleSecurityConfiguration.java`、`ConsoleAuthenticationFilter.java`、`MaintenanceModeFilter.java` | 将 `GET /api/console/system/festive-config` 列入只读白名单 | 轻量修改 |
| `docs/api/console-api.openapi.yaml` | 补充前后端接口契约 | 轻量修改 |

**前端（`batch-console`）：**

| 路径 | 职责 | 变更性质 |
| --- | --- | --- |
| `src/types/api.generated.ts`、`src/api/system.festive.ts` | 重新生成 OpenAPI 类型并封装 `getFestiveConfig` / `updateFestiveConfig` | 生成 / 新增 |
| `src/utils/chineseFestivals.ts` | 13 节日注册表、跨浏览器农历/公历/感恩节/除夕/双节重叠判定、预览覆盖 | 新增 |
| `src/composables/useFestivalAtmosphere.ts` | 拉取全站总开关、合并个人本机开关、维护/离线熔断、跨午夜重算、首次轻问候与彩蛋事件 | 新增 |
| `src/components/common/FestiveOverlay.vue` | 全局单 `<canvas>` 边缘轻飘 + 徽标点击彩蛋爆发层（按需异步加载） | 新增 |
| `src/components/common/FestiveBadge.vue` | 顶栏 18px 线框 SVG 徽标、Tooltip、点击彩蛋与祝福 Popover | 新增 |
| `src/components/common/LoginFestiveBackdrop.vue` | 登录页柔光暗纹、卡片顶部季节檐角 SVG 与节日问候 | 新增 |
| `src/styles/festive.css` | `html[data-festive="..."]` 1.5px 细光带与明暗双主题语义 Token（零硬编码 `#hex` 违约） | 新增 |
| `src/constants/storageKeys.json`、`src/constants/personalization.ts`、`src/composables/usePersonalizationSync.ts` | 登记 `batch-console:festive-atmosphere` 与 `batch-console:festive-greeted`，接入重置与多标签同步 | 轻量修改 |
| `src/App.vue` | 挂载 `<FestiveOverlay />` 并同步 `html[data-festive]` | 轻量修改 |
| `src/layout/DefaultLayout.vue`、`src/layout-mobile/MobileAppBar.vue` | 双端顶栏挂载 `<FestiveBadge />` 与细光带挂钩 | 轻量修改 |
| `src/views/login/Login.vue` | 挂载 `<LoginFestiveBackdrop />` | 轻量修改 |
| `src/views/system/PlatformSettingsHub.vue` | 为 `ROLE_ADMIN` 提供「全站节日氛围总开关」卡片 | 轻量修改 |
| `src/views/system/MyAccount.vue`、`src/views-mobile/MMyAccount.vue` | 「偏好与重置」卡片增加个人开关与 13 节日临时预览选择器 | 轻量修改 |
| `src/locales/zh-CN.ts`、`src/locales/en-US.ts` | 新增 `festival.*` 13 个节日名称、问候语、彩蛋提示与两级开关双语词条 | 轻量修改 |

## 5. 规范、性能、无障碍与视觉回归守护

1. **层级与交互安全**：`FestiveOverlay` `z-index` 严格低于弹窗、抽屉、危险确认框与 Toast；`pointer-events: none` 零拦截。
2. **减少动态效果（强制）**：`prefers-reduced-motion: reduce` 下停止所有 Canvas 飘落与彩蛋爆发，仅保留静态徽标、顶栏细光带与静态祝福 Popover。
3. **性能与电量**：30fps 节流、`visibilitychange` 切后台停帧、卸载彻底清理监听；非节日按需懒加载，零日常开销。
4. **打印与视觉回归保护**：`@media print` 强制隐藏全部节日层；自动化环境（`navigator.webdriver === true`）或 `VITE_DISABLE_FESTIVE=1` 时默认静默关闭（专项 E2E 通过 `?festival=<id>` 显式开启），保护登录页等既有视觉回归基线全年 365 天零漂移。
5. **代码与样式红线**：CSS Token 全量合规（`check:css-tokens` 零违约）、零 emoji、中文解释性注释、`check:i18n` 双语零缺失。

## 6. 分批实施计划、验收与回退

1. **F0 · 后端全站总开关与 OpenAPI 契约**：`file-batch-system` 新增全局表迁移、`GET`/`PUT` 控制器、Redis 缓存与单测 + OpenAPI 更新，前端运行 `npm run gen:api`。
2. **F1 · 13 节日判定与两级偏好底座**：`chineseFestivals.ts`（含 2026–2030 全量 13 节日/除夕/闰月/双节重叠/跨引擎农历单测）+ `storageKeys.json` / `personalization.ts` / 多标签同步 + 管理员全站开关卡片。
3. **F2 · 全局动效与双端顶栏表现**：`FestiveOverlay.vue`、`FestiveBadge.vue`、`festive.css`（边缘轻飘 + 1.5px 光带 + 点击彩蛋），接入 `App.vue`、`DefaultLayout.vue`、`MobileAppBar.vue` 与双端账户页。
4. **F3 · 登录页仪式感与当年首次轻问候**：`LoginFestiveBackdrop.vue`（卡片顶部季节檐角 + 柔光问候）、首次轻问候与全套双语词条。
5. **F4 · 前后端联调验收**：后端单测 + 前端单测/组件测试 + `gen:api:check` / `lint:check` / `check:i18n` / `check:css-tokens` / `check:ui-antipatterns` / `check:ui-harness`；桌面 `1440×900` / `1280×720` / `820×900`（明暗双主题）与手机 `390×844` 逐一预览 13 个节日、全站总开关启停与打印预览。

### 回退办法

- **全站应急关闭（秒级）**：平台管理员在 `/system/settings` 关闭全站节日总开关，立即失效缓存并全站停用。
- **个人即时关闭**：用户在账户页「偏好与重置」或首次问候快捷入口一键关闭，多标签实时同步。
- **代码级回退**：前后端各自独立短期分支/PR 合入，必要时单次 revert 即可完整回退，零业务影响。

## 7. 方案决策记录

| 决策项 | 结论 |
| --- | --- |
| 节日清单 | **13 个节日（中英双语通用）**：元旦、春节、元宵、清明、劳动节、端午、七夕、中秋、国庆、重阳、万圣节、感恩节、圣诞节 |
| 表现与打磨 | **6 项克制体验**：边缘权重轻飘（30fps/明暗双主题/淡入淡出）+ 顶栏 18px 徽标 + 顶栏 1.5px 细光带 + 登录页柔光与卡片顶部季节檐角 + 当年首次轻问候（延迟 900ms/悬停暂停）+ 点击徽标单次彩蛋（清明禁用烟花）；明确不做业务按钮/表格积雪 |
| 覆盖端侧 | **桌面端 + 移动端双端同步启用**（移动端减半粒子并避让窄屏顶栏） |
| 开关层级 | **前后端联动**：管理员后端全站总开关（独立平台全局表 + Redis 缓存 + 审计）+ 本机个人开关（默认开启，多标签同步）+ 维护/离线态自动静默 |
| 实施授权 | **2026-12-24 用户确认实施，已完成 F0–F4 前后端落地与本地验证** |
