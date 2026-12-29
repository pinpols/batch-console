#!/usr/bin/env bash
# 用途：解析配对后端 OpenAPI 契约来源，支持显式配对固定 SHA、非法值强阻断与缺失 fail-closed。
# 用法：bash scripts/ci/resolve-backend-openapi.sh <output_file> <github_output>。
# 支持 PR 描述中的 Paired-Backend-Ref / Paired-Backend-SHA 或环境变量显式配对；
# 先识别声明字段再校验合法性，非法 SHA/分支名或缺失时直接失败（禁止静默回退 main）。
set -euo pipefail

output_file="${1:?usage: resolve-backend-openapi.sh OUTPUT_FILE GITHUB_OUTPUT}"
github_output="${2:?usage: resolve-backend-openapi.sh OUTPUT_FILE GITHUB_OUTPUT}"
base_raw_url="${BE_OPENAPI_RAW_BASE_URL:-https://raw.githubusercontent.com/pinpols/batch-platform}"
main_url="${base_raw_url}/main/docs/api/console-api.openapi.yaml"
contract_url="${BE_OPENAPI_URL_OVERRIDE:-}"
summary_file="${GITHUB_STEP_SUMMARY:-}"

explicit_sha="${PAIRED_BACKEND_SHA:-}"
explicit_ref="${PAIRED_BACKEND_REF:-}"
sha_declared="0"
ref_declared="0"
strict_mode="${STRICT_PAIRED_CONTRACT:-0}"

if [[ -n "$explicit_sha" ]]; then
  sha_declared="1"
fi
if [[ -n "$explicit_ref" ]]; then
  ref_declared="1"
fi

# 先检测字段是否声明，再严格校验格式，防止 `Paired-Backend-SHA: 123bad` 被静默忽略回退 main。
if [[ -n "${PR_BODY:-}" ]]; then
  if [[ "$sha_declared" == "0" ]] && printf '%s\n' "$PR_BODY" | grep -qE '^[[:space:]]*Paired-Backend-SHA:[[:space:]]*'; then
    sha_declared="1"
    explicit_sha="$(printf '%s\n' "$PR_BODY" | sed -nE 's/^[[:space:]]*Paired-Backend-SHA:[[:space:]]*(.*)$/\1/p' | head -n 1 | tr -d '\r' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
  fi
  if [[ "$ref_declared" == "0" ]] && printf '%s\n' "$PR_BODY" | grep -qE '^[[:space:]]*Paired-Backend-Ref:[[:space:]]*'; then
    ref_declared="1"
    explicit_ref="$(printf '%s\n' "$PR_BODY" | sed -nE 's/^[[:space:]]*Paired-Backend-Ref:[[:space:]]*(.*)$/\1/p' | head -n 1 | tr -d '\r' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
  fi
fi

if [[ "$sha_declared" == "1" || "$ref_declared" == "1" ]]; then
  strict_mode="1"
fi

emit_meta() {
  local ref_label="$1"
  local matrix_mode="$2"
  {
    echo "path=$output_file"
    echo "resolved_ref=$ref_label"
    echo "matrix_mode=$matrix_mode"
  } >> "$github_output"
  if [[ -n "$summary_file" ]]; then
    printf '配对后端 OpenAPI 契约模式 `%s` · `%s`\n' "$matrix_mode" "$ref_label" >> "$summary_file"
  fi
}

if [[ -z "$contract_url" && "$sha_declared" == "1" ]]; then
  if ! [[ "$explicit_sha" =~ ^[0-9a-fA-F]{40}$ ]]; then
    echo "显式配对后端 SHA 非法（禁止静默回退 main）: '${explicit_sha}'" >&2
    exit 1
  fi
  pinned_url="${base_raw_url}/${explicit_sha}/docs/api/console-api.openapi.yaml"
  status="$(curl -sSL -o "$output_file" -w '%{http_code}' "$pinned_url")" || {
    echo "Unable to fetch pinned backend contract: $pinned_url" >&2
    exit 1
  }
  if [[ "$status" != "200" ]]; then
    echo "显式配对后端 SHA 契约不可用（HTTP $status，禁止静默回退 main）: $pinned_url" >&2
    exit 1
  fi
  echo "Using pinned backend contract SHA: $explicit_sha"
  emit_meta "$explicit_sha" "PRxPR(pinned-sha)"
  exit 0
fi

if [[ -z "$contract_url" && "$ref_declared" == "1" ]]; then
  if [[ -z "$explicit_ref" ]] || ! git check-ref-format --branch "$explicit_ref" >/dev/null 2>&1; then
    echo "显式配对后端分支名非法（禁止静默回退 main）: '${explicit_ref}'" >&2
    exit 1
  fi
fi

candidate_ref="${explicit_ref:-${BACKEND_API_REF:-}}"
if [[ -z "$contract_url" && ( "$strict_mode" == "1" || "${GITHUB_EVENT_NAME:-}" == "pull_request" ) && -n "$candidate_ref" ]]; then
  if ! git check-ref-format --branch "$candidate_ref" >/dev/null; then
    echo "Invalid backend contract ref: $candidate_ref" >&2
    exit 1
  fi

  paired_url="${base_raw_url}/${candidate_ref}/docs/api/console-api.openapi.yaml"
  status="$(curl -sSL -o "$output_file" -w '%{http_code}' "$paired_url")" || {
    echo "Unable to fetch paired backend contract: $paired_url" >&2
    exit 1
  }
  if [[ "$status" == "200" ]]; then
    echo "Using paired backend contract ref: $candidate_ref"
    emit_meta "$candidate_ref" "PRxPR"
    exit 0
  elif [[ "$status" == "404" && "$strict_mode" == "1" ]]; then
    echo "显式配对后端分支契约不存在（HTTP 404，禁止静默回退 main）: $candidate_ref" >&2
    exit 1
  elif [[ "$status" != "404" ]]; then
    echo "Unexpected HTTP $status fetching paired backend contract: $paired_url" >&2
    exit 1
  fi
  echo "No paired backend branch found; falling back to main (mainxPR compatibility)."
fi

if [[ -n "$contract_url" ]]; then
  source_url="$contract_url"
  mode_label="override"
  ref_label="override"
else
  source_url="$main_url"
  mode_label="mainxPR"
  ref_label="main"
fi

curl -fsSL "$source_url" -o "$output_file"
echo "Using backend contract: $source_url"
emit_meta "$ref_label" "$mode_label"
