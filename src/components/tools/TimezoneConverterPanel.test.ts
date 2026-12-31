// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import TimezoneConverterPanel from './TimezoneConverterPanel.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

function mountPanel() {
  return mount(TimezoneConverterPanel, {
    global: {
      stubs: {
        'el-form': { template: '<form><slot /></form>' },
        'el-form-item': { template: '<div><slot name="label" /><slot /></div>' },
        'el-button': {
          emits: ['click'],
          template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
        },
        'el-input': {
          props: ['modelValue'],
          emits: ['update:modelValue', 'input'],
          template:
            '<input class="quick-paste-input" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value); $emit(\'input\', $event.target.value)" />',
        },
        'el-date-picker': {
          props: ['modelValue'],
          emits: ['update:modelValue', 'change'],
          template:
            '<input class="wall-time-input" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value); $emit(\'change\', $event.target.value)" />',
        },
        'el-select': {
          props: ['modelValue', 'multiple'],
          emits: ['update:modelValue'],
          template:
            '<select class="tz-select" :data-multiple="String(Boolean(multiple))" :value="Array.isArray(modelValue) ? modelValue.join(\',\') : modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot /></select>',
        },
        'el-option': {
          props: ['value', 'label'],
          template: '<option :value="value">{{ label }}</option>',
        },
        'el-alert': { template: '<div class="alert-stub" />' },
        'el-table': {
          props: ['data'],
          template:
            '<div class="tz-table-stub"><div v-for="row in data" :key="row.timezone" class="tz-row" :data-tz="row.timezone" :data-wall="row.wallTime" :data-offset="row.offset" :data-dst="String(Boolean(row.offsetVariesThisYear && row.higherSeasonalOffset))"><slot /></div></div>',
        },
        'el-table-column': { template: '<div />' },
        CopyableText: {
          props: ['text'],
          template: '<span class="copyable-stub">{{ text }}</span>',
        },
      },
    },
  })
}

describe('TimezoneConverterPanel', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.operationsToolkitState)
  })

  it('冬季时间不对纽约和伦敦误标夏令时，夏季时间正确展示夏令时徽标', async () => {
    const wrapper = mountPanel()
    const quickInput = wrapper.get('.quick-paste-input')

    await quickInput.setValue('2026-12-31T13:08:59Z')
    expect(wrapper.get('.tz-row[data-tz="America/New_York"]').attributes('data-dst')).toBe('false')
    expect(wrapper.get('.tz-row[data-tz="Europe/London"]').attributes('data-dst')).toBe('false')

    await quickInput.setValue('2026-07-15T13:00:00Z')
    expect(wrapper.get('.tz-row[data-tz="America/New_York"]').attributes('data-dst')).toBe('true')
    expect(wrapper.get('.tz-row[data-tz="Europe/London"]').attributes('data-dst')).toBe('true')
    expect(wrapper.get('.tz-row[data-tz="Asia/Shanghai"]').attributes('data-dst')).toBe('false')

    wrapper.unmount()
  })

  it('秋令时回拨粘贴两个相邻 UTC 时刻不产生 1 小时偏差，切换源时区保持 UTC 一致', async () => {
    localStorage.setItem(
      STORAGE_KEYS.operationsToolkitState,
      JSON.stringify({
        timezone: {
          sourceTimezone: 'America/New_York',
          targetTimezones: ['UTC', 'America/New_York'],
        },
      }),
    )
    const wrapper = mountPanel()
    const quickInput = wrapper.get('.quick-paste-input')

    await quickInput.setValue('2026-11-01T05:30:00Z')
    expect(wrapper.findAll('.copyable-stub')[0]!.text()).toBe('2026-11-01T05:30:00.000Z')
    expect(wrapper.get('.tz-row[data-tz="America/New_York"]').attributes('data-offset')).toBe(
      '-04:00',
    )

    await quickInput.setValue('2026-11-01T06:30:00Z')
    expect(wrapper.findAll('.copyable-stub')[0]!.text()).toBe('2026-11-01T06:30:00.000Z')
    expect(wrapper.get('.tz-row[data-tz="America/New_York"]').attributes('data-offset')).toBe(
      '-05:00',
    )

    // 切换源时区后，已粘贴的绝对 UTC 时刻不变，同时墙上时间同步刷新为新源时区
    const sourceSelect = wrapper.findAll('.tz-select')[0]!
    await sourceSelect.setValue('Asia/Shanghai')
    expect(wrapper.findAll('.copyable-stub')[0]!.text()).toBe('2026-11-01T06:30:00.000Z')
    expect((wrapper.get('.wall-time-input').element as HTMLInputElement).value).toBe(
      '2026-11-01 14:30:00',
    )

    wrapper.unmount()
  })
})
