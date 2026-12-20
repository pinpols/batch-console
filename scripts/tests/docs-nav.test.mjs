import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GUIDE_NAV_ITEMS,
  INTERNAL_NAV_GROUPS,
  PLATFORM_DOCS_ENTRY,
  PLATFORM_DOCS_NAV_ENDPOINT,
} from '../lib/docs-nav.mjs'

test('使用指南顶部导航固定 8 项且链接唯一', () => {
  assert.equal(GUIDE_NAV_ITEMS.length, 8)
  assert.deepEqual(
    GUIDE_NAV_ITEMS.map((item) => item.text),
    [
      '快速入门',
      '角色与权限',
      '作业与工作流',
      '运行与审批',
      '文件与配置',
      '监控与排障',
      'AI 助手',
      '常见问题',
    ],
  )
  const links = GUIDE_NAV_ITEMS.map((item) => item.link)
  assert.equal(new Set(links).size, links.length)
  assert.ok(links.every((link) => link.startsWith('/frontend/user-guide/')))
})

test('平台内部文档固定 8 个分组且每个分组包含有效链接', () => {
  assert.equal(INTERNAL_NAV_GROUPS.length, 8)
  assert.deepEqual(
    INTERNAL_NAV_GROUPS.map((group) => group.text),
    [
      '系统架构',
      '前端工程',
      '后端工程',
      'API 与 SDK',
      '部署与运维',
      'AI 架构与治理',
      '安全与审计',
      '测试与验收',
    ],
  )
  const links = []
  for (const group of INTERNAL_NAV_GROUPS) {
    assert.ok(group.items.length > 0, `${group.text} 至少包含一个入口`)
    for (const item of group.items) {
      assert.ok(item.text, `${group.text} 入口缺少标题`)
      assert.ok(item.link.startsWith('/'), `${item.text} 链接必须为站内绝对路径`)
      links.push(item.link)
    }
  }
  assert.equal(new Set(links).size, links.length, '内部导航链接不得重复')
})

test('公开站平台入口与内部导航清单均位于受保护的内部站路径下', () => {
  assert.ok(PLATFORM_DOCS_ENTRY.startsWith('/docs/internal/'))
  assert.ok(PLATFORM_DOCS_NAV_ENDPOINT.startsWith('/docs/internal/'))
  const publicLinks = GUIDE_NAV_ITEMS.map((item) => item.link)
  assert.ok(publicLinks.every((link) => !link.includes('/internal')))
})
