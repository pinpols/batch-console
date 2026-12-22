import { onScopeDispose } from 'vue'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { useListLoadState } from '@/composables/useListLoadState'
import { completeListTaskPhase, currentTaskPath } from '@/utils/taskPerformance'

export interface LatestListLoadOptions {
  /** 默认 true；平台级列表传 false，只校验请求版本与组件生命周期 */
  tenantScoped?: boolean
  /** 默认 true；辅助汇总等非主列表请求传 false，避免提前完成当前任务阶段度量 */
  reportTaskPerformance?: boolean
}

export interface LatestListLoadConfig {
  /** 当前请求失败时是否向上抛出，默认 true */
  rethrow?: boolean
  /** 当前请求失败时的额外处理（仅当前请求触发） */
  onError?: (error: unknown) => void
}

export interface LatestLoadContext {
  tenantId: string
}

/**
 * 列表最后一次请求守卫：组合租户请求作用域与加载/错误状态。
 *
 * - 每次 load 固定租户快照并自增请求版本，旧请求的成功/失败均被丢弃
 * - 仅在仍为最新且作用域有效时提交结果、写入错误与结束加载态
 * - 组件卸载后请求自动失效
 * - 平台级列表(tenantScoped=false)不校验租户，只校验请求版本与生命周期
 */
export function useLatestListLoad(options?: LatestListLoadOptions) {
  const tenantScoped = options?.tenantScoped ?? true
  const reportTaskPerformance = options?.reportTaskPerformance ?? true
  const tenantScope = tenantScoped ? useTenantRequestScope() : null
  const { loading, error, run } = useListLoadState()
  let revision = 0
  let disposed = false

  onScopeDispose(() => {
    disposed = true
    revision += 1
  })

  /** 主动使在途请求失效并释放本次加载态（无后继请求时） */
  function invalidate(): void {
    revision += 1
    if (loading.value) loading.value = false
  }

  async function load<T>(
    request: (context: LatestLoadContext) => Promise<T>,
    commit: (result: T) => void,
    config?: LatestListLoadConfig,
  ): Promise<boolean> {
    const scope = tenantScope ? tenantScope.begin() : null
    if (scope && !scope.tenantId) return false
    const taskPath = currentTaskPath()
    revision += 1
    const currentRevision = revision
    const isCurrent = () =>
      !disposed &&
      currentRevision === revision &&
      (!scope || (tenantScope ? tenantScope.isCurrent(scope) : false))
    const context: LatestLoadContext = { tenantId: scope?.tenantId ?? '' }

    try {
      const outcome = await run(async () => {
        const result = await request(context)
        if (!isCurrent()) return false
        // 有效性确认后才提交数据，旧请求不得改写新结果
        commit(result)
        if (reportTaskPerformance) completeListTaskPhase('success', taskPath)
        return true
      }, isCurrent)
      return outcome === true
    } catch (err) {
      // 失效请求的失败静默丢弃，不影响新请求的错误与加载状态
      if (!isCurrent()) {
        // 无后继请求时释放本次加载状态；已有新请求时不覆盖新请求的 loading
        if (disposed || revision === currentRevision) loading.value = false
        return false
      }
      if (reportTaskPerformance) completeListTaskPhase('failure', taskPath)
      config?.onError?.(err)
      if (config?.rethrow ?? true) throw err
      return false
    } finally {
      // 失效且无后继请求的成功路径同样释放加载状态
      if (!isCurrent() && (disposed || revision === currentRevision)) loading.value = false
    }
  }

  return { loading, error, load, invalidate }
}
