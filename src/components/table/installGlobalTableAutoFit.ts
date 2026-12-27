import type { App, ComponentInternalInstance } from 'vue'
import { getCurrentInstance } from 'vue'
import {
  collectTableColumnMeasurements,
  computeAutoFitPlan,
  snapshotOriginalColumnSpec,
  type ElTableColumnLike,
} from './proTableAutoFit'

interface ElTableInternal extends ComponentInternalInstance {
  store?: {
    states?: {
      columns?: { value?: ElTableColumnLike[] }
      data?: { value?: unknown[] }
    }
  }
  state?: {
    doLayout?: () => void
  }
}

interface AutoFitRuntime {
  ro?: ResizeObserver
  frame?: number
  lastWidth: number
  lastDataLen: number
  lastColCount: number
}

const runtimeMap = new WeakMap<object, AutoFitRuntime>()

function rawColumnKey(col: ElTableColumnLike): string {
  return (col.columnKey || col.property || col.label || col.id || '').trim()
}

function shouldManageRawElTable(el: HTMLElement | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false
  // ProTable 内部已有带列宽拖拽持久化的专属调度，跳过避免重复接管
  if (el.closest('.pro-table')) return false
  // 允许特殊布局表显式退出
  if (el.hasAttribute('data-no-autofit') || el.classList.contains('no-autofit')) return false
  return true
}

function runAutoFitForRawTable(instance: ElTableInternal, force: boolean) {
  const el = instance.vnode.el as HTMLElement | null
  if (!shouldManageRawElTable(el)) return
  const cols = instance.store?.states?.columns?.value
  if (!Array.isArray(cols) || cols.length === 0) return
  const rt = runtimeMap.get(instance)
  if (!rt) return

  const measured = collectTableColumnMeasurements(el, cols, {}, rawColumnKey)
  if (!measured || measured.containerWidth <= 0) return

  const dataLen = instance.store?.states?.data?.value?.length ?? 0
  const unchanged =
    !force &&
    Math.abs(measured.containerWidth - rt.lastWidth) < 2 &&
    dataLen === rt.lastDataLen &&
    cols.length === rt.lastColCount
  if (unchanged) return

  rt.lastWidth = measured.containerWidth
  rt.lastDataLen = dataLen
  rt.lastColCount = cols.length

  const plan = computeAutoFitPlan(measured.containerWidth, measured.inputs)
  if (plan.items.length !== cols.length) return

  let changed = false
  for (let i = 0; i < cols.length; i += 1) {
    const col = cols[i]
    const item = plan.items[i]
    const spec = snapshotOriginalColumnSpec(col)
    if (item.isPrimaryFlex) {
      if (col.width !== undefined || col.minWidth !== spec.origMinWidth) {
        col.width = undefined
        col.minWidth = spec.origMinWidth
        changed = true
      }
    } else if (col.width !== item.width) {
      col.width = item.width
      col.realWidth = item.width
      changed = true
    }
  }
  if (changed) {
    instance.state?.doLayout?.()
  }
}

function scheduleRawAutoFit(instance: ElTableInternal, force: boolean) {
  const rt = runtimeMap.get(instance)
  if (!rt) return
  if (typeof requestAnimationFrame !== 'function') {
    runAutoFitForRawTable(instance, force)
    return
  }
  if (rt.frame !== undefined) cancelAnimationFrame(rt.frame)
  rt.frame = requestAnimationFrame(() => {
    rt.frame = undefined
    runAutoFitForRawTable(instance, force)
  })
}

/**
 * 全局接管所有非 ProTable 的裸 <el-table>，使其自动享有相同的智能列宽引擎：
 * 极窄固定列防截断、宽屏短列防膨胀、优先分配长文本列。
 */
export function installGlobalTableAutoFit(app: App): void {
  app.mixin({
    mounted() {
      const instance = getCurrentInstance() as ElTableInternal | null
      if (!instance || instance.type?.name !== 'ElTable') return
      const el = instance.vnode.el as HTMLElement | null
      if (!shouldManageRawElTable(el)) return

      const rt: AutoFitRuntime = { lastWidth: 0, lastDataLen: -1, lastColCount: -1 }
      runtimeMap.set(instance, rt)

      if (typeof ResizeObserver !== 'undefined') {
        rt.ro = new ResizeObserver(() => scheduleRawAutoFit(instance, false))
        rt.ro.observe(el)
      }
      scheduleRawAutoFit(instance, true)
    },
    updated() {
      const instance = getCurrentInstance() as ElTableInternal | null
      if (!instance || instance.type?.name !== 'ElTable') return
      if (!runtimeMap.has(instance)) return
      scheduleRawAutoFit(instance, false)
    },
    beforeUnmount() {
      const instance = getCurrentInstance() as ElTableInternal | null
      if (!instance || instance.type?.name !== 'ElTable') return
      const rt = runtimeMap.get(instance)
      if (!rt) return
      rt.ro?.disconnect()
      if (rt.frame !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rt.frame)
      }
      runtimeMap.delete(instance)
    },
  })
}
