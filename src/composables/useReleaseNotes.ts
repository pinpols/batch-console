import { computed, ref } from 'vue'
import { LATEST_RELEASE_VERSION, RELEASE_NOTES } from '@/constants/releaseNotes'
import { STORAGE_KEYS } from '@/constants/storageKeys'

function readSeenVersion(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.releaseNotesSeenVersion) ?? ''
  } catch {
    return ''
  }
}

const releaseNotesOpen = ref(false)
const seenVersion = ref<string>(readSeenVersion())

/**
 * 系统更新日志共享状态：
 * - 侧栏底部版本号、顶栏用户菜单与全局抽屉共用同一响应式状态；
 * - 用户打开抽屉或手动确认后按版本号写入 localStorage，不重复提示。
 */
export function useReleaseNotes() {
  const hasUnreadRelease = computed(
    () => Boolean(LATEST_RELEASE_VERSION) && seenVersion.value !== LATEST_RELEASE_VERSION,
  )

  function markLatestReleaseSeen() {
    seenVersion.value = LATEST_RELEASE_VERSION
    try {
      localStorage.setItem(STORAGE_KEYS.releaseNotesSeenVersion, LATEST_RELEASE_VERSION)
    } catch {
      /* localStorage 不可用（隐私模式/配额限制）时忽略 */
    }
  }

  function openReleaseNotes() {
    releaseNotesOpen.value = true
    markLatestReleaseSeen()
  }

  function closeReleaseNotes() {
    releaseNotesOpen.value = false
  }

  function syncSeenVersionFromStorage() {
    seenVersion.value = readSeenVersion()
  }

  return {
    releaseNotes: RELEASE_NOTES,
    latestVersion: LATEST_RELEASE_VERSION,
    releaseNotesOpen,
    hasUnreadRelease,
    openReleaseNotes,
    closeReleaseNotes,
    markLatestReleaseSeen,
    syncSeenVersionFromStorage,
  }
}
