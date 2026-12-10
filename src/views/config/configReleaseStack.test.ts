import { describe, expect, it } from 'vitest'
import type { ConsoleConfigReleaseResponse } from '@/types/console-api'
import { groupReleaseStacks } from './configReleaseStack'

function makeRelease(
  id: number,
  configKey: string,
  versionNo: number,
): ConsoleConfigReleaseResponse {
  return {
    id,
    tenantId: 'ta',
    configKey,
    configName: configKey,
    configType: 'JOB_ROUTING',
    configStatus: 'PUBLISHED',
    versionNo,
  } as ConsoleConfigReleaseResponse
}

describe('groupReleaseStacks', () => {
  it('按 configKey 合并多版本为叠卡组并保留首次出现顺序', () => {
    const rows = [
      makeRelease(1, 'ta.export.v4', 4),
      makeRelease(2, 'ta.routing', 3),
      makeRelease(3, 'ta.routing', 2),
      makeRelease(4, 'ta.sla', 1),
      makeRelease(5, 'ta.routing', 1),
    ]
    const groups = groupReleaseStacks(rows)
    expect(groups.map((g) => g.key)).toEqual(['ta.export.v4', 'ta.routing', 'ta.sla'])
    expect(groups[0].hasStack).toBe(false)
    expect(groups[0].history).toHaveLength(0)
    expect(groups[1].hasStack).toBe(true)
    expect(groups[1].primary.versionNo).toBe(3)
    expect(groups[1].history.map((r) => r.versionNo)).toEqual([2, 1])
  })
})
