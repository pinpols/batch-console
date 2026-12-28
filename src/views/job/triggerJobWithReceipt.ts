import type { Router } from 'vue-router'
import { jobApi } from '@/api/job'
import { workflowApi } from '@/api/workflow'
import { showCreateSuccess } from '@/composables/useCreateSuccess'
import { ROUTE_PATHS } from '@/constants/routes'
import { todayBusinessDate } from '@/utils/datetime'

export interface TriggerJobWithReceiptOptions {
  workflowDefinitionId: number
  tenantId: string
  jobCode: string
  payload: Record<string, unknown>
  router: Router
  t: (key: string, params?: Record<string, unknown>) => string
  /** 可选上下文失效守卫（例如详情页切作业或切租户时中断后续提示） */
  isCurrent?: () => boolean
  /** 点击查看运行前的清理回调（例如关闭列表抽屉） */
  onBeforeNavigate?: () => void
}

/**
 * 作业列表与作业详情共用的手动触发执行与回执提示：
 * - 统一注入幂等键并尝试通过 triggerStatus 取回本次 traceId 与 bizDate
 * - 统一以 exactJobCode + (traceId | bizDate) + range=all 定位本次运行，杜绝两处反馈口径漂移
 */
export async function triggerJobWithReceipt(opts: TriggerJobWithReceiptOptions): Promise<void> {
  const idempotencyKey =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `job-trigger-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

  const requestReceipt = await jobApi.trigger(
    opts.workflowDefinitionId,
    opts.tenantId,
    opts.payload,
    idempotencyKey,
  )
  if (opts.isCurrent && !opts.isCurrent()) return

  const triggerStatus =
    opts.workflowDefinitionId > 0
      ? await workflowApi
          .triggerStatus(opts.workflowDefinitionId, opts.tenantId, idempotencyKey)
          .catch(() => null)
      : null
  if (opts.isCurrent && !opts.isCurrent()) return

  const traceId = triggerStatus?.traceId?.trim() || ''
  const bizDate = triggerStatus?.bizDate?.trim() || todayBusinessDate()
  const receiptSuffix =
    typeof requestReceipt === 'string' && requestReceipt.trim() ? ` (${requestReceipt.trim()})` : ''

  showCreateSuccess({
    title: opts.t('jobDefinitionList.triggerSuccessTitle'),
    message: `${opts.t('jobDefinitionList.triggerSuccessMessage', { code: opts.jobCode })}${receiptSuffix}`,
    primary: {
      label: opts.t('jobDefinitionList.triggerSuccessPrimary'),
      onClick: () => {
        opts.onBeforeNavigate?.()
        void opts.router.push({
          path: ROUTE_PATHS.jobInstances,
          query: {
            exactJobCode: opts.jobCode,
            ...(traceId ? { traceId } : { bizDate }),
            range: 'all',
          },
        })
      },
    },
    secondary: { label: opts.t('jobDefinitionList.triggerSuccessSecondary') },
  })
}
