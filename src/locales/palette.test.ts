// @vitest-environment node
import { describe, expect, it } from 'vitest'
import zh from './palette.zh-CN.ts'
import en from './palette.en-US.ts'
import zhMain from './zh-CN.ts'
import enMain from './en-US.ts'

/**
 * palette 词条从主词条文件拆出后，独立校验三件事：
 * key 集合一致、插值占位符一致、主词条文件仍正确合并该命名空间。
 */
function keysOf(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, entry]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return entry && typeof entry === 'object' ? keysOf(entry as object, path) : [path]
  })
}

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()
}

describe('palette 词条模块', () => {
  it('中英文 key 集合一致', () => {
    expect(keysOf(zh).sort()).toEqual(keysOf(en).sort())
  })

  it('每条的插值占位符中英文一致', () => {
    for (const key of keysOf(zh)) {
      const zhValue = key
        .split('.')
        .reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], zh)
      const enValue = key
        .split('.')
        .reduce<unknown>((acc, part) => (acc as Record<string, unknown>)[part], en)
      expect(placeholdersOf(String(zhValue)), `占位符不一致: ${key}`).toEqual(
        placeholdersOf(String(enValue)),
      )
    }
  })

  it('主词条文件合并后仍能读到子功能直达词条', () => {
    expect(zhMain.palette.sectionSubEntries).toBe('子功能直达')
    expect(zhMain.palette.metaSubEntry).toBe('直达')
    expect(enMain.palette.sectionSubEntries).toBe('Sub-pages & Tabs')
    expect(enMain.palette.metaSubEntry).toBe('Direct')
  })

  it('全部展开与收起词条在两份主文件里都可读', () => {
    expect(zhMain.common.expandAll).toBe('全部展开')
    expect(zhMain.common.collapseAll).toBe('全部收起')
    expect(enMain.common.expandAll).toBe('Expand all')
    expect(enMain.common.collapseAll).toBe('Collapse all')
  })
})
