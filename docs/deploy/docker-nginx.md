# 前端 Docker / Nginx 部署

不使用容器时参见[裸 Linux + Nginx 部署](./linux-nginx.md)；两种方式共用 SPA、`/docs/`、`/api/` 的路由与鉴权约定。

## 制品内容

镜像由 Node.js 26.15.1 / Alpine 3.24 构建阶段和 Nginx 1.30.7 / Alpine 3.24 运行阶段组成，包含 Vue SPA 与从配对后端权威文档构建的 `/docs/`。基础镜像使用完整版本标签；文档通过 BuildKit named context 注入，缺少文档源时构建直接失败，不生成占位页。

运行阶段创建并使用固定 `batch:batch`（UID/GID 10001）启动 master 和 worker，与后端应用镜像一致；容器内默认监听 8080，Compose 默认将宿主 8080 映射到容器 8080。`HEALTHCHECK` 使用 JSON exec 形式调用 `sh -c`，在检查时读取 `NGINX_PORT` 并请求 `http://127.0.0.1:${NGINX_PORT}/healthz`。覆盖该变量时，Nginx 模板与健康检查使用同一个运行时端口。只有 `/etc/nginx/conf.d` 和 Nginx 临时目录可由该用户写入，静态制品与模板保持 root 所有、只读。构建阶段需要 root 安装依赖，不属于运行时进程。

UID/GID 是镜像与卷权限的版本化契约，不提供仅靠 Compose `user` 调整身份的运行时开关。需要改号时，应同步重建前后端镜像、更新部署配置并停机处理已有卷权限，再执行运行态验收。

```bash
# 两仓位于同一父目录时
npm run docker:build

# Compose 同样使用 ../batch-platform/docs
docker compose up -d --build
```

手动构建必须显式提供文档上下文：

```bash
docker build \
  --build-context backend-docs=../batch-platform/docs \
  --build-arg VITE_GIT_SHA="$(git rev-parse HEAD)" \
  --build-arg BUILD_REVISION="$(git rev-parse HEAD)" \
  --build-arg BUILD_VERSION="local" \
  -t batch-console:local .
```

## 镜像 OCI 元数据与 Compose 容器标签规范

为与配对后端 `batch-platform` 保持一致的制品追溯与容器治理口径，前端镜像与 Compose 服务统一遵循以下两层标签约定（由 `npm run check:container` 在本地 `preflight:changed` 与 CI `verify-governance.sh` 中强制守护）：

### 1. Dockerfile 标准 OCI `LABEL`

`Dockerfile` 运行阶段（`AS runtime`）声明 `ARG BUILD_REVISION=unknown` 与 `ARG BUILD_VERSION=dev`（置于静态产物与文档 `COPY` 之后，避免提交号变化击穿前置基础层缓存），并写入标准 OCI 镜像标签：

| Label 键 | 约定值 / 来源 | 说明 |
| --- | --- | --- |
| `org.opencontainers.image.title` | `batch-console` | 镜像短名称 |
| `org.opencontainers.image.description` | `OtterFlow Batch Platform Web Console (Vue 3 SPA + Nginx)` | 制品用途说明 |
| `org.opencontainers.image.source` | `https://github.com/pinpols/batch-console` | 源码仓库 URL |
| `org.opencontainers.image.revision` | `${BUILD_REVISION}` | 构建 Git SHA；CI 由 `.github/workflows/build-image.yml` 透传 |
| `org.opencontainers.image.version` | `${BUILD_VERSION}` | 构建版本标签（CI 为 `sha-<commit>`，本地默认 `dev`） |
| `org.opencontainers.image.vendor` | `pinpols` | 维护组织标识 |
| `org.opencontainers.image.licenses` | `Apache-2.0` | 与根 `LICENSE` / `package.json` 保持一致 |

`.github/workflows/build-image.yml` 在 `docker/metadata-action` 与 `docker/build-push-action` 的 `build-args` 中同步透传 `BUILD_REVISION` 与 `BUILD_VERSION`，保证本地手动构建与 GHCR 发布制品均具备完整 OCI 元数据。

### 2. Compose 容器 `labels` 与 `container_name`

`docker-compose.yml` 与 `docker-compose.deploy.yml` 中的服务统一使用 `io.github.pinpols.batch.*` 命名空间（与后端 Java 包名及测试清理脚本命名空间对齐，禁止使用其他自定义前缀）：

| Label 键 | 前端值 | 说明 |
| --- | --- | --- |
| `io.github.pinpols.batch.project` | `batch-console` | 所属仓库（后端为 `batch-platform`） |
| `io.github.pinpols.batch.stack` | `app` | 所属栈（前端固定 `app`） |
| `io.github.pinpols.batch.role` | `frontend` | 容器角色（前端固定 `frontend`） |
| `io.github.pinpols.batch.managed-by` | `compose` | 编排管理方式 |

容器名遵循与后端 `app.yml` 一致的可覆盖约定：`container_name: ${CONSOLE_CONTAINER:-batch-console}`，默认仍为 `batch-console`，需要同机隔离时可通过环境变量 `CONSOLE_CONTAINER` 覆盖。

可通过以下命令按统一标签检索运行中的前端容器或检查镜像 OCI 标签：

```bash
docker ps --filter "label=io.github.pinpols.batch.project=batch-console"
docker inspect --format '{{json .Config.Labels}}' batch-console
npm run check:container
```

## 路由与缓存

| 路径 | 行为 | 缓存 |
|---|---|---|
| `/` | Vue Router history fallback | `no-cache` |
| `/index.html` | SPA 入口 | `no-store` |
| `/version.json` | 版本和 commit 校验 | `no-store` |
| `/assets/*` | hash 静态资源 | 一年 immutable |
| `/api/*` | 反向代理 Console API，支持 SSE/WebSocket | 不代理缓存 |
| `/docs/*` | VitePress，先通过后端 `auth_request` 鉴权 | assets immutable，入口不缓存 |
| `/healthz` | 容器健康检查 | 不缓存 |

`BACKEND_UPSTREAM_HOST` 在容器启动时注入。仅本地开发 Compose 默认使用 `host.docker.internal:18080`；部署 overlay 要求显式提供可达的 Console API `host:port`，并清除本地 `host-gateway` 映射。镜像本身不含后端地址默认值，直接运行镜像时遗漏该变量会导致 Nginx 配置校验/启动失败，而不是误连某个假定的 `backend` 服务。

部署示例：

```bash
BACKEND_UPSTREAM_HOST=console-api.prod.example.net:18080 \
IMAGE_TAG=sha-abc123-staging-verified \
docker compose -f docker-compose.yml -f docker-compose.deploy.yml up -d --no-build
```

上例主机名仅为格式示例；实际值必须由站点发布配置提供。Docker Compose 需支持 `!reset`（Compose v2.24+），以免部署 overlay 继承本地 `host.docker.internal` host-gateway。

后端统一 release-set 部署会把前端服务加入与后端相同的 `batch-network`。外部基础设施部署时，
前后端 `docker-compose.deploy.yml` 都使用 `APP_EXTERNAL_NETWORK` 指定同一预创建网络；该变量由
站点部署 env 文件提供。部署 bundle 清除 Docker build 配置，只携带 Compose 定义，不要求部署机
检出前端源码或安装 Node.js。

## 安全头

`nginx/snippets/security-headers.conf` 是统一入口，所有自行设置缓存头的 location 都显式包含该文件，避免 Nginx `add_header` 继承规则造成安全头丢失。当前包含 CSP、HSTS、frame、MIME、Referrer 与 Permissions Policy。

HSTS 只有 HTTPS 响应才生效。若 TLS 在 ingress/CDN 终止，平台负责人仍须在最终公网响应执行：

```bash
curl -sSI https://console.example.com/ | grep -Ei 'strict-transport|content-security|x-frame|permissions-policy'
```

CSP 新增外部 API、Sentry 或资源域名时应按最小域名扩展 `connect-src` 等指令，不得使用通配 `*`。

## 构建期配置

`VITE_SENTRY_DSN`、遥测开关和端点通过 Docker build args 写入静态制品，定义见[环境变量治理](../engineering/environment-variables.md)。这些变量不是容器启动后动态配置；修改后必须重新构建镜像。

## 发布与回滚

主分支生成 `sha-*` 多架构镜像，版本 tag 只晋级已通过 staging 的同一 digest。流程见[发布晋级](../runbook/release-promotion.md)，回滚见[回滚手册](../runbook/rollback.md)。不得直接从工作目录构建未验收的生产版本。

## 排查

```bash
docker compose ps
docker compose logs -f frontend
docker compose exec frontend nginx -t
docker top batch-console -eo pid,user,uid,gid,comm
docker compose exec frontend cat /etc/nginx/conf.d/default.conf
curl -sS http://localhost:8080/version.json
curl -sSI http://localhost:8080/index.html
```

Nginx master 与所有 worker 应均为 UID/GID 10001，`/`、`/healthz` 应返回 200；`/docs/` 还依赖后端鉴权接口可达。

Compose 使用 `json-file` 日志轮转，默认每个文件 10 MiB、保留 3 份。生产平台可接入 Loki/ELK，但不得依赖容器内无限期留存。

## 静态错误状态与隔离路由回归

hash资源缺失、缺失version.json以及缺失icons/manifest保留404；只有普通前端路径使用history回退，不能用server级error_page把静态错误变成200的SPA HTML。固定名称的图标与manifest继续校验更新，正常hash资源保留不可变缓存。

```bash
npm run test:nginx-routing
```

该命令需要本机Docker，从Dockerfile读取带摘要的Nginx运行镜像，加载仓库实际配置，在独占容器和随机回环端口验证缺失资源、正常静态内容、前端路由、文档和API错误状态；会按需拉取声明的镜像。临时制品与鉴权替身由测试创建，清理核对本例标签。它不需要真实后端账号，也不替代完整镜像、真实鉴权、浏览器或staging验收；首红与本地结果见[当日审查](https://github.com/pinpols/batch-platform/blob/main/docs/review/frontend-backend-bug-review-2026-10-27.md#frontend-review-静态制品错误状态续审)。
