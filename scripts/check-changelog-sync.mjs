#!/usr/bin/env node
// 用途：校验存在用户或部署影响变更时，是否更新了 CHANGELOG.md 或新增了 changelog.d/*.md 碎片文件。
// 用法：在仓库根目录执行 node scripts/check-changelog-sync.mjs。
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const RELEASE_IMPACT_PATTERN =
  /^(src\/|public\/|Dockerfile$|docker-compose.*\.ya?ml$|nginx\/|package(?:-lock)?\.json$)/
const CHANGELOG_FRAGMENT_PATTERN = /^changelog\.d\/(?!README\.md$).+\.md$/

export function isReleaseImpactFile(file) {
  return RELEASE_IMPACT_PATTERN.test(file)
}

export function hasChangelogCoverage(changedFiles) {
  const list = [...changedFiles]
  return list.some((file) => file === 'CHANGELOG.md' || CHANGELOG_FRAGMENT_PATTERN.test(file))
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

export function main() {
  let range
  const baseRef = process.env.GITHUB_BASE_REF
  if (baseRef) {
    range = `origin/${baseRef}...HEAD`
  } else {
    try {
      git(['rev-parse', 'HEAD^'])
      range = 'HEAD^...HEAD'
    } catch {
      console.log('[changelog] 首个提交，无比较基线')
      return 0
    }
  }

  const changed = new Set(git(['diff', '--name-only', range]).split('\n').filter(Boolean))
  if (!process.env.CI) {
    for (const args of [
      ['diff', '--name-only'],
      ['diff', '--cached', '--name-only'],
      ['ls-files', '--others', '--exclude-standard'],
    ]) {
      for (const file of git(args).split('\n').filter(Boolean)) changed.add(file)
    }
  }
  const releaseImpact = [...changed].some(isReleaseImpactFile)
  if (releaseImpact && !hasChangelogCoverage(changed)) {
    console.error(
      '[changelog] 存在用户或部署影响变更，请更新 CHANGELOG.md 或在 changelog.d/<slug>.md 新增碎片文件',
    )
    return 1
  }
  console.log(`[changelog] 通过，比较范围 ${range}`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
