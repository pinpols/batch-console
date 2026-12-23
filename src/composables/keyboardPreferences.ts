import { ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'

function readEnabled(key: string): boolean {
  if (typeof localStorage === 'undefined') return true
  try {
    return localStorage.getItem(key) !== '0'
  } catch {
    return true
  }
}

function writeEnabled(key: string, enabled: boolean): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, enabled ? '1' : '0')
  } catch {
    // 存储不可用时仅保留当前会话内的偏好状态
  }
}

/** 单字符快捷键（R/C/Y/?/ 等）是否启用，用户可在命令面板中关闭 */
export const singleCharShortcutsEnabled = ref(readEnabled(STORAGE_KEYS.keyboardSingleCharShortcuts))

/** 长按 Alt 是否弹出当前页快捷键透视提示 */
export const holdPeekEnabled = ref(readEnabled(STORAGE_KEYS.keyboardHoldPeek))

export function setSingleCharShortcutsEnabled(enabled: boolean): void {
  singleCharShortcutsEnabled.value = enabled
  writeEnabled(STORAGE_KEYS.keyboardSingleCharShortcuts, enabled)
}

export function toggleSingleCharShortcutsEnabled(): boolean {
  setSingleCharShortcutsEnabled(!singleCharShortcutsEnabled.value)
  return singleCharShortcutsEnabled.value
}

export function setHoldPeekEnabled(enabled: boolean): void {
  holdPeekEnabled.value = enabled
  writeEnabled(STORAGE_KEYS.keyboardHoldPeek, enabled)
}

export function toggleHoldPeekEnabled(): boolean {
  setHoldPeekEnabled(!holdPeekEnabled.value)
  return holdPeekEnabled.value
}

/** 供跨标签页同步调用：从 localStorage 重新读取键盘偏好而不触发额外写回。 */
export function syncKeyboardPreferencesFromStorage(key: string | null = null): void {
  if (key === null || key === STORAGE_KEYS.keyboardSingleCharShortcuts) {
    singleCharShortcutsEnabled.value = readEnabled(STORAGE_KEYS.keyboardSingleCharShortcuts)
  }
  if (key === null || key === STORAGE_KEYS.keyboardHoldPeek) {
    holdPeekEnabled.value = readEnabled(STORAGE_KEYS.keyboardHoldPeek)
  }
}
