import { describe, expect, it, vi } from 'vitest'
import { post } from './client'
import { governanceApi } from './governance'

vi.mock('./client', () => ({ post: vi.fn() }))

describe('governanceApi.importCalendarHolidays', () => {
  it('把所选日期及日类型一次提交到指定日历', async () => {
    const items = [
      { bizDate: '2026-10-01', dayType: 'HOLIDAY', holidayName: '国庆节' },
      { bizDate: '2026-10-10', dayType: 'WORKDAY' },
    ]
    await governanceApi.importCalendarHolidays(17, { tenantId: 'tenant-a', items })
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith('/api/console/calendars/17/holidays', {
      tenantId: 'tenant-a',
      items,
    })
  })
})
