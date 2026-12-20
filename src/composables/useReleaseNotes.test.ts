// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LATEST_RELEASE_VERSION, RELEASE_NOTES } from '@/constants/releaseNotes'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { useReleaseNotes } from './useReleaseNotes'

describe('useReleaseNotes', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.releaseNotesSeenVersion)
    const state = useReleaseNotes()
    state.closeReleaseNotes()
    state.syncSeenVersionFromStorage()
  })

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEYS.releaseNotesSeenVersion)
  })

  it('初始未读状态为 true，打开更新日志后自动标记当前版本已读并持久化', () => {
    const state = useReleaseNotes()
    expect(RELEASE_NOTES.length).toBeGreaterThan(0)
    expect(state.hasUnreadRelease.value).toBe(true)
    expect(state.releaseNotesOpen.value).toBe(false)

    state.openReleaseNotes()

    expect(state.releaseNotesOpen.value).toBe(true)
    expect(state.hasUnreadRelease.value).toBe(false)
    expect(localStorage.getItem(STORAGE_KEYS.releaseNotesSeenVersion)).toBe(LATEST_RELEASE_VERSION)
  })

  it('关闭抽屉后仍保持已读，旧版本号记录则继续提示未读', () => {
    const state = useReleaseNotes()
    state.openReleaseNotes()
    state.closeReleaseNotes()
    expect(state.releaseNotesOpen.value).toBe(false)
    expect(state.hasUnreadRelease.value).toBe(false)

    localStorage.setItem(STORAGE_KEYS.releaseNotesSeenVersion, '0.9.0')
    state.syncSeenVersionFromStorage()
    expect(state.hasUnreadRelease.value).toBe(true)
  })
})
