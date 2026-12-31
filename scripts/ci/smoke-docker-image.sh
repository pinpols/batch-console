#!/usr/bin/env bash
# 用途：前端 Docker 镜像真实运行态冒烟门禁（FE-REL-1231 P1-1），覆盖非 root 权限、响应头、缓存红线、404 语义与缺参 fail-closed。
# 用法：bash scripts/ci/smoke-docker-image.sh <image-ref> [expected-git-sha]
set -euo pipefail

IMAGE_REF="${1:?Usage: smoke-docker-image.sh <image-ref> [expected-git-sha]}"
EXPECTED_SHA="${2:-}"
CONTAINER_POS="fe-smoke-pos-$$"
CONTAINER_NEG="fe-smoke-neg-$$"
NEG_LOG="$(mktemp)"

cleanup() {
  docker rm -f "$CONTAINER_POS" "$CONTAINER_NEG" >/dev/null 2>&1 || true
  rm -f "$NEG_LOG" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[fe-smoke] 1/2 negative test: missing BACKEND_UPSTREAM_HOST must fail closed"
neg_rc=0
docker run --name "$CONTAINER_NEG" \
  --read-only \
  --tmpfs /tmp:uid=10001,gid=10001,mode=0755 \
  --tmpfs /var/cache/nginx:uid=10001,gid=10001,mode=0755 \
  --tmpfs /etc/nginx/conf.d:uid=10001,gid=10001,mode=0755 \
  --cap-drop ALL --security-opt no-new-privileges:true \
  "$IMAGE_REF" >"$NEG_LOG" 2>&1 &
neg_pid=$!
for _ in $(seq 1 15); do
  if ! kill -0 "$neg_pid" 2>/dev/null; then
    break
  fi
  sleep 1
done
if kill -0 "$neg_pid" 2>/dev/null; then
  docker rm -f "$CONTAINER_NEG" >/dev/null 2>&1 || true
  wait "$neg_pid" 2>/dev/null || true
  cat "$NEG_LOG" >&2 || true
  echo "[fe-smoke] FAIL: container stayed alive without BACKEND_UPSTREAM_HOST" >&2
  exit 1
fi
wait "$neg_pid" || neg_rc=$?
if [[ "$neg_rc" -eq 0 ]]; then
  cat "$NEG_LOG" >&2 || true
  echo "[fe-smoke] FAIL: container exited 0 without BACKEND_UPSTREAM_HOST" >&2
  exit 1
fi
if ! grep -q "BACKEND_UPSTREAM_HOST" "$NEG_LOG"; then
  cat "$NEG_LOG" >&2 || true
  echo "[fe-smoke] FAIL: container exited non-zero (${neg_rc}) without expected BACKEND_UPSTREAM_HOST error" >&2
  exit 1
fi
echo "[fe-smoke] PASS negative test (exit=${neg_rc})"

echo "[fe-smoke] 2/2 positive test: read-only rootfs, uid=10001, headers, cache & 404 semantics"
docker run -d --name "$CONTAINER_POS" \
  --read-only \
  --tmpfs /tmp:uid=10001,gid=10001,mode=0755 \
  --tmpfs /var/cache/nginx:uid=10001,gid=10001,mode=0755 \
  --tmpfs /etc/nginx/conf.d:uid=10001,gid=10001,mode=0755 \
  --cap-drop ALL --security-opt no-new-privileges:true \
  -e BACKEND_UPSTREAM_HOST=127.0.0.1:18080 \
  -p 127.0.0.1::8080 \
  "$IMAGE_REF" >/dev/null

PORT="$(docker port "$CONTAINER_POS" 8080/tcp | head -n 1 | awk -F: '{print $NF}')"
if [[ -z "$PORT" ]]; then
  docker logs "$CONTAINER_POS" >&2 || true
  echo "[fe-smoke] FAIL: could not resolve mapped port" >&2
  exit 1
fi
BASE_URL="http://127.0.0.1:${PORT}"

ready=0
for _ in $(seq 1 20); do
  if curl -fsS --max-time 2 "${BASE_URL}/healthz" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 0.5
done
if [[ "$ready" -ne 1 ]]; then
  docker logs "$CONTAINER_POS" >&2 || true
  echo "[fe-smoke] FAIL: /healthz did not become ready" >&2
  exit 1
fi

UID_GID="$(docker exec "$CONTAINER_POS" id -u):$(docker exec "$CONTAINER_POS" id -g)"
if [[ "$UID_GID" != "10001:10001" ]]; then
  echo "[fe-smoke] FAIL: expected uid:gid 10001:10001, got ${UID_GID}" >&2
  exit 1
fi

FRONTEND_BASE_URL="$BASE_URL" node scripts/check-security-headers.mjs

if [[ -n "$EXPECTED_SHA" ]]; then
  ACTUAL_SHA="$(curl -fsS "${BASE_URL}/version.json" | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.gitSha || '');")"
  if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
    echo "[fe-smoke] FAIL: /version.json gitSha=${ACTUAL_SHA} != expected=${EXPECTED_SHA}" >&2
    exit 1
  fi
fi

INDEX_CC="$(curl -fsSI "${BASE_URL}/index.html" | tr -d '\r' | awk 'tolower($1)=="cache-control:" {print tolower($0)}')"
if [[ "$INDEX_CC" != *"no-store"* ]]; then
  echo "[fe-smoke] FAIL: /index.html Cache-Control missing no-store (${INDEX_CC})" >&2
  exit 1
fi

for missing_path in "/assets/nonexistent.js" "/icons/nonexistent.png"; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' "${BASE_URL}${missing_path}")"
  if [[ "$code" != "404" ]]; then
    echo "[fe-smoke] FAIL: ${missing_path} returned HTTP ${code}, expected 404" >&2
    exit 1
  fi
done

echo "[fe-smoke] PASS all runtime smoke checks (${IMAGE_REF})"
