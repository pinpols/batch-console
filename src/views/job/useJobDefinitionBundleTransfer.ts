import { ref, watch, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import { jobApi, type JobBundlePayload } from '@/api/job'
import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'
import { parseJsonSafe } from '@/utils/safeJson'
import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
import { useAuthStore } from '@/stores/auth'
import { useTenantStore } from '@/stores/tenant'
import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
import { assessBatchInitOutcome } from '@/utils/batchInitOutcome'
import { clearConfigBatchRecovery } from '@/utils/configBatchRecovery'
import { downloadJson } from '@/utils/download'
import { useJobBundleRecovery } from './useJobBundleRecovery'

type TranslateFn = (key: string, params?: Record<string, unknown>) => string

export interface UseJobDefinitionBundleTransferOptions {
  canManageSystem: Ref<boolean>
  canWriteSystem: Ref<boolean>
  getFilterTenantId: () => string
  refetch: () => Promise<unknown> | unknown
  t: TranslateFn
}

/** 作业定义列表页的 Bundle 导入、导出与提交恢复状态。 */
export function useJobDefinitionBundleTransfer(options: UseJobDefinitionBundleTransferOptions) {
  const { canManageSystem, canWriteSystem, getFilterTenantId, refetch, t } = options
  const tenant = useTenantStore()
  const auth = useAuthStore()

  const exportingJobCode = ref('')
  const bundleImportVisible = ref(false)
  const bundleImportJson = ref('')
  const bundleImportTargets = ref<string[]>([])
  const bundleImportMode = ref<'SKIP_EXISTING' | 'UPSERT'>('UPSERT')
  const bundleImportDryRun = ref(false)
  const bundleImportSaving = ref(false)
  const bundleImportScope = useTenantRequestScope()

  const {
    recoveryCommands,
    recoveryStorageBlocked,
    recoveryLoadingKey,
    recoveryCurrent,
    recoveryKindLabel,
    headerTenant,
    refreshRecoveryCommands,
    prepareRecovery,
    checkRecovery,
    canStopRecovery,
    stopTrackingRecovery,
    acknowledgeRecovery,
  } = useJobBundleRecovery()

  let bundleImportRevision = 0
  // 输入、主体或权限曾经变化即使旧响应失效，关闭后重开的面板属于另一会话。
  watch(
    [
      bundleImportVisible,
      bundleImportJson,
      bundleImportTargets,
      bundleImportMode,
      bundleImportDryRun,
      () => auth.userInfo?.userId ?? auth.userInfo?.username,
      canWriteSystem,
    ],
    () => {
      bundleImportRevision += 1
    },
    { deep: true, flush: 'sync' },
  )

  function openBundleImport() {
    if (!canWriteSystem.value) return
    bundleImportJson.value = ''
    bundleImportTargets.value = [tenant.tenantId]
    bundleImportMode.value = 'UPSERT'
    bundleImportDryRun.value = false
    bundleImportVisible.value = true
  }

  async function submitBundleImport() {
    // 防重复提交（快速连点或网络抖动）
    if (bundleImportSaving.value || !bundleImportVisible.value || !canWriteSystem.value) return
    const sourceTenant = tenant.tenantId?.trim()
    if (!sourceTenant) {
      ElMessage.warning(t('jobDefinitionList.bundleImportNoSourceTenant'))
      return
    }
    const trimmedTargets = bundleImportTargets.value.map((x) => x?.trim())
    const nonBlankTargets = trimmedTargets.filter(Boolean)
    const targets = Array.from(new Set(nonBlankTargets)) as string[]
    if (!targets.length) {
      ElMessage.warning(t('jobDefinitionList.bundleImportNoTargetTenant'))
      return
    }
    let parsed: Record<string, unknown>
    try {
      parsed = parseJsonSafe(bundleImportJson.value) as Record<string, unknown>
    } catch {
      ElMessage.error(t('jobDefinitionList.bundleImportBadJson'))
      return
    }
    // 导出文件可能是 { tenantId, jobCode, summary, bundle } 包装结构，解包后与向导页保持一致。
    const bundle = (parsed?.bundle ??
      (parsed?.data as Record<string, unknown>)?.bundle ??
      parsed ??
      {}) as JobBundlePayload
    const scope = bundleImportScope.begin()
    const revision = bundleImportRevision
    const dryRun = bundleImportDryRun.value
    const expectedHeader = headerTenant()
    const authSession = currentAuthSession()
    if (!isSharedAuthRevisionCurrent()) return
    const isCurrent = () =>
      bundleImportScope.isCurrent(scope) &&
      revision === bundleImportRevision &&
      headerTenant() === expectedHeader &&
      currentAuthSession() === authSession &&
      isSharedAuthRevisionCurrent()
    bundleImportSaving.value = true
    try {
      const command = dryRun ? null : prepareRecovery('JOB_BUNDLE_IMPORT', sourceTenant)
      if (!dryRun && !command) return
      const payload = {
        tenantId: sourceTenant,
        targetTenantIds: targets,
        mode: bundleImportMode.value,
        dryRun,
        bundle,
      }
      const response = command
        ? await jobApi.importBundle(payload, command.key)
        : await jobApi.importBundle(payload)
      if (!isCurrent()) return
      const outcome = assessBatchInitOutcome(response.result)
      if (!outcome.fullySuccessful) {
        const failedTenants = outcome.failedTenantIds.length
          ? outcome.failedTenantIds.join(', ')
          : targets.join(', ')
        ElMessage.error(t('jobDefinitionList.bundleImportFailed', { tenants: failedTenants }))
        return
      }
      if (command) {
        if (!clearConfigBatchRecovery(command)) {
          ElMessage.warning(t('configBatchRecovery.cleanupFailed'))
        }
        refreshRecoveryCommands()
      }
      ElMessage.success(
        dryRun
          ? t('jobDefinitionList.bundleImportDryRunDone', { n: targets.length })
          : t('jobDefinitionList.bundleImportDone', { n: targets.length }),
      )
      bundleImportVisible.value = false
      void refetch()
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      if (!dryRun && isCurrent() && (isConsoleServiceUnavailable(error) || status === 409)) {
        ElMessage.warning(t('jobDefinitionList.bundleImportUnknownOutcome'))
      }
      throw error
    } finally {
      bundleImportSaving.value = false
    }
  }

  async function exportBundle(row: ConsoleJobDefinitionResponse) {
    if (!canManageSystem.value) return
    exportingJobCode.value = row.jobCode
    try {
      const payload = await jobApi.exportBundle(
        row.tenantId || getFilterTenantId() || tenant.tenantId,
        row.jobCode,
      )
      downloadJson(payload, `job-bundle-${row.jobCode}.json`)
      ElMessage.success(t('jobDefinitionList.exportBundleSuccess', { code: row.jobCode }))
    } finally {
      exportingJobCode.value = ''
    }
  }

  return {
    exportingJobCode,
    bundleImportVisible,
    bundleImportJson,
    bundleImportTargets,
    bundleImportMode,
    bundleImportDryRun,
    bundleImportSaving,
    recoveryCommands,
    recoveryStorageBlocked,
    recoveryLoadingKey,
    recoveryCurrent,
    recoveryKindLabel,
    checkRecovery,
    canStopRecovery,
    stopTrackingRecovery,
    acknowledgeRecovery,
    openBundleImport,
    submitBundleImport,
    exportBundle,
  }
}
