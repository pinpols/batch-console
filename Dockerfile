# syntax=docker/dockerfile:1.7
# 多阶段:Node.js 26 LTS 构建 dist → Nginx stable Alpine 部署。
# 镜像最终 ~50MB(nginx alpine + dist),不含 node_modules。

# ───── Stage 1: build ─────
# 静态资源与目标 CPU 架构无关；使用构建机架构避免 Node 在 QEMU 中构建失败。
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f AS build
ENV LANG=C.UTF-8 \
    LC_ALL=C.UTF-8
WORKDIR /app

# 文档构建脚本复用仓库内 Bash 工具链；构建镜像必须显式提供运行时。
RUN apk add --no-cache bash

# 先拷依赖文件单独 COPY 以最大化 layer cache,只有 package*.json 变才重装
# .npmrc 必须一起拷:内含 legacy-peer-deps=true，否则 npm ci 会因 TS6 与
# @typescript-eslint/openapi-typescript 的 peer 声明冲突而 ERESOLVE 失败。
COPY package.json package-lock.json* .npmrc ./
COPY scripts/prepare.mjs ./scripts/prepare.mjs

# 默认 npm ci(干净安装,严格按 lock);CI 上可用 --omit=optional 进一步压
RUN npm ci --no-audit --no-fund --prefer-offline

# 拷源码并构建
COPY . .

# build:fast = vite build 不跑 vue-tsc(CI 已跑过 typecheck),节省 ~20s 构建时间
# 想严格类型检查的把这里改成 npm run build
ARG BUILD_MODE=build
ARG VITE_GIT_SHA=local
ARG SOURCE_DATE_EPOCH
ARG VITE_SENTRY_DSN=
ARG VITE_TELEMETRY_ENABLED=false
ARG VITE_TELEMETRY_ENDPOINT=/api/console/telemetry/events
ARG VITE_GRAFANA_URL=
ARG VITE_TEMPO_URL=
ENV VITE_GIT_SHA=$VITE_GIT_SHA
ENV SOURCE_DATE_EPOCH=$SOURCE_DATE_EPOCH
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
ENV VITE_TELEMETRY_ENABLED=$VITE_TELEMETRY_ENABLED
ENV VITE_TELEMETRY_ENDPOINT=$VITE_TELEMETRY_ENDPOINT
ENV VITE_GRAFANA_URL=$VITE_GRAFANA_URL
ENV VITE_TEMPO_URL=$VITE_TEMPO_URL
RUN npm run ${BUILD_MODE} && \
    find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' -o -name '*.json' -o -name '*.html' -o -name '*.webmanifest' \) \
      -size +1023c -exec gzip -9 -k -f {} +

# 后端文档通过 BuildKit named context 只读注入；与本仓 docs/ 构建为一个站点。
# backend-docs 是 BuildKit named context，不是构建阶段；hadolint 无法识别。
# hadolint ignore=DL3022
COPY --from=backend-docs . /batch-platform/docs
RUN test -f /batch-platform/docs/README.md && \
    FRONTEND_DOCS_ROOT=/app/docs BACKEND_DOCS_ROOT=/batch-platform/docs npm run docs:build

# ───── Stage 2: runtime ─────
FROM nginx:1.30.7-alpine3.24@sha256:caf4e1e032a20f9c3c5e28fc7f25ffd768ad8677b4975c54193075997b3a97e3 AS runtime
ENV LANG=C.UTF-8 \
    LC_ALL=C.UTF-8

# 固定基础镜像上已有修复版本的包下限，并安装 healthcheck 和时区工具。
RUN apk add --no-cache 'brotli-libs>=1.2.1-r0' 'libxml2>=2.13.9-r3' curl tzdata && \
    cp /usr/share/zoneinfo/Asia/Shanghai /etc/localtime && \
    echo "Asia/Shanghai" > /etc/timezone && \
    apk del tzdata

# 删默认配置,用我们自己的
RUN rm -rf /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*

# 官方 entrypoint 需要写 conf.d，Nginx 还需要可写的临时目录。
# 静态文件和配置模板保留 root 所有权，只给运行用户读取权限。
# 单引号有意延迟 ${BACKEND_UPSTREAM_HOST} 展开至容器启动期做 fail-closed 校验。
# hadolint ignore=SC2016
RUN addgroup -S -g 10001 batch \
    && adduser -S -D -H -u 10001 -G batch batch \
    && chown batch:batch /etc/nginx/conf.d /var/cache/nginx \
    && printf '%s\n' \
        '#!/bin/sh' \
        'set -eu' \
        'if [ -z "${BACKEND_UPSTREAM_HOST:-}" ]; then' \
        '  echo "ERROR: BACKEND_UPSTREAM_HOST is required" >&2' \
        '  exit 1' \
        'fi' \
        > /docker-entrypoint.d/05-require-upstream.sh \
    && chmod 0755 /docker-entrypoint.d/05-require-upstream.sh

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/snippets /etc/nginx/snippets
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template

COPY --from=build /app/dist /usr/share/nginx/html
# 单站文档产物 → /docs/
COPY --from=build /app/tools/docs-bridge/frontend/.vitepress/dist /var/www/batch-docs

# Nginx fails startup if deployment omits BACKEND_UPSTREAM_HOST; local Compose supplies its own default.
ENV NGINX_PORT=8080

ARG BUILD_REVISION=unknown
ARG BUILD_VERSION=dev

# 标准 OCI 镜像元数据；放在产物拷贝之后以避免 revision 变更导致前置缓存层失效。
LABEL org.opencontainers.image.title="batch-console" \
      org.opencontainers.image.description="OtterFlow Batch Platform Web Console (Vue 3 SPA + Nginx)" \
      org.opencontainers.image.source="https://github.com/pinpols/batch-console" \
      org.opencontainers.image.revision="${BUILD_REVISION}" \
      org.opencontainers.image.version="${BUILD_VERSION}" \
      org.opencontainers.image.vendor="pinpols" \
      org.opencontainers.image.licenses="Apache-2.0"

USER batch:batch

EXPOSE 8080

# JSON exec 形式满足 hadolint DL3025。显式调用 sh，让 ${NGINX_PORT} 在检查时展开，
# 与 Nginx 模板的运行时监听端口一致；不要改成不经 shell 的 curl 参数。
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["sh", "-c", "curl -fs \"http://127.0.0.1:${NGINX_PORT}/healthz\" || exit 1"]

# nginx 1.19+ 自带 envsubst on 启动 entry,会读 /etc/nginx/templates/*.template
# 输出到 /etc/nginx/conf.d/*.conf,把 ${BACKEND_UPSTREAM_HOST} / ${NGINX_PORT} 替换掉
CMD ["nginx", "-g", "daemon off;"]
