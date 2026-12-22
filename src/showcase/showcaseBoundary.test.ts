import { describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'
import showcaseHtml from '../../showcase.html?raw'
import viteConfigSource from '../../vite.config.ts?raw'
import appSource from '../App.vue?raw'
import mainSource from '../main.ts?raw'
import routerSource from '../router/index.ts?raw'
import { SHOWCASE_DATA_VERSION, SHOWCASE_INVENTORY, SHOWCASE_SCENARIO_IDS } from './showcaseData'

// 生产侧源码零依赖守卫：以原文读取 src 下全部 ts/vue，排除 showcase 目录与测试文件。
const sourceFiles = import.meta.glob<string>(
  ['../**/*.{ts,vue}', '!../showcase/**', '!**/*.test.ts'],
  { query: '?raw', import: 'default', eager: true },
)

describe('组件展示页生产隔离', () => {
  it('AT01–AT06 清单与场景标识完整', () => {
    expect(SHOWCASE_INVENTORY.map((row) => row.id)).toEqual([
      'AT01',
      'AT02',
      'AT03',
      'AT04',
      'AT05',
      'AT06',
    ])
    expect(SHOWCASE_SCENARIO_IDS).toEqual([
      'approval-actions',
      'approval-query-bar',
      'job-progress-bars',
      'danger-confirm-revoke-api-key',
      'mobile-approvals-wallet-stack',
    ])
    expect(SHOWCASE_DATA_VERSION).toBe('2026-12-22.v1')
    for (const row of SHOWCASE_INVENTORY) {
      expect(row.callers.length).toBeGreaterThan(0)
      expect(row.retained.length).toBeGreaterThan(0)
    }
  })

  it('独立开发入口存在且生产入口未引用展示页', () => {
    expect(showcaseHtml).toContain('/src/showcase/main.ts')
    const productionEntries: Array<[string, string]> = [
      ['index.html', indexHtml],
      ['src/main.ts', mainSource],
      ['src/App.vue', appSource],
      ['src/router/index.ts', routerSource],
      ['vite.config.ts', viteConfigSource],
    ]
    for (const [name, content] of productionEntries) {
      expect(content, name).not.toMatch(/showcase\.html|src\/showcase|ComponentShowcase|SHOWCASE_/i)
    }
  })

  it('src 其他目录不依赖 showcase 目录', () => {
    const offenders: string[] = []
    for (const [file, content] of Object.entries(sourceFiles)) {
      // 除静态 import 外，还要覆盖路由/组件常见的 import() 动态导入与侧栏、菜单的展示页链接，
      // 否则生产导航或生产路由表接入展示页时该守卫仍会通过。
      if (
        /from\s+['"]@\/showcase|from\s+['"][^'"]*\/showcase\/|import\(\s*['"]@\/showcase|showcase\.html|showcase\.css|SHOWCASE_|ComponentShowcase/.test(
          content,
        )
      ) {
        offenders.push(file)
      }
    }
    expect(Object.keys(sourceFiles).length).toBeGreaterThan(500)
    expect(offenders).toEqual([])
  })
})
