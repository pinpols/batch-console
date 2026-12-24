// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { ElMessage } from 'element-plus'
import {
  brandAuroraActive,
  konamiModalOpen,
  matchEasterEggCommand,
  registerBrandTap,
  resetEasterEggStateForTests,
  resolveAmbientCareHint,
  triggerEasterEggCommand,
  useKonamiEasterEgg,
} from './useEasterEggs'

const t = (key: string) => key

describe('useEasterEggs 系统彩蛋', () => {
  afterEach(() => {
    resetEasterEggStateForTests()
    vi.restoreAllMocks()
  })

  it('品牌标志 3 秒内连点 7 次触发极光微光与祈福提示，超窗不触发', () => {
    const successSpy = vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: vi.fn() }))

    for (let i = 0; i < 6; i++) {
      expect(registerBrandTap(t, 1000 + i * 200)).toBe(false)
    }
    expect(brandAuroraActive.value).toBe(false)

    // 第 7 次点击超过 3 秒窗口，旧点击过期不触发
    expect(registerBrandTap(t, 5000)).toBe(false)

    // 新一轮 3 秒内连续 7 次触发
    for (let i = 0; i < 6; i++) {
      expect(registerBrandTap(t, 10_000 + i * 100)).toBe(false)
    }
    expect(registerBrandTap(t, 10_700)).toBe(true)
    expect(brandAuroraActive.value).toBe(true)
    expect(successSpy).toHaveBeenCalledTimes(1)
  })

  it('命令面板仅在精确输入暗号时命中彩蛋项，常规搜索不暴露', () => {
    expect(matchEasterEggCommand('')).toBeNull()
    expect(matchEasterEggCommand('工作流')).toBeNull()
    expect(matchEasterEggCommand('goodluck')).toBe('blessing')
    expect(matchEasterEggCommand('跑批顺利')).toBe('blessing')
    expect(matchEasterEggCommand('1024')).toBe('blessing')
    expect(matchEasterEggCommand('coffee')).toBe('coffee')
    expect(matchEasterEggCommand('konami')).toBe('konami')
    expect(matchEasterEggCommand('bigsurprise')).toBe('konami')
    expect(matchEasterEggCommand('surprise')).toBe('konami')
    expect(matchEasterEggCommand('烟花')).toBe('konami')
  })

  it('深夜时段与 1024 程序员节返回温和关怀语，常规白天返回空串', () => {
    expect(resolveAmbientCareHint(t, new Date(2026, 9, 24, 14, 0, 0))).toBe('easterEgg.ambient1024')
    expect(resolveAmbientCareHint(t, new Date(2026, 11, 24, 2, 30, 0))).toBe(
      'easterEgg.ambientLateNight',
    )
    expect(resolveAmbientCareHint(t, new Date(2026, 11, 24, 10, 30, 0))).toBe('')
  })

  it('Konami 键序在非输入焦点下打开彩蛋浮层，输入框内按键不误触发', () => {
    const Host = defineComponent({
      setup() {
        useKonamiEasterEgg()
        return {}
      },
      template: '<div><input class="field" /></div>',
    })
    const wrapper = mount(Host, { attachTo: document.body })
    const seq = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'b',
      'a',
    ]

    // 输入框焦点内不触发
    const input = wrapper.get('input').element
    for (const key of seq) {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    }
    expect(konamiModalOpen.value).toBe(false)

    // 正常页面焦点触发
    for (const key of seq) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    }
    expect(konamiModalOpen.value).toBe(true)

    konamiModalOpen.value = false
    triggerEasterEggCommand('konami', t)
    expect(konamiModalOpen.value).toBe(true)

    wrapper.unmount()
  })
})
