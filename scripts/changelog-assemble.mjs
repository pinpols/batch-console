#!/usr/bin/env node
// 用途：将 changelog.d/*.md 碎片汇总写入 CHANGELOG.md 顶部日期段落，并按需清理已汇总碎片。
// 用法：在仓库根目录执行 node scripts/changelog-assemble.mjs [--date YYYY-MM-DD] [--dry-run | --apply]。
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function parseArgs(argv) {
  const today = new Date().toISOString().slice(0, 10)
  const options = {
    date: today,
    apply: false,
    fragmentsDir: join(root, 'changelog.d'),
    changelogPath: join(root, 'CHANGELOG.md'),
  }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--date') options.date = argv[++i]
    else if (argv[i] === '--apply') options.apply = true
    else if (argv[i] === '--dry-run') options.apply = false
    else if (argv[i] === '--fragments-dir') options.fragmentsDir = resolve(argv[++i])
    else if (argv[i] === '--changelog') options.changelogPath = resolve(argv[++i])
  }
  return options
}

export function collectFragments(fragmentsDir) {
  if (!existsSync(fragmentsDir)) return []
  return readdirSync(fragmentsDir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort()
    .map((name) => {
      const filePath = join(fragmentsDir, name)
      const lines = readFileSync(filePath, 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => (line.startsWith('- ') ? line : `- ${line}`))
      return { name, filePath, lines }
    })
    .filter((item) => item.lines.length > 0)
}

export function insertIntoChangelog(currentContent, date, bulletLines) {
  const sectionHeader = `## ${date}`
  const block = `${sectionHeader}\n\n${bulletLines.join('\n')}\n`
  const unreleasedMatch = /\n## \[Unreleased\]\n/.exec(currentContent)
  if (unreleasedMatch) {
    const insertPos = unreleasedMatch.index + unreleasedMatch[0].length
    const before = currentContent.slice(0, insertPos).trimEnd()
    const after = currentContent.slice(insertPos).trimStart()
    return `${before}\n\n${block}${after ? `\n${after}` : ''}`
  }
  const firstHeadingIdx = currentContent.indexOf('\n## ')
  if (firstHeadingIdx === -1) {
    return `${currentContent.trimEnd()}\n\n${block}`
  }
  return `${currentContent.slice(0, firstHeadingIdx)}\n\n${block}${currentContent.slice(firstHeadingIdx + 1)}`
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv)
  const fragments = collectFragments(options.fragmentsDir)
  if (fragments.length === 0) {
    console.log('[changelog-assemble] 没有待汇总的 changelog.d/*.md 碎片')
    return 0
  }
  const bulletLines = fragments.flatMap((fragment) => fragment.lines)
  const current = existsSync(options.changelogPath)
    ? readFileSync(options.changelogPath, 'utf8')
    : '# Changelog\n'
  const updated = insertIntoChangelog(current, options.date, bulletLines)
  if (!options.apply) {
    console.log(
      `[changelog-assemble] dry-run：待汇总 ${fragments.length} 个碎片（${bulletLines.length} 条），使用 --apply 写入`,
    )
    for (const line of bulletLines) console.log(`  ${line}`)
    return 0
  }
  writeFileSync(options.changelogPath, updated)
  for (const fragment of fragments) unlinkSync(fragment.filePath)
  console.log(
    `[changelog-assemble] 已汇总 ${fragments.length} 个碎片到 ${options.changelogPath} 并清理原文件`,
  )
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main())
}
