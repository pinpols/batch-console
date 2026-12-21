// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, reactive, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import {
  clearUserScopedBrowserCache,
  DEFAULT_DRAFT_TTL_MS,
  pruneDraftPrefix,
  readFormDraft,
  useFormLocalDraft,
  useLocalBooleanPreference,
  useLocalEnumPreference,
  writeFormDraft,
} from './useLocalPreference'

describe('useLocalPreference', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('布尔偏好支持默认值、变更写入和重入读取', async () => {
    let pref!: ReturnType<typeof useLocalBooleanPreference>
    const Host = defineComponent({
      setup() {
        pref = useLocalBooleanPreference(STORAGE_KEYS.executionLogAutoPoll, false)
        return () => null
      },
    })
    const first = mount(Host)
    expect(pref.value).toBe(false)

    pref.value = true
    await nextTick()
    expect(localStorage.getItem(STORAGE_KEYS.executionLogAutoPoll)).toBe('true')
    first.unmount()

    const second = mount(Host)
    expect(pref.value).toBe(true)
    second.unmount()
  })

  it('枚举偏好只放行白名单值，非法存储值自动回退默认', async () => {
    localStorage.setItem(STORAGE_KEYS.jsonPreviewViewMode, 'invalid')
    let mode!: ReturnType<typeof useLocalEnumPreference<'tree' | 'raw'>>
    const Host = defineComponent({
      setup() {
        mode = useLocalEnumPreference(STORAGE_KEYS.jsonPreviewViewMode, ['tree', 'raw'], 'tree')
        return () => null
      },
    })
    const wrapper = mount(Host)
    expect(mode.value).toBe('tree')

    mode.value = 'raw'
    await nextTick()
    expect(localStorage.getItem(STORAGE_KEYS.jsonPreviewViewMode)).toBe('raw')
    wrapper.unmount()
  })

  it('通用表单草稿支持防抖自动暂存、恢复与提交清理', async () => {
    const key = ref(`${STORAGE_KEYS.jobWizardDraftPrefix}ta`)
    const form = reactive({ code: '', name: '' })
    let draft!: ReturnType<typeof useFormLocalDraft<{ code: string; name: string }>>

    const Host = defineComponent({
      setup() {
        draft = useFormLocalDraft({
          storageKey: key,
          capture: () => ({ code: form.code, name: form.name }),
          apply: (data) => {
            form.code = data.code
            form.name = data.name
          },
          isEmpty: (data) => !data.code.trim() && !data.name.trim(),
          autoSaveSource: () => [form.code, form.name],
          debounceMs: 300,
        })
        return () => null
      },
    })

    const first = mount(Host)
    form.code = 'JOB_SETTLE'
    form.name = '日终清算'
    await nextTick()
    vi.advanceTimersByTime(350)
    expect(localStorage.getItem(key.value)).toBeTruthy()
    first.unmount()

    // 重新进入页面后检测并恢复草稿
    form.code = ''
    form.name = ''
    const second = mount(Host)
    draft.checkDraft()
    expect(draft.pendingSavedAt.value).not.toBeNull()

    expect(draft.restoreDraft()).toBe(true)
    expect(form.code).toBe('JOB_SETTLE')
    expect(form.name).toBe('日终清算')
    expect(draft.pendingSavedAt.value).toBeNull()

    draft.clearDraft()
    expect(localStorage.getItem(key.value)).toBeNull()
    second.unmount()
  })

  it('待决草稿期间新输入不覆盖旧草稿，恢复仍拿到旧内容；放弃后恢复自动暂存', async () => {
    const key = ref(`${STORAGE_KEYS.jobWizardDraftPrefix}tb`)
    const form = reactive({ code: '', name: '' })
    let draft!: ReturnType<typeof useFormLocalDraft<{ code: string; name: string }>>
    const Host = defineComponent({
      setup() {
        draft = useFormLocalDraft({
          storageKey: key,
          capture: () => ({ code: form.code, name: form.name }),
          apply: (data) => {
            form.code = data.code
            form.name = data.name
          },
          isEmpty: (data) => !data.code.trim() && !data.name.trim(),
          autoSaveSource: () => [form.code, form.name],
          debounceMs: 300,
        })
        return () => null
      },
    })

    writeFormDraft(key.value, { code: 'OLD_JOB', name: '旧草稿' })
    const host = mount(Host)
    draft.checkDraft()
    expect(draft.pendingSavedAt.value).not.toBeNull()

    // 用户未决定就继续输入：不得覆盖旧草稿
    form.code = 'NEW_JOB'
    await nextTick()
    vi.advanceTimersByTime(350)
    expect(readFormDraft<{ code: string }>(key.value)?.data.code).toBe('OLD_JOB')

    // 放弃后恢复自动暂存当前输入
    draft.discardDraft()
    form.name = '新输入'
    await nextTick()
    vi.advanceTimersByTime(350)
    expect(readFormDraft<{ code: string }>(key.value)?.data.code).toBe('NEW_JOB')
    host.unmount()
  })

  it('草稿超过 7 天 TTL 或版本不匹配时读取自动淘汰清理', () => {
    const key = `${STORAGE_KEYS.fileTemplateDraftPrefix}ta:1`
    writeFormDraft(key, { name: '模板A' })
    expect(readFormDraft<{ name: string }>(key)?.data.name).toBe('模板A')

    // 推进超过 7 天 TTL
    vi.advanceTimersByTime(DEFAULT_DRAFT_TTL_MS + 1000)
    expect(readFormDraft<{ name: string }>(key)).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()

    // 版本不匹配自动淘汰
    writeFormDraft(key, { name: '旧版' }, { schemaVersion: 1 })
    expect(readFormDraft<{ name: string }>(key, undefined, { expectedVersion: 2 })).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('同前缀草稿超出上限按 LRU 淘汰最旧项，登出清理业务草稿但保留展示偏好', () => {
    const prefix = STORAGE_KEYS.fileTemplateDraftPrefix
    writeFormDraft(`${prefix}ta:1`, { n: 1 })
    vi.advanceTimersByTime(1000)
    writeFormDraft(`${prefix}ta:2`, { n: 2 })
    vi.advanceTimersByTime(1000)
    writeFormDraft(`${prefix}ta:3`, { n: 3 })

    pruneDraftPrefix(prefix, 2)
    expect(localStorage.getItem(`${prefix}ta:1`)).toBeNull()
    expect(localStorage.getItem(`${prefix}ta:2`)).toBeTruthy()
    expect(localStorage.getItem(`${prefix}ta:3`)).toBeTruthy()

    // 写入展示偏好与最近访问记录
    localStorage.setItem(STORAGE_KEYS.jsonPreviewViewMode, 'raw')
    localStorage.setItem(STORAGE_KEYS.commandRecentPages, '[]')
    localStorage.setItem(STORAGE_KEYS.initialSetupDraft, '{}')

    clearUserScopedBrowserCache()
    expect(localStorage.getItem(`${prefix}ta:2`)).toBeNull()
    expect(localStorage.getItem(`${prefix}ta:3`)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEYS.commandRecentPages)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEYS.initialSetupDraft)).toBeNull()
    // 纯展示偏好必须保留
    expect(localStorage.getItem(STORAGE_KEYS.jsonPreviewViewMode)).toBe('raw')
  })
})
