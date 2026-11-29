// @vitest-environment jsdom

import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useEnumLabel } from './useEnumLabel'

const messages: Record<string, string> = {
  'enum.operationType.RUN': '执行',
  'enum.jobStatus.SUCCESS': '成功',
}

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => messages[key] ?? key,
    te: (key: string) => key in messages,
  }),
}))

describe('useEnumLabel', () => {
  it('命中词条时返回翻译，未命中时回退原值，空值返回默认空串', () => {
    const { resolveEnumLabel } = useEnumLabel()
    expect(resolveEnumLabel('operationType', 'RUN')).toBe('执行')
    expect(resolveEnumLabel('jobStatus', 'UNKNOWN_CODE')).toBe('UNKNOWN_CODE')
    expect(resolveEnumLabel('jobStatus', '')).toBe('')
    expect(resolveEnumLabel('jobStatus', null)).toBe('')
  })

  it('支持自定义空占位与 metaEnums 次级回退', () => {
    const metaEnums = ref({
      jobStatus: [{ value: 'PAUSED', label: '已暂停（元数据）' }],
    })
    const { resolveEnumLabel } = useEnumLabel({ emptyText: '—', metaEnums })
    expect(resolveEnumLabel('jobStatus', null)).toBe('—')
    expect(resolveEnumLabel('jobStatus', 'SUCCESS')).toBe('成功')
    expect(resolveEnumLabel('jobStatus', 'PAUSED')).toBe('已暂停（元数据）')
    expect(resolveEnumLabel('jobStatus', 'RAW')).toBe('RAW')
  })
})
