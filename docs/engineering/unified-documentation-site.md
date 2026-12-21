# 统一文档站

## 访问入口

| 环境     | 控制台                   | 文档                          |
| -------- | ------------------------ | ----------------------------- |
| 本地开发 | `http://localhost:5173/` | `http://localhost:5173/docs/` |
| 生产     | 同一域名的 `/`           | 同一域名的 `/docs/`           |

内部站首页和顶部“架构图”入口提供按主题浏览架构图的入口；主题页顶部的目录可跳转到对应图，每图可回到后端原文章节。图示包含典型状态、条件性配置及规划，需结合原文边界阅读。

同一域名下有两份 VitePress 产物，各自生成资源、页面清单和搜索索引。本地 Vite dev 与 preview 在控制台同一端口直接提供已构建的文档；生产由控制台 Nginx 提供静态产物。

## 内容来源与路径

| 权威源             | 站内路径          | 维护归属                   |
| ------------------ | ----------------- | -------------------------- |
| 本仓 `docs/user-guide/` | `/docs/frontend/user-guide/` | 产品使用指南 |
| 本仓 `docs/` | `/docs/internal/frontend/` | 前端工程及指南副本 |
| 配对后端仓 `docs/` | `/docs/internal/backend/`  | 后端仓库                   |
| 构建期生成的首页   | `/docs/`          | `scripts/docs-prepare.mjs` |

构建脚本只读复制两仓文档到被 Git 忽略的 `tools/docs-bridge/frontend/content/`。架构图导览在构建时从复制的后端 Markdown 提取 Mermaid 图，按主题生成页面；它是发布视图，不能手工维护，源文缺失或无图时构建失败。后端源仓不写入软链或索引，生成目录不可手工维护。两仓的 `README.md` 在内部站分别对应 `/docs/internal/frontend/` 和 `/docs/internal/backend/`。旧 `/fe-docs/*` 返回 `410 Gone`，未加 `backend/` 前缀的后端页面路径返回 `404`；均不设兼容入口。

架构图导览使用本次纳入发布的七份后端架构及运维文档，保留原文章节入口。生成页面只将标题加入搜索索引，正文与原文仍可访问，权限沿用内部站的平台角色限制。

超长历史证据按 `scripts/docs-prepare.mjs` 中的显式清单分卷发布：只改生成副本，权威源不删减或改名。每卷保留完整 Markdown 块、原始行范围和原章节锚点，目录记录原文 SHA-256；生成的 `.publication-manifest.json` 可用于复核完整性。不可安全拆开的超大块、HTML 容器或引用式链接使构建失败，不截断正文。`*.part-NNN` 是生成发布名，不是源文档的日期或生命周期后缀。

原路径保留目录；旧章节锚点由受信任主题读取页面导航元数据，跳到同目录、同基名分卷，保留查询参数和锚点。Markdown HTML 仍禁用，正文不得注入跳转脚本。分卷内章节链接经原目录定位正确卷，前后卷和相对资料链接保持可用。

指向仓库源码、脚本、e2e 或被 `.docsignore` 排除资料且未发布到站点的相对链接，构建时按来源仓库改写为对应 GitHub blob/tree 链接；已发布的文档与静态资源继续使用站内相对链接，避免内部站出现死链。

两仓分别通过 `docs/.docsignore` 管理不进入发布站的仓库内资料。规则是一行一个、相对各自 `docs/` 的文件或目录前缀；支持空行和 `#` 注释，不支持通配符、绝对路径或 `..`。构建器始终额外排除 `.DS_Store`、`node_modules`、`.git`、`.vitepress`、`.docsignore` 和符号链接。已被替代且无现行依赖的历史页、技术试验、测试数据、规模统计和一次性验证证据继续保留在 Git 中，但不进入 VitePress 页面与搜索索引；现行设计、治理和可追溯证据继续发布，避免产生不可用的站内链接。

## 构建与运行

两仓默认同级放置。`FRONTEND_DOCS_ROOT` 默认是本仓 `docs/`，`BACKEND_DOCS_ROOT` 默认是同级后端仓的 `docs/`；两者都可覆盖为其他文档源目录。相对路径从前端仓库根目录解析。缺少任一权威源时构建失败，不发布不完整站点。

```bash
npm run dev:all                # 构建前后端文档后启动控制台
# 或先 npm run build，再执行 npm run preview 预览控制台与同源文档
```

自定义来源示例：

```bash
FRONTEND_DOCS_ROOT=/workspace/console-docs BACKEND_DOCS_ROOT=/workspace/backend-docs npm run docs:build
```

自定义来源目录可以不提供 `.docsignore`，此时只应用内置技术目录排除。CI 与生产构建使用仓库内已提交规则，禁止在机器上维护另一份隐式排除清单。

`npm run dev:all` 与 `make dev-stack` 会先构建文档，再在控制台同端口提供 `/docs/`，不占用独立文档端口。普通 `npm run dev` 使用已有文档构建产物；缺少产物时启动日志会提示运行 `npm run docs:build`，访问 `/docs/` 返回 503。文档源变化后需重新构建；前端 Vite 热更新不负责重建 VitePress 产物。`npm run preview` 启动前会构建最新双仓文档，缺少文档源时明确失败；`npm run build` 本身不依赖后端文档。CI 直接运行 `npx vite preview` 时不会自动构建文档。`npm run docs:serve` 仅作为单独排查文档的可选入口，默认监听 5174。

CI 的文档任务检出配对后端仓并运行 `docs:build`；Docker 构建通过 `backend-docs` BuildKit context 注入同一权威源。构建先执行 `test:docs-publication`，再准备、编译并检查体积。`docs:size` 对普通 JS chunk 设置 raw 850 KB / gzip 220 KB 预算；搜索索引设置 raw 4.5 MB / gzip 1.23 MB 预算。索引 gzip 预算包含少量跨构建环境余量，以覆盖 VitePress 并发索引的序列化差异；raw 上限不变。后端历史变更日志、带日期的后端设计稿、ADR 和工程标准只将一至三级标题纳入搜索索引，页面正文仍完整发布；无日期的当前设计、API、产品指南与运维文档保留全文搜索。

发布算法、主题导航或构建输入变更后，除完整构建外，应在新构建的预览中实际验证旧锚点、末卷和前后卷／目录导航。已有预览服务可能缓存构建前的文件；只重启本任务拥有的预览实例后复验，不将旧页面当作新构建结果。

## 导航分组

公开站与内部站共用 `scripts/lib/docs-nav.mjs` 中的导航数据：

- **使用指南**：快速入门、角色与权限、作业与工作流、运行与审批、文件与配置、监控与排障、AI 助手、常见问题；侧栏补齐角色页面矩阵、运维工具并保留平台治理。
- **平台内部文档**：系统架构、前端工程、后端工程、API 与 SDK、部署与运维、AI 架构与治理、安全与审计、测试与验收 8 个分组。内部站直接渲染完整分组；公开站不内嵌内部路径，平台角色通过角色探测后加载受保护的 `/docs/internal/internal-nav.json` 渲染同一分组，租户角色或探测失败不显示入口。
- **AI 文档三分**：公开站「AI 助手使用指南」面向所有已登录用户；内部站「AI 运维与治理」「AI 技术架构」面向平台角色，分别位于 `/docs/internal/backend/runbook/ai-ops-governance` 与 `/docs/internal/backend/design/ai-assistant-architecture`。

## 权限边界

生产 Nginx 通过 `auth_request` 将原始 URI 传给 `/api/console/auth/check`。后端 `ConsoleAuthController.check` 调用 `DocsAccessPolicy`。四类已登录角色均可读产品指南。内部站 `/docs/internal/` 的页面、资源、搜索索引与 `internal-nav.json` 仅平台管理员与平台审计员可读，两类租户角色应收到 403。公开站「平台内部文档」入口在浏览器挂载后以 `X-Original-URI: /docs/internal/` 探测 `/api/console/auth/check`，仅 204 时加载内部导航清单；公开构建产物不包含内部文档页面路径与导航清单内容。本地控制台 Vite 对旧入口 `/docs/docs/internal/` 返回 302，转到 `/docs/internal/`。本地 Vite 和独立预览未执行生产鉴权，不能用于角色验收。

AI 使用指南可供所有已登录角色阅读。实际使用助手需要服务启用并下发 `AI_ASSISTANT_USE`，该能力不授予内部站访问权。AI 实现、运维手册和治理细节归内部站。AI 知识库同样按分类执行权限：`ai-knowledge/*.md` 通过 front matter `category` 区分 `usage-guide`（所有获授权 AI 用户）与 `ops-governance` / `technical-architecture`（仅平台角色），缺失或未知分类 fail-closed；检索与单篇文档读取均按当前主体平台角色过滤。

跨站导航使用带 `target="_self"` 的绝对路径链接，使浏览器完整加载另一份产物。构建后分别检查两站链接。联验时从产品指南由平台角色打开「平台内部文档」，复核最终路径、内部首页、8 分组与架构图；再用两类租户会话核对入口隐藏及直接访问内部站 403、平台级 AI 知识文档读取拒绝。
