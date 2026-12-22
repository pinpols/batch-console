import { computed, type Component, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Search, RotateCcw as RefreshLeft, RefreshCw as Refresh } from '@lucide/vue'
import { useBriefActionLoading } from '@/composables/useBriefActionLoading'
import {
  cancelTaskPhase,
  startTaskPhaseForCurrentPath,
} from '@/utils/taskPerformance'
import { i18n } from '@/locales'

/**
 * 列表页「查询 / 重置 / 刷新」统一交互反馈:
 *   - 按钮 loading 闪烁(useBriefActionLoading,~300ms 最低显示)
 *   - 完成后 1.4s ElMessage plain toast,三种动作各自图标 + 颜色
 *   - grouping: true 防止快速连点堆叠(同消息合并为 ×N)
 *   - 表格 v-loading 由 tableBlocking 合并 remoteLoading + filterBusy 提供
 *
 * 远端请求的 loading ref 由调用方传入(ProTable / TanStack Query 的 isFetching 等)。
 *
 * 三个 run* 都 throw-safe:即使内部 fn 抛错也不会卡 filterBusy,但**不会发成功 toast**。
 */
export function useListFilterFeedback(remoteLoading: Ref<boolean>) {
  const { busy: filterBusy, run } = useBriefActionLoading()
  const tableBlocking = computed(() => remoteLoading.value || filterBusy.value)

  async function runWith(
    fn: () => boolean | void | Promise<boolean | void>,
    successMsg: string,
    icon: Component,
    type: 'success' | 'info',
  ) {
    let ok = false
    try {
      let succeeded = true
      await run(async () => {
        const result = await Promise.resolve(fn())
        if (result === false) succeeded = false
      })
      ok = succeeded
    } finally {
      if (ok) {
        ElMessage({
          message: successMsg,
          type,
          icon,
          duration: 1400,
          plain: true,
          grouping: true,
          customClass: 'filter-feedback-toast',
        })
      }
    }
  }

  function runSearch(fn: () => boolean | void | Promise<boolean | void>) {
    const successMessage = i18n.global.t('commonAction.listUpdatedByFilter')
    const metric = startTaskPhaseForCurrentPath('search-result')
    return runWith(async () => {
      try {
        const result = await fn()
        if (result === false) cancelTaskPhase(metric)
        return result
      } catch (error) {
        // 搜索失败同样要清掉待完成阶段，否则后续刷新会被误归因为本次搜索耗时
        cancelTaskPhase(metric)
        throw error
      }
    }, successMessage, Search, 'success')
  }

  function runReset(fn: () => boolean | void | Promise<boolean | void>) {
    const successMessage = i18n.global.t('commonAction.filterReset')
    return runWith(fn, successMessage, RefreshLeft, 'info')
  }

  function runRefresh(fn: () => boolean | void | Promise<boolean | void>) {
    const successMessage = i18n.global.t('commonAction.refreshed')
    return runWith(fn, successMessage, Refresh, 'success')
  }

  return { filterBusy, tableBlocking, runSearch, runReset, runRefresh }
}
