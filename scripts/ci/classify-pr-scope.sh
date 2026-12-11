#!/usr/bin/env bash
# 用途：判定 PR 是否只改动文档以及是否涉及 Docker/构建/运行时输入，供 PR 门禁与 Full CI 复用。
# 用法：由 workflow 调用；读取 EVENT_NAME/BASE_SHA/HEAD_SHA，向 $GITHUB_OUTPUT 写入 docs-only 与 docker-relevant。
set -euo pipefail

EVENT_NAME="${EVENT_NAME:?需要 GITHUB 事件名}"
BASE_SHA="${BASE_SHA:-}"
HEAD_SHA="${HEAD_SHA:-}"
OUTPUT="${GITHUB_OUTPUT:-/dev/stdout}"

# 非 PR 事件没有可信差异，一律按完整门禁处理。
docs_only=false
docker_relevant=true
if [[ "${EVENT_NAME}" == "pull_request" ]]; then
  if [[ -z "${BASE_SHA}" || -z "${HEAD_SHA}" ]]; then
    echo "PR 范围判定缺少 base/head SHA" >&2
    exit 1
  fi
  changed="$(git diff --no-renames --name-only "${BASE_SHA}...${HEAD_SHA}")"
  docs_only=true
  docker_relevant=false
  while IFS= read -r path; do
    [[ -z "${path}" ]] && continue
    case "${path}" in
      *.md|*.mdx|docs/*|.agents/*|LICENSE|NOTICE) ;;
      *)
        docs_only=false
        ;;
    esac
    case "${path}" in
      Dockerfile*|docker/*|.dockerignore|nginx*|deploy/*|package.json|package-lock.json|vite.config.*|index.html|.github/workflows/full-ci-gate.yml|scripts/ci/classify-pr-scope.sh)
        docker_relevant=true
        ;;
    esac
  done <<< "${changed}"
fi

printf 'docs-only=%s\n' "${docs_only}" >> "${OUTPUT}"
printf 'docker-relevant=%s\n' "${docker_relevant}" >> "${OUTPUT}"
echo "docs-only=${docs_only} docker-relevant=${docker_relevant}"
