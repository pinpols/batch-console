import type { QueryClient } from '@tanstack/vue-query'
import {
  governanceApi,
  type GovernanceBatchWindowSavePayload,
  type GovernanceCalendarSavePayload,
} from '@/api/governance'

/**
 * 统一的业务日历创建入口（资源管理与作业向导现场创建共用）：
 * 规范化 calendarCode/tenantId，调用创建接口并失效对应租户的元数据缓存。
 */
export async function createGovernanceCalendar(
  payload: GovernanceCalendarSavePayload,
  queryClient: QueryClient | null,
): Promise<string> {
  const submittedCode = (payload.calendarCode ?? '').trim()
  const normalized: GovernanceCalendarSavePayload = {
    ...payload,
    calendarCode: submittedCode,
  }
  const created = await governanceApi.createCalendar(normalized)
  const finalCode = created?.calendarCode || submittedCode
  if (queryClient && normalized.tenantId) {
    void queryClient.invalidateQueries({
      queryKey: ['console-meta', 'calendars', normalized.tenantId],
    })
  }
  return finalCode
}

/**
 * 统一的批次窗口创建入口（资源管理与作业向导现场创建共用）：
 * 规范化 windowCode/tenantId，调用创建接口并失效对应租户的元数据缓存。
 */
export async function createGovernanceBatchWindow(
  payload: GovernanceBatchWindowSavePayload,
  queryClient: QueryClient | null,
): Promise<string> {
  const submittedCode = (payload.windowCode ?? '').trim()
  const normalized: GovernanceBatchWindowSavePayload = {
    ...payload,
    windowCode: submittedCode,
  }
  const created = await governanceApi.createBatchWindow(normalized)
  const finalCode = created?.windowCode || submittedCode
  if (queryClient && normalized.tenantId) {
    void queryClient.invalidateQueries({
      queryKey: ['console-meta', 'windows', normalized.tenantId],
    })
  }
  return finalCode
}
