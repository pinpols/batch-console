import { ElMessage, ElMessageBox } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { resolveTenantSwitchNavigation } from './tenantSwitchRoutePolicy'

export interface TenantSwitchOptions {
  /** 调用方即将主动跳转到显式目标路由（如平台总览下钻），跳过默认路由回落 */
  skipRouteAdjust?: boolean
}

/**
 * 统一的交互式切租户编排器（严格按原子生命周期执行）：
 * 1. 检查未保存草稿与 ABA 保护；
 * 2. 暂停旧页面加载（tenantSwitching=true），在写入新 tenantId 前先离开旧详情页并清理 URL 对象上下文；
 *    若路由导航被取消/中止，立即恢复原状态并终止切换，不改动 tenantId；
 * 3. 写入目标 tenantId，等待 auth.fetchMe() 核实目标权限；
 * 4. 权限就绪后清除 tenantSwitching 放行目标页一次性加载；
 * 5. 权限刷新失败时返回 false 并保持 tenantSwitchError（阻断业务数据加载与写入），提供持久的重试与返回原租户恢复入口。
 */
export function useTenantSwitch() {
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { t } = useI18n({ useScope: 'global' })
  let route: ReturnType<typeof useRoute> | null = null
  let router: ReturnType<typeof useRouter> | null = null
  try {
    route = useRoute()
    router = useRouter()
  } catch {
    route = null
    router = null
  }

  async function switchTenant(id: string, options?: TenantSwitchOptions): Promise<boolean> {
    if (tenant.tenantSwitching) return false
    const previousTenantId = tenant.tenantId
    const nextTenantId = typeof id === 'string' ? id.trim() : ''
    let switchingLocked = false
    const switched = await tenant.requestTenantSwitch(
      id,
      async () => {
        try {
          await ElMessageBox.confirm(
            t('dirtyForm.tenantSwitchMessage'),
            t('dirtyForm.confirmTitle'),
            {
              type: 'warning',
              confirmButtonText: t('dirtyForm.confirmDiscard'),
              cancelButtonText: t('dirtyForm.cancelDiscard'),
            },
          )
          return true
        } catch {
          return false
        }
      },
      () => ElMessage.warning(t('dirtyForm.tenantSwitchDraftChanged')),
      {
        beforeCommit: async () => {
          tenant.setTenantSwitching(true)
          switchingLocked = true
          if (
            !options?.skipRouteAdjust &&
            route &&
            router &&
            typeof router.replace === 'function'
          ) {
            const nextNav = resolveTenantSwitchNavigation(
              route.path,
              (route.query ?? {}) as Record<string, unknown>,
            )
            if (nextNav) {
              const navResult = await router.replace(nextNav)
              // Vue Router 导航被守卫取消/中止时返回 NavigationFailure 对象（不抛异常），必须终止租户切换
              if (navResult) {
                tenant.setTenantSwitching(false)
                switchingLocked = false
                return false
              }
            }
          }
          return true
        },
      },
    )
    if (!switched) {
      if (switchingLocked) tenant.setTenantSwitching(false)
      return false
    }

    try {
      await auth.fetchMe()
      tenant.clearTenantSwitchError()
      return true
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[tenant-switch] fetchMe failed:', err)
      tenant.setTenantSwitchError({ targetTenantId: nextTenantId, previousTenantId })
      ElMessage.warning(t('nav.switchTenantRefreshFailed'))
      return false
    } finally {
      tenant.setTenantSwitching(false)
    }
  }

  /** 权限刷新失败后重试拉取当前租户权限。 */
  async function retryTenantSwitchAuth(): Promise<boolean> {
    if (tenant.tenantSwitching) return false
    tenant.setTenantSwitching(true)
    try {
      await auth.fetchMe()
      tenant.clearTenantSwitchError()
      return true
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[tenant-switch] retry fetchMe failed:', err)
      ElMessage.warning(t('nav.switchTenantRefreshFailed'))
      return false
    } finally {
      tenant.setTenantSwitching(false)
    }
  }

  /** 权限刷新失败后回退到仍有权限的原租户；若回退目标的权限刷新再次失败，按当前实际租户更新横幅，避免自相矛盾。 */
  async function revertTenantSwitch(): Promise<boolean> {
    const err = tenant.tenantSwitchError
    if (!err?.previousTenantId || tenant.tenantSwitching) return false
    const revertTarget = err.previousTenantId
    tenant.setTenantSwitching(true)
    try {
      tenant.setTenantId(revertTarget)
      await auth.fetchMe()
      tenant.clearTenantSwitchError()
      return true
    } catch (revertErr) {
      if (import.meta.env.DEV) console.warn('[tenant-switch] revert fetchMe failed:', revertErr)
      tenant.setTenantSwitchError({ targetTenantId: revertTarget, previousTenantId: '' })
      ElMessage.warning(t('nav.switchTenantRefreshFailed'))
      return false
    } finally {
      tenant.setTenantSwitching(false)
    }
  }

  return { switchTenant, retryTenantSwitchAuth, revertTenantSwitch }
}
