# 桌面端笔记本屏幕信息密度评估报告（2026-12-06）

- **日期**：2026-12-06
- **代码基线**：`main`（`62e075329` + 本轮桌面端视觉底座优化）
- **评估目标**：针对典型笔记本屏幕（`1366×768`、`1440×900`、MacBook 14" 逻辑 `1512×982`，扣除系统任务栏与浏览器顶栏后**有效可视高度约 `640px–780px`**），量化当前垂直空间浪费，提出不拥挤、少滚动的信息密度优化方案。
- **状态**：已于 2026-12-06 实施方案 1（`@media (max-height: 900px)` 笔记本自适应紧凑 token、表格/描述表/卡片头行高收紧、`PageHeader` 笔记本单行并排标题与副标题）及方案 2 核心项（`ProTable` 仅列设置紧凑工具条、`WorkflowRunDetail` 4 列概览与 `JobDefinitionDetail` 3 列配置网格）。

---

## 一、核心诊断：笔记本首屏垂向像素账

按当前共享样式权威源（`src/styles/tokens-handoff.css`、`src/layout/DefaultLayout.vue`、`src/components/common/PageHeader.vue`、`src/components/table/ProTable.vue`、`src/styles/element-override.css`）实测，一个标准列表页在 `720px` 有效可视高度下的固定垂向消耗如下：

| 垂向层 | 当前代码值 | 预估高度 | 问题评估 |
| --- | --- | --- | --- |
| 顶栏壳层 (`DefaultLayout`) | 顶栏 + 分隔线 | ~`52px` | 合理 |
| 主内容区上下留白 | `--page-scroll-edge-top: 22px` + 底部 `32px` | `54px` | 笔记本高度紧张时偏浪费 |
| 页头 (`PageHeader`) | H1 `26px` + 上距 `10px` + 副标题 `21px` + `6px` 间距 | `65px–72px` | **浪费点 1**：长静态描述文案常驻占行；标题 `26px` 在笔记本偏高 |
| `SectionCard` 上下内边距 | `--card-inner-padding: 20px`（上下共 `40px`） | `40px` / 卡 | **浪费点 2**：多卡页面（详情/工作台）仅卡片内边距即可吃掉 `80px–120px` |
| 筛选区 (`ListPageQueryBar`) | 单行 `44px` / 双行 `88px` + 间距 `12px` | `56px–100px` | 多筛选页面折行后极占高度 |
| 表格工具行 (`.pro-table__toolbar`) | 单独一行放「列设置」+ `margin-bottom: 10px` | `38px` | **浪费点 3**：只有一个「列设置」按钮时也独占整行 |
| 表头 + 分页条 | 表头 ~`40px` + 分页 ~`44px` | `84px` | 可适度收紧至 `~68px` |
| **固定非数据开销合计** | — | **`389px–440px`** | **吞掉 55%–62% 的笔记本首屏高度** |
| **剩余表格数据可视高度** | `720px - 415px` | **仅约 `305px`** | — |
| **首屏可见数据行数** | `.console-table td` 上下 `11px` → 单行 `~44px` | **仅 6–7 行** | 默认每页 15 条需滚动 2–3 屏才能扫完 |

### 四类最容易“滚动很累”的页面形态
1. **高频列表页**（`JobInstanceList`、`WorkflowRunList`、`JobDefinitionList`、`AlertList`、`FileList`、`ApprovalList`）：顶栏 + 页头 + 副标题 + 双行筛选 + 独立列设置行 + 宽松行高，导致首屏只能看到 5–7 行。
2. **多卡片纵向堆叠详情页**（`JobInstanceDetail`、`WorkflowRunDetail`、`JobDefinitionDetail`）：顶部操作栏 + 概览描述表（`el-descriptions` 每行 `padding: 10px 14px`）+ 步骤/分片/JSON 多张 `SectionCard` 纵向平铺，动辄 3 屏以上。
3. **重型运维工作台**（`BatchDayReplay`、`SchedulerSnapshot`、`OpsDiagnostic`、`QueueConfig`、`WorkerManagement`）：顶部提示条 + 指标卡 + 多张独立裸表纵向排列，没有把次要区域收进页签或左右分栏。
4. **表单抽屉与配置页**（`el-form` 纵向单列长表单）：宽屏/笔记本横向空间充裕（1280–1512px），但短字段（状态、数值、开关、日期）仍逐个独占一整行，造成无谓的纵向滚动。

---

## 二、优化方案建议（3 档可选，推荐组合）

### 方案 1：笔记本高度自适应紧凑档（`@media (max-height: 900px)`，零心智负担，**推荐首选**）
在 `tokens-handoff.css` 与 `element-override.css` 中新增针对笔记本视口高度（`max-height: 900px`）的自适应紧凑 token，大屏（`1080p/2K/4K`）保持宽松呼吸感，笔记本自动进入高信息密度模式：
- `--page-scroll-edge-top`：`22px` → `12px`，底部 `32px` → `16px`（省 `26px`）
- `--card-inner-padding`：`20px` → `14px`（每张卡省 `12px`，多卡页省 `24px–36px`）
- `--page-section-gap` / `--page-block-gap`：`12px` → `8px`（省 `8px–16px`）
- `PageHeader`：笔记本高度下标题 `26px` → `20px`，副标题收为标题右侧轻灰单行或悬浮 `?` 提示（省 `26px–32px`）
- `.console-table` 单元格 padding：`11px 0` → `7px 0`（单行由 `44px` 降至 `36px`，同等高度多展示 **25%–30%** 行数）
- `.el-descriptions` 单元格 padding：`10px 14px` → `7px 12px`（详情页 12 项元信息省 `36px+`）

> **预期收益**：仅靠方案 1 的全局 CSS 调优，笔记本 `720px` 视口下固定开销可从 `~415px` 压降至 `~290px`，列表首屏可视行数从 **6–7 行直接提升至 11–12 行**（几乎翻倍，15 条默认分页基本一屏尽览）。

### 方案 2：结构级垂向减法（消除“空占一整行”的布局浪费，**推荐与方案 1 组合**）
1. **合并「列设置」按钮进筛选栏最右侧**：`ProTable` 当没有左侧批量条/实时条、仅有「列设置」时，不再单独渲染占 `38px` 的 `.pro-table__toolbar` 整行，直接并入筛选栏右端或表头工具区（直接再省 `38px`，多看 1 整行数据）。
2. **列表页表格锁高视口滚动（`autoFillHeight` 默认覆盖高频列表）**：让筛选栏 + 页头固定、仅表格内部滚动，分页条始终贴底可见，用户不再需要把整页滚到底部才能点“下一页”。
3. **详情页与重型工作台改“横向分栏 / 页签化”**：
   - `el-descriptions` 在 `>= 1200px` 宽屏下由 2 列升级为 **3 列紧凑网格**，把原本 6 行的元信息压成 4 行，首屏立刻露出下方步骤/日志/表格；
   - 长表单（`FormDrawer` / 配置页）将成对的短字段（如超时/重试、开始/结束日期、启用开关）改为 **2 列并排网格**，减少 40% 抽屉滚动。

### 方案 3：顶栏增加用户可控「密度切换（舒适 / 紧凑）」
在顶栏外观/偏好区提供「舒适 / 紧凑」一键切换（持久化到 `localStorage`），满足同时使用大屏外接显示器与笔记本的用户偏好。

---

## 三、建议实施优先级

1. **第一批（投入最小、全站立竿见影）**：**方案 1（笔记本高度自适应紧凑 token + 表格/描述表行高优化）+ 方案 2.1（消除独立列设置空行）** —— 改动集中在 4–5 个共享文件，全站 100+ 页面瞬间受益，笔记本首屏可视信息量提升 **60%–80%**。
2. **第二批（重点页面减滚动）**：**方案 2.2 + 2.3** —— 对最容易滚动的 6 个高频详情/工作台页（`JobInstanceDetail`、`WorkflowRunDetail`、`JobDefinitionDetail`、`BatchDayReplay`、`OpsSummary`、`WorkerManagement`）做 3 列元信息网格与页签/分栏收敛。
3. **第三批（按需可选）**：**方案 3（顶栏密度切换开关）**。
