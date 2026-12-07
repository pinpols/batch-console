import { describe, expect, it } from 'vitest'
import { summarizeConfigBundle } from './configSyncSummary'

describe('summarizeConfigBundle', () => {
  it('解析 JSON 字符串和对象并按数量降序返回非空配置节', () => {
    const stats = summarizeConfigBundle(
      JSON.stringify({
        jobs: [{ code: 'j1' }, { code: 'j2' }, { code: 'j3' }],
        queues: [{ code: 'q1' }],
        emptyList: [],
        meta: { version: 1, env: 'prod' },
      }),
    )
    expect(stats).toEqual([
      { key: 'jobs', count: 3 },
      { key: 'meta', count: 2 },
      { key: 'queues', count: 1 },
    ])
  })

  it('非法 JSON 或空内容安全返回空数组', () => {
    expect(summarizeConfigBundle('')).toEqual([])
    expect(summarizeConfigBundle('{bad json')).toEqual([])
    expect(summarizeConfigBundle('[1,2,3]')).toEqual([])
  })
})
