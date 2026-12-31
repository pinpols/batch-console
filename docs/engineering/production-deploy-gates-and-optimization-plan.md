# 前端生产部署门禁与运行时优化方案

2026-12-31 · FE-REL-1231 · 仓内核心实现与门禁已随 PR `#614`（`main@126d3100`）落地（P1-1 容器冒烟脚本与 `full-ci-gate.yml` 接入、P1-3 Nginx 协议透传/SSE 隔离/`=404`、P1-4 `docker-compose.deploy.yml` 只读根文件系统与最小权限加固、P2-1 `gzip_static` 预压缩、P2-2 Provenance/SBOM 与固定 `SOURCE_DATE_EPOCH`、P2-3 安全头+`/version.json`+`/sw.js` 缓存红线校验；待真实容器构建冒烟、Staging 同 Digest 晋级演练与剩余 P1-2/P2-4 收口）。基线为前端 `origin/main` `126d3100` 与配对后端 `origin/main` `82c33c315`（[生产发布解耦方案 BE-REL-1231](https://github.com/pinpols/batch-platform/blob/main/docs/plans/release-decoupling-remediation-plan-2026-12-31.md) 与 [Staging 环境建设与 CD 闭环实施方案 STG-01–06](https://github.com/pinpols/batch-platform/blob/main/docs/plans/staging-compose-cd-plan-2026-12-31.md)）。关联权威入口：[Docker / Nginx 部署](../deploy/docker-nginx.md)、[前端发布晋级](../runbook/release-promotion.md)、[Compose CD 路线图](../runbook/compose-cd-roadmap.md)、[回滚手册](../runbook/rollback.md)、[上线准入清单](../runbook/go-live-readiness-checklist.md)、[CI 运行手册](../runbook/ci.md)。

---

## 一、现状核查总结

对照当前前端 [`Dockerfile`](../../Dockerfile)、[`docker-compose.yml`](../../docker-compose.yml)、[`docker-compose.deploy.yml`](../../docker-compose.deploy.yml)、[`nginx/nginx.conf`](../../nginx/nginx.conf)、[`nginx/default.conf.template`](../../nginx/default.conf.template)、[`nginx/snippets/api-proxy.conf`](../../nginx/snippets/api-proxy.conf)、[`nginx/snippets/security-headers.conf`](../../nginx/snippets/security-headers.conf) 及 [`.github/workflows/full-ci-gate.yml`](../../.github/workflows/full-ci-gate.yml)、[`.github/workflows/build-image.yml`](../../.github/workflows/build-image.yml)、[`.github/workflows/staging-gate.yml`](../../.github/workflows/staging-gate.yml) 的核查事实如下：

- **已有基础**：
  - 多阶段构建固定 Node `26.15.1` 与 Nginx `1.30.7` Alpine 不可变 `@sha256` 摘要；运行态以非 root 固定用户 `batch:batch`（`10001:10001`）启动；
  - `origin/main` 已补齐 OCI 镜像元数据标签、Compose `io.github.pinpols.batch.*` 标签与 `scripts/check-container-governance.mjs` 静态守卫；
  - CI 已覆盖 `hadolint`、Trivy CRITICAL 阻断、[`scripts/check-release-compatibility.mjs`](../../scripts/check-release-compatibility.mjs) 制品与缓存策略核对、[`scripts/check-security-headers.mjs`](../../scripts/check-security-headers.mjs) 安全响应头检查、真实 Staging Playwright/Lighthouse 验收以及 `imagetools create` 同 commit 镜像晋级；
  - 配对后端 `compose-release.sh` 已支持将控制面与前端拆波次滚动（`console-api` 健康后再切换 `frontend`）并通过 Release Manifest 锁定前端 `@sha256:` 摘要。
- **剩余缺口**：
  - 镜像构建后缺少真实容器运行态冒烟门禁；
  - `main` 镜像直推与 `v*` 晋级、Sentry sourcemap 上传存在门禁前置与构建一致性缝隙；
  - Nginx 反代在 TLS 前置终止协议透传、SSE 长超时隔离与关键入口 `=404` 保护方面存在生产隐患；
  - `docker-compose.deploy.yml` 缺少只读根文件系统、最小 Linux Capability 与资源限制约束；
  - 静态资源预压缩、SLSA Provenance/SBOM Attestation 与安全头/缓存红线联动仍可加强。

---

## 二、P1 生产部署门禁缺口与整改方案

### P1-1：补齐 Docker 镜像真实容器运行态冒烟门禁

- **当前位置**：[`.github/workflows/full-ci-gate.yml`](../../.github/workflows/full-ci-gate.yml)（`docker-and-scan`）与 [`.github/workflows/build-image.yml`](../../.github/workflows/build-image.yml)（`build`）。
- **风险**：CI 仅做 `docker build` 与 Trivy 静态扫描即推送 GHCR，未实际 `docker run` 检验 `envsubst` 模板渲染、`uid=10001` 写权限、响应头和配置缺失阻断；一旦模板或权限回归，坏镜像会流入 GHCR 直至 Staging 才暴露。
- **改造内容**：
  1. 在 `docker-and-scan` 及推送前增加约 15 秒的容器冒烟脚本（正例 + 反例）：
     - **正例**：传入 `BACKEND_UPSTREAM_HOST=127.0.0.1:18080` 启动目标镜像，核验：
       - 容器内 Nginx 进程以 `uid=10001` / `gid=10001` 运行；
       - `/healthz` 返回 `200`、`/version.json` 返回 `200` 且 `gitSha` 等于构建 SHA；
       - 运行 `node scripts/check-security-headers.mjs` 校验真实容器响应头；
       - `/index.html` 与 `/version.json` 含 `no-store`，缺失的 `/assets/nonexistent.js` 与 `/icons/nonexistent.png` 返回 `404`（不误回退 `200 text/html`）。
     - **反例**：不传 `BACKEND_UPSTREAM_HOST` 启动镜像必须在短超时内非零退出（fail-closed）。

### P1-2：收口镜像推送前置门禁、同 Digest 晋级与 Sourcemap 一致性

- **当前位置**：[`.github/workflows/build-image.yml`](../../.github/workflows/build-image.yml) 与 [`.github/workflows/staging-gate.yml`](../../.github/workflows/staging-gate.yml)。
- **风险**：
  1. `build-image.yml` 在 `push: main` 时直接多架构 `push: true`（含 `latest`），未受 Trivy CRITICAL 与 `check:release-compat` 门禁前置阻断；
  2. `release-acceptance` 查询 `staging-gate.yml` 仅取首个已完成记录且 `staging-gate.yml` 只比对 `/version.json` 的 `gitSha`，未绑定同一不可变镜像 digest；
  3. `release-sourcemaps` 在 `v*` 发布时重新执行 `npm run build:fast`，与原推送镜像为两次独立构建，若构建时间戳或注入的 debugId 漂移，Sentry 可能无法精确反解线上堆栈。
- **改造内容**：
  1. **推送前拦截**：`build-image.yml` 在 `push: main` 推送 GHCR 前先执行 `check:release-compat` 与本机单架构构建 + 容器冒烟 + Trivy CRITICAL 扫描（或先推临时 digest 后校验再打 `sha-*` / `latest`），阻断带病镜像污染 `latest`；
  2. **同 Digest 晋级证据**：`staging-gate.yml` 输出并校验目标环境部署记录或 Manifest 中的不可变镜像摘要，`release-acceptance` 按 `createdAt` 严格校验**最新已完成** `staging-gate` 为 `success` 且匹配目标 `sha-<commit>` 镜像摘要；
  3. **Sourcemap 同源构建**：将 `SOURCE_DATE_EPOCH` 固定为目标提交的 `git log -1 --format=%ct`，或在启用 Sentry 时由单次构建同时产出镜像（不含 `.map`）与私有 sourcemap artifact，消除二次构建失配。

### P1-3：修复 Nginx 协议透传、SSE 长超时隔离与关键入口 `=404` 保护

- **当前位置**：[`nginx/default.conf.template`](../../nginx/default.conf.template)、[`nginx/snippets/api-proxy.conf`](../../nginx/snippets/api-proxy.conf)。
- **风险**：
  1. `api-proxy.conf` 固定 `proxy_set_header X-Forwarded-Proto $scheme;`，当容器前存在 TLS 终止反代（Ingress / ALB / 边缘 Nginx）时，容器内 `$scheme` 为 `http`，会覆盖外层 `https` 并导致后端 OIDC 授权回调 URL 生成错误；
  2. `api-proxy.conf` 对全部 `/api/` 统一开启 `proxy_buffering off` 与 `proxy_read_timeout 3600s`（原为 SSE 设计），普通 REST 接口在慢客户端或上游异常挂起时会长时间占用后端连接；
  3. `/sw.js`、`/push-handler.js`、`/app-bootstrap.js` 落入通用 `location /` SPA fallback，若构建漏产会被回退为 `200 text/html` 造成浏览器静默异常，且 `/sw.js` 缺少独立的 `no-cache, no-store, must-revalidate` 声明。
- **改造内容**：
  1. 在 `default.conf.template` 定义 `map $http_x_forwarded_proto $proxy_x_forwarded_proto { default $http_x_forwarded_proto; '' $scheme; }` 并在 `api-proxy.conf` 与 `/__auth_check` 中改用 `$proxy_x_forwarded_proto`（配合可信反代边界文档）；
  2. 拆分代理配置片段：SSE 路径（`/api/console/ops/summary/events` 及流式 AI 对话端点）保留 `proxy_buffering off; proxy_read_timeout 3600s;`，常规 `/api/` 使用明确超时（如 `proxy_connect_timeout 5s; proxy_read_timeout 60s; proxy_send_timeout 60s;`），大文件上传/导出路径按需单独放宽；
  3. 为 `/sw.js`、`/push-handler.js`、`/app-bootstrap.js` 增加精确 `location =` 块，显式引入 `security-headers.conf`、设置 `Cache-Control "no-cache, no-store, must-revalidate"` 与 `try_files $uri =404`，同步扩充 `scripts/check-release-compatibility.mjs` 与 `npm run test:nginx-routing` 正反例。

### P1-4：加固 `docker-compose.deploy.yml` 容器安全边界与不可变 Digest 门禁

- **当前位置**：[`docker-compose.deploy.yml`](../../docker-compose.deploy.yml) 与 `scripts/check-container-governance.mjs`（`origin/main`）。
- **风险**：生产部署 overlay 尚未声明只读根文件系统、最小权限能力集、临时可写挂载与资源上限；脱离后端 `compose-release.sh` 单独使用时，仍只按可变 `IMAGE_TAG` 拉取镜像。
- **改造内容**：
  1. 在 `docker-compose.deploy.yml` 为 `frontend` 服务补充：
     - `read_only: true`；
     - `tmpfs: [/tmp, /var/cache/nginx, /etc/nginx/conf.d]`（确保非 root `10001` 仅能写运行期必需临时目录）；
     - `cap_drop: [ALL]` 与 `security_opt: [no-new-privileges:true]`；
     - 生产默认资源上限（如 `mem_limit` / `pids_limit`，支持环境变量覆写）；
     - 兼容按不可变 `@sha256:` 镜像引用（`IMAGE_REF` / `IMAGE_DIGEST`）拉取。
  2. 在 `scripts/check-container-governance.mjs` 增加对 `docker-compose.deploy.yml` 上述安全字段的静态断言与正反例单测，防止后续回归。

---

## 三、P2 性能与发布运维优化方案

### P2-1：静态资源构建期预压缩（`gzip_static` / 可选 Brotli）

- **现状**：[`nginx/nginx.conf`](../../nginx/nginx.conf) 仅开启运行期动态 `gzip on`，对大体积 vendor chunk（如 `vendor-element-plus`、`vendor-echarts`）每次请求均消耗 Nginx CPU 实时压缩。
- **优化**：在构建阶段生成预压缩 `.gz`（可选 `.br`），Nginx 开启 `gzip_static on` 优先直出静态压缩产物，降低运行期 CPU 开销并进一步缩减传输体积。

### P2-2：开启镜像 SLSA Provenance 与 SBOM Attestation

- **现状**：[`build-image.yml`](../../.github/workflows/build-image.yml) 的 `docker/build-push-action` 尚未声明 `provenance: mode=max` 与 `sbom: true`，也未把 `check:release-compat --out` 生成的制品清单归档给发布流水线。
- **优化**：为 GHCR 多架构推送开启 `provenance: mode=max`、`sbom: true`，并在构建作业上传 `release-compat.json` 清单（含 `version`、`gitSha`、`htmlSha256`、`swSha256`），与配对后端 Stage 0 制品溯源对齐。

### P2-3：扩展 `check-security-headers.mjs` 统一覆盖发布缓存红线

- **现状**：[`scripts/check-security-headers.mjs`](../../scripts/check-security-headers.mjs) 当前仅探测 `/`、`/login`、`/healthz`。
- **优化**：追加探测 `/version.json`（校验 `200`、合法 JSON 且 `Cache-Control` 含 `no-store`）与 `/sw.js`（校验 `200`、`Content-Type` 为 JavaScript 且 `Cache-Control` 含 `no-cache`，防止被误回退为 HTML），在 Staging 验收与 CI 容器冒烟中复用同一入口。

### P2-4：明确就绪探针与静态包完整性边界

- **现状**：`/healthz` 固定返回 `200 "ok\n"`，仅证明 Nginx 进程存活，不检查静态产物是否完整挂载。
- **优化**：保留 `/healthz` 作为轻量 liveness，明确由 `/version.json`（或新增只读校验静态入口存在的 `/readyz`）作为部署就绪探针，并在 [`docs/deploy/docker-nginx.md`](../deploy/docker-nginx.md) 同步说明。

---

## 四、与后端 `BE-REL-1231` 及 `STG` 联合发布衔接边界

| 阶段 | 后端职责（`batch-platform`） | 前端职责（`batch-console`） |
|---|---|---|
| **Stage 0 晋级准入（对齐 `STG-02` / 验收 `01–02`）** | `release_manifest.py` 锁定 9 服务 `@sha256:` 摘要与双仓版本号一致 | `build-image.yml` 前置 Trivy + 容器冒烟 + `check:release-compat`；输出 SLSA Provenance / SBOM 与 `release-compat.json`；`v*` 晋级绑定同 digest |
| **Stage 1 现场 Pre-Flight（对齐 `STG-01` / `STG-03`）** | 校验生产配置红线、备份/PITR、DB 迁移水位与回滚基线 | 校验 `docker-compose.deploy.yml` 只读根文件系统/最小权限/可达 `BACKEND_UPSTREAM_HOST` 与回滚镜像 digest 可拉取 |
| **波次滚动切换（对齐 `STG-04` / 验收 `05–06`）** | 按 `control-first` / `worker-first` 滚动控制面与 Worker，最后确认 `console-api` 健康（波次 3/4） | `console-api` 健康后再切换 `frontend`（波次 4/4）；切换后执行 `check-security-headers.mjs`（含 `/version.json` 与 `/sw.js`）、`X-Forwarded-Proto` 透传验证、`/version.json` 核对与关键业务冒烟 |

---

## 五、分批实施顺序与分层验收标准

| 批次 | 包含项 | 静态与单元测试验收 | 本地容器实测验收 | Staging / CI 准入验收 |
|---|---|---|---|---|
| **批次一（P1 运行态与安全硬门禁）** | P1-1 容器冒烟、P1-3 Nginx 协议透传/SSE 隔离/`=404`、P1-4 Compose 安全加固与门禁 | `npm run test:release-compat`、`npm run test:nginx-routing`、容器治理单测、`npm run check:workflows`、`actionlint` 全绿 | 本地 `docker build` 后使用 `docker-compose.deploy.yml`（`read_only: true` + `cap_drop: ALL`）启停，验证 `uid=10001`、`/healthz`、`/version.json`、`/sw.js` 缓存头、缺失静态返回 `404`、缺 `BACKEND_UPSTREAM_HOST` 退出非零、模拟 `X-Forwarded-Proto: https` 透传 | `full-ci-gate.yml` `docker-and-scan` 在真实 GitHub Runner 通过容器冒烟正反例与 Trivy CRITICAL |
| **批次二（P1 发布晋级闭环）** | P1-2 `build-image.yml` 推送前阻断、同 digest `staging-gate` 晋级校验、Sentry sourcemap 同源构建 | `npm run check:workflows`、`actionlint`、构建脚本正反例单测全绿 | 本地验证固定 `SOURCE_DATE_EPOCH` 构建产物确定性 | `main` 合并后镜像经冒烟+Trivy 通过再推 `latest`；Staging 验收与 `v*` 晋级验证同 digest 放行、错配阻断 |
| **批次三（P2 性能与溯源优化）** | P2-1 静态预压缩、P2-2 Provenance/SBOM Attestation、P2-3 安全头+缓存联动探针、P2-4 就绪探针边界 | `check:bundle-size`、`test:release-compat`、安全头脚本单测与文档门禁全绿 | 本地对比开启 `gzip_static` 前后 `vendor-element-plus` 传输体积与响应头；`check-security-headers.mjs` 实测本地容器 | GHCR 可验证 SLSA Provenance / SBOM；Staging Lighthouse 传输指标与 `/version.json` 就绪探针验证通过 |
