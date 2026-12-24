import { describe, expect, it } from 'vitest'
import {
  FESTIVAL_IDS,
  FESTIVAL_REGISTRY,
  parseLunarMonthToken,
  resolveActiveFestival,
} from './chineseFestivals'

function shanghaiNoon(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00+08:00`)
}

describe('chineseFestivals', () => {
  it('注册表包含全部 13 个节日且清明禁用彩蛋爆发', () => {
    expect(FESTIVAL_IDS).toHaveLength(13)
    for (const id of FESTIVAL_IDS) {
      expect(FESTIVAL_REGISTRY[id]).toBeDefined()
    }
    expect(FESTIVAL_REGISTRY.qingming.allowBurst).toBe(false)
    expect(FESTIVAL_REGISTRY.christmas.allowBurst).toBe(true)
  })

  it('兼容不同浏览器的农历月份与闰月格式', () => {
    expect(parseLunarMonthToken('正月')).toEqual({ month: 1, isLeap: false })
    expect(parseLunarMonthToken('腊月')).toEqual({ month: 12, isLeap: false })
    expect(parseLunarMonthToken('闰六月')).toEqual({ month: 6, isLeap: true })
    expect(parseLunarMonthToken('6bis')).toEqual({ month: 6, isLeap: true })
    expect(parseLunarMonthToken('8')).toEqual({ month: 8, isLeap: false })
    expect(parseLunarMonthToken('')).toBeNull()
  })

  it('准确识别 2026 年公历与国际通用节日', () => {
    expect(resolveActiveFestival(shanghaiNoon('2026-01-01'))?.id).toBe('newYear')
    expect(resolveActiveFestival(shanghaiNoon('2026-04-05'))?.id).toBe('qingming')
    expect(resolveActiveFestival(shanghaiNoon('2026-05-01'))?.id).toBe('laborDay')
    expect(resolveActiveFestival(shanghaiNoon('2026-10-01'))?.id).toBe('nationalDay')
    expect(resolveActiveFestival(shanghaiNoon('2026-10-31'))?.id).toBe('halloween')
    // 2026 年 11 月第 4 个星期四为 11 月 26 日
    expect(resolveActiveFestival(shanghaiNoon('2026-11-26'))?.id).toBe('thanksgiving')
    expect(resolveActiveFestival(shanghaiNoon('2026-11-25'))).toBeNull()
    expect(resolveActiveFestival(shanghaiNoon('2026-12-24'))?.id).toBe('christmas')
    expect(resolveActiveFestival(shanghaiNoon('2026-12-25'))?.id).toBe('christmas')
  })

  it('准确识别 2026 年中国传统农历节日（含除夕）', () => {
    // 2026 年春节为 2 月 17 日，除夕为 2 月 16 日
    expect(resolveActiveFestival(shanghaiNoon('2026-02-16'))?.id).toBe('spring')
    expect(resolveActiveFestival(shanghaiNoon('2026-02-17'))?.id).toBe('spring')
    // 元宵：2026-03-03
    expect(resolveActiveFestival(shanghaiNoon('2026-03-03'))?.id).toBe('lantern')
    // 端午：2026-06-19
    expect(resolveActiveFestival(shanghaiNoon('2026-06-19'))?.id).toBe('dragonBoat')
    // 七夕：2026-08-19
    expect(resolveActiveFestival(shanghaiNoon('2026-08-19'))?.id).toBe('qixi')
    // 中秋：2026-09-25
    expect(resolveActiveFestival(shanghaiNoon('2026-09-25'))?.id).toBe('midAutumn')
    // 重阳：2026-10-18
    expect(resolveActiveFestival(shanghaiNoon('2026-10-18'))?.id).toBe('doubleNinth')
  })

  it('支持中秋与国庆双节重叠判定（2028 年 10 月 3 日为八月十五）', () => {
    const oct3 = resolveActiveFestival(shanghaiNoon('2028-10-03'))
    expect(oct3?.id).toBe('midAutumn')
    expect(oct3?.isDoubleHoliday).toBe(true)

    const oct2 = resolveActiveFestival(shanghaiNoon('2028-10-02'))
    expect(oct2?.id).toBe('nationalDay')
    expect(oct2?.isDoubleHoliday).toBe(true)
  })

  it('普通工作日返回 null 且支持 preview overrideId 预览任意节日', () => {
    expect(resolveActiveFestival(shanghaiNoon('2026-07-15'))).toBeNull()
    const preview = resolveActiveFestival(shanghaiNoon('2026-07-15'), { overrideId: 'halloween' })
    expect(preview?.id).toBe('halloween')
  })

  it('跨时区与跨年边界按指定时区判定（UTC 16:30 在上海已进入次日）', () => {
    // 2026-02-15T16:30:00Z 在 Asia/Shanghai 为 2026-02-16 00:30（除夕），在 UTC 仍为 2 月 15 日
    const eveUtcInstant = new Date('2026-02-15T16:30:00Z')
    expect(resolveActiveFestival(eveUtcInstant, { timeZone: 'Asia/Shanghai' })?.id).toBe('spring')
    expect(resolveActiveFestival(eveUtcInstant, { timeZone: 'UTC' })).toBeNull()

    // 2026-12-31T16:05:00Z 在 Asia/Shanghai 为 2027-01-01 00:05（元旦），在 UTC 仍为 2026-12-31
    const newYearUtcInstant = new Date('2026-12-31T16:05:00Z')
    expect(resolveActiveFestival(newYearUtcInstant, { timeZone: 'Asia/Shanghai' })?.id).toBe(
      'newYear',
    )
    expect(resolveActiveFestival(newYearUtcInstant, { timeZone: 'UTC' })).toBeNull()
  })

  it('闰月年份不误判正统农历节日（2028 年闰五月十五不是端午）', () => {
    // 2028 年端午为 5 月 28 日（五月初五），闰五月初五为 6 月 27 日
    expect(resolveActiveFestival(shanghaiNoon('2028-05-28'))?.id).toBe('dragonBoat')
    expect(resolveActiveFestival(shanghaiNoon('2028-06-27'))).toBeNull()
  })
})
