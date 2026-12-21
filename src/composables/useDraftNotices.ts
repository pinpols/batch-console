import { computed, shallowReactive } from 'vue'

/**
 * 本地草稿提示登记表（全局共享，基础层）。
 *
 * DraftRecoveryBanner 在宿主页面/抽屉挂载且存在待决草稿时登记一条，
 * 浮动提示收起后由顶栏通知中心承接展示与恢复/丢弃操作；
 * 宿主卸载或草稿已决即注销，保证提示只属于当前页面，不残留到其他页面。
 */
export interface DraftNotice {
  id: number
  savedAt: number
  restore: () => void
  discard: () => void
}

const state = shallowReactive({
  notices: [] as DraftNotice[],
  centerCount: 0,
})

let seq = 0

/** 本次会话内已浮动提示过的草稿（按暂存时间识别），同一份草稿只弹一次，之后直接收在通知中心 */
const announced = new Set<number>()

export function hasAnnouncedDraft(savedAt: number): boolean {
  return announced.has(savedAt)
}

export function markDraftAnnounced(savedAt: number): void {
  announced.add(savedAt)
}

export function nextDraftNoticeId(): number {
  seq += 1
  return seq
}

export function upsertDraftNotice(notice: DraftNotice): void {
  const rest = state.notices.filter((item) => item.id !== notice.id)
  state.notices = [...rest, notice]
}

export function removeDraftNotice(id: number): void {
  if (!state.notices.some((item) => item.id === id)) return
  state.notices = state.notices.filter((item) => item.id !== id)
}

/** 通知中心挂载时登记，返回注销函数；无通知中心的布局（移动端/独立页）草稿提示退化为胶囊 */
export function registerDraftNoticeCenter(): () => void {
  state.centerCount += 1
  let released = false
  return () => {
    if (released) return
    released = true
    state.centerCount = Math.max(0, state.centerCount - 1)
  }
}

export function useDraftNotices() {
  return {
    notices: computed(() => state.notices),
    hasCenter: computed(() => state.centerCount > 0),
  }
}
