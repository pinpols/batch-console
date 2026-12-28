import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { useTenantStore } from '@/stores/tenant'

function tryUseAppStore(): ReturnType<typeof useAppStore> | null {
  try {
    return useAppStore()
  } catch {
    return null
  }
}

function tryUseTenantStore(): ReturnType<typeof useTenantStore> | null {
  try {
    return useTenantStore()
  } catch {
    return null
  }
}

/**
 * 统一维护期写操作守卫。
 *
 * 页面用 `writesFrozen` 绑定写按钮，事件处理器再调用 `ensureWriteAvailable()`；
 * Axios 拦截器仍保留最终兜底，防止漏接页面把请求发到后端。
 */
export function useWriteAvailability() {
  const app = tryUseAppStore()
  const tenant = tryUseTenantStore()
  const { t } = useI18n({ useScope: 'global' })

  const tenantUnverified = computed(() =>
    Boolean(tenant?.tenantSwitching || tenant?.tenantSwitchError),
  )
  const writesFrozen = computed(() => Boolean(app?.writesFrozen || tenantUnverified.value))
  const disabledReason = computed(() => {
    if (tenantUnverified.value) return t('nav.switchTenantRefreshFailed')
    return app?.writesFrozen ? t('maintenance.writeBlocked') : undefined
  })

  function ensureWriteAvailable(): boolean {
    if (!writesFrozen.value) return true
    ElMessage.warning(disabledReason.value || t('maintenance.writeBlocked'))
    return false
  }

  return { writesFrozen, disabledReason, ensureWriteAvailable }
}
