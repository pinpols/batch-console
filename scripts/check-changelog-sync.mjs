#!/usr/bin/env node
// 用途：校验存在用户或部署影响变更时，是否更新了 CHANGELOG.md 或新增了 changelog.d/*.md 碎片文件。
// 用法：在仓库根目录执行 node scripts/check-changelog-sync.mjs。
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const RELEASE_IMPACT_PATTERN =
  /^(src\/|public\/|index\.html$|vite\.config\.ts$|Dockerfile$|docker-compose.*\.ya?ml$|nginx\/|package(?:-lock)?\.json$)/
const CHANGELOG_FRAGMENT_PATTERN = /^changelog\.d\/(?!README\.md$).+\.md$/

export function isReleaseImpactFile(file) {
  return RELEASE_IMPACT_PATTERN.test(file)
}

export function hasChangelogCoverage(changedFiles) {
  const list = [...changedFiles]
  return list.some((file) => file === 'CHANGELOG.md' || CHANGELOG_FRAGMENT_PATTERN.test(file))
}

function defaultGit(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function splitLines(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

/**
 * 解析待检查的变更文件集合：
 * - CI 环境（或显式指定 CHANGELOG_BASE_REF / GITHUB_BASE_REF）：按目标基线 diff；
 * - 本地开发且存在未提交改动时：仅检查当前工作区/暂存区/未跟踪改动，避免上一个提交的 CHANGELOG.md 掩盖本次遗漏；
 * - 本地工作区干净时：回退检查 HEAD^...HEAD。
 */
export function resolveChangedFiles({ env = process.env, gitFn = defaultGit } = {}) {
  const explicitBase = (env.CHANGELOG_BASE_REF || '').trim()
  const githubBaseRef = (env.GITHUB_BASE_REF || '').trim()
  const isZeroSha = /^0+$/.test(explicitBase)

  if (!env.CI && !explicitBase && !githubBaseRef) {
    const localChanged = new Set()
    for (const args of [
      ['diff', '--name-only'],
      ['diff', '--cached', '--name-only'],
      ['ls-files', '--others', '--exclude-standard'],
    ]) {
      for (const file of splitLines(gitFn(args))) localChanged.add(file)
    }
    if (localChanged.size > 0) {
      return { range: 'working-tree', files: [...localChanged] }
    }
  }

  let range
  if (explicitBase && !isZeroSha) {
    range = `${explicitBase}...HEAD`
  } else if (githubBaseRef) {
    range = `origin/${githubBaseRef}...HEAD`
  } else {
    try {
      gitFn(['rev-parse', 'HEAD^'])
      range = 'HEAD^...HEAD'
    } catch {
      return { range: null, files: [] }
    }
  }

  const changed = new Set(splitLines(gitFn(['diff', '--name-only', range])))
  return { range, files: [...changed] }
}

export function main() {
  const { range, files } = resolveChangedFiles()
  if (!range) {
    console.log('[changelog] 首个提交，无比较基线')
    return 0
  }

  const releaseImpact = files.some(isReleaseImpactFile)
  if (releaseImpact && !hasChangelogCoverage(files)) {
    console.error(
      `[changelog] 存在用户或部署影响变更（范围 ${range}），请更新 CHANGELOG.md 或在 changelog.d/<slug>.md 新增碎片文件`,
    )
    return 1
  }
  console.log(`[changelog] 通过，比较范围 ${range}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
