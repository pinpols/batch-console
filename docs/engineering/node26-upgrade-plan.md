# batch-console 构建环境升级至 Node 26 LTS

2026-12-30 · 本地基线 `8b2aee4f`，实施分支基于最新 `origin/main`（`234f948d`）。FE1 已合入 main（PR #604，merge `0d937f6e`），FE2 本地配对验证通过；FE3 已实施（Vite `8.4.6`、Vitest `5.1.2`、`@vitest/coverage-v8 5.1.2`），待双仓 PR 连续合入、远端 CI/E2E 与回滚演练验收。双仓待办 FE-NODE-1230，配对方案位于 batch-platform 的 `docs/plans/node26-upgrade-plan-2026-12-30.md`。

**目标**：保留单一前端构建版本，和后端工具使用同一精确补丁。当前 [运行时规范](./runtime-versions.md) 仍生效。Node 26 已列为 [LTS](https://nodejs.org/en/about/previous-releases)，候选 26.15.1 须有可验证的官方镜像和目标架构摘要才能采用。运行容器继续使用 Nginx。

## 实施顺序

1. **FE0 · 建立对照**。在干净检出使用 24.21.0 和现有锁文件，记录 Node/npm、构建用时、主包与懒加载包体积、测试结果及上次可回退镜像摘要。核对根目录和 e2e 的依赖入口。锁定 Vue 3.5.44、TypeScript 6.0.3、Vite 8.4.4 和 Vitest 5.0.4 作为本次对照，避免同时迁移框架。
2. **FE1 · 候选分支**。同步 `.node-version`、`.nvmrc`、`package.json` 的 `engines.node` 为 26 主线（两个文件填完整版本，engines 用 `^26`），保留 `.npmrc` 的 `engine-strict=true`。更新 `@types/node` 到 26，审阅锁文件最小差异。验证 `check:i18n`、`build` 对 `--experimental-strip-types` 的调用。Dockerfile builder 使用同补丁的 Alpine 标签与实际多架构 SHA-256，禁止沿用旧摘要。检查 pr-gate、frontend-ci、full-ci-gate、staging-gate、缓存键和后端配对构建。
3. **FE2 · 联验与切换**。后端 BE2 同步更新硬编码 24 的运行时校验脚本。用相邻双仓候选检出执行后端守卫，故意错开补丁应失败。两个 PR 都通过后在同一窗口合入，主干组合复验前暂停发布。同步中英文 README、运行时规范、[CI 依赖治理](./ci-dependency-governance.md)和配对兼容约束。保留 24 的回退环境，不增设长期双版本构建。
4. **FE3 · 后续独立更新**。单独评估 Vite 8.4 补丁与 Vitest 5.x，保留 VitePress 的嵌套依赖验证。先检查类型工具、Vue 插件和文档构建兼容性，再决定 TypeScript 7。此批不影响 FE2 放行。

## 验收清单

- [ ] 在 FE0 与 FE1 各执行一次下列命令。只读审阅依赖审计差异，不强制修复锁文件。候选在 24 上运行安装应按 engines 拒绝。
- [ ] 在相同后端 OpenAPI 版本下生成检查无差异。CI 构建目标架构镜像，Trivy、制品兼容性及现有体积预算全部通过。检查实际构建日志使用的 Node 补丁。
- [ ] 联调环境执行 `npm run test:e2e`。用授权测试账号验证登录、租户切换、批次列表到详情再返回、会话过期和一次文件上传回执。桌面 1440×900 与窄屏 390×844 分别检查筛选状态、懒加载路由和中英文文案。记录真实服务、模拟接口、模拟视口与真机范围。
- [ ] 隔离环境验证旧页面打开期间部署新静态资源并回退，检查动态导入、PWA 缓存刷新及 API 路由。不得用更新截图或提高包体预算消除失败。

```sh
npm ci
npm run check:i18n
npm run gen:api:check
npm run verify:local
npm run build
npm run size
npm run docs:build
```

**回滚**。任何关键路径、镜像扫描、双仓版本或预算检查失败即停发。已部署时优先恢复上次验证的 Nginx 镜像及配套静态资源，核对缓存和路由。两仓同步回退版本文件、engines、类型、锁文件、builder 摘要、守卫和 CI，使用 24.21.0 重跑 FE0。记录两仓 SHA、镜像摘要、测试链接、未测环境和回退结果。


## 2026-12-30 FE3 实施与验证记录

- **依赖升级**：`vite` `8.3.8`（锁文件 `8.4.4`）→ `8.4.6`，`vitest` `5.0.4` → `5.1.2`，`@vitest/coverage-v8` `5.0.4` → `5.1.2`；保持 Vue `3.5.44`、TypeScript `6.0.3`、`@vitejs/plugin-vue 6.0.10`、`vue-tsc 3.3.13` 与 VitePress `1.6.4`（其嵌套 `vite 6.4.6` 独立保留）。本轮不切 TypeScript 7。
- **验证**：Node `26.15.1` 下 `npm ci --ignore-scripts`、`npm run verify:local` 全部门禁通过（596 个测试文件 / 3266 项测试通过），`npm run build`、`npm run size` 与 `npm run docs:build` 通过；主包 gzip `43696`（FE0 `43678`）、`vendor-element-plus` `296360`（FE0 `296372`）、`vendor-vue` `29440` 保持不变，预算门禁通过。SBOM 与第三方许可证快照已同步刷新。
- **未测边界**：远端 CI、Docker 构建/Trivy、真实 E2E 与旧资源回滚演练仍待执行；FE3 与双仓 Node 26 改动需按配对方案连续合入复验。