import { describe, expect, it } from 'vitest'
import {
  LATEST_RELEASE_VERSION,
  RELEASE_NOTES,
  compareReleaseEntriesDesc,
  parseReleaseNoteMarkdown,
} from './releaseNotes'

describe('releaseNotes Markdown 解析器', () => {
  it('能正确加载 src/releases/v1.0.0.md 且版本非空', () => {
    expect(RELEASE_NOTES.length).toBeGreaterThan(0)
    expect(LATEST_RELEASE_VERSION).toBe('1.0.0')
    expect(RELEASE_NOTES[0]?.items.length).toBeGreaterThan(0)
  })

  it('draft: true 的草稿文件自动跳过，不暴露给用户', () => {
    const parsed = parseReleaseNoteMarkdown(`---
version: 1.2.0
date: 2026-12-25
draft: true
title: 未发布草稿
---
- [新增] 草稿条目
`)
    expect(parsed).toBeNull()
  })

  it('仅写中文时英文自动回退中文，带 | 时拆分双语，并支持语义版本倒序', () => {
    const a = parseReleaseNoteMarkdown(`---
version: 1.2.0
date: 2026-12-21
title: 仅中文标题
summary: 仅中文摘要
---
- [新增] 新增功能一
- [修复] 修复问题二 | Fixed issue two
`)
    const b = parseReleaseNoteMarkdown(`---
version: 1.10.0
date: 2026-12-22
title: 更高版本
---
- [优化] 性能优化
`)
    if (!a || !b) throw new Error('expected parsed release notes')
    expect(a.title['en-US']).toBe('仅中文标题')
    expect(a.items[0]?.kind).toBe('feature')
    expect(a.items[1]?.kind).toBe('fix')
    expect(a.items[1]?.text['en-US']).toBe('Fixed issue two')

    const sorted = [a, b].sort(compareReleaseEntriesDesc)
    expect(sorted.map((item) => item.version)).toEqual(['1.10.0', '1.2.0'])
  })
})
