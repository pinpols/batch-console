import type { ConsoleCompensationCommandStatusResponse } from '@/api/instance'

export type RerunCommandReceipt =
  | {
      kind: 'materialized'
      commandNo: string
      newJobInstanceId: number
      newInstanceNo?: string | null
      commandStatus: string
    }
  | {
      kind: 'failed'
      commandNo: string
      commandStatus: string
      errorCode?: string | null
      errorMessage?: string | null
    }
  | {
      kind: 'pending'
      commandNo: string
      commandStatus?: string
    }
  | {
      kind: 'accepted'
      commandNo: ''
    }

const FAILED_COMMAND_STATUSES = new Set(['FAILED', 'REJECTED', 'CANCELED', 'CANCELLED', 'ERROR'])

export interface ResolveRerunReceiptOptions {
  commandNo: string | null | undefined
  tenantId: string
  isCurrent: () => boolean
  fetchStatus: (
    commandNo: string,
    tenantId?: string,
  ) => Promise<ConsoleCompensationCommandStatusResponse>
  maxAttempts?: number
  pollIntervalMs?: number
  delay?: (ms: number) => Promise<void>
}

function defaultDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * 短轮询重跑命令回执：
 * - 一旦后端落库并返回 newJobInstanceId，立即返回 materialized，支持直达新实例详情；
 * - 命令进入终态失败时如实返回 failed，避免误报成功；
 * - 租户/页面上下文变化立即中止，避免串租户提示；
 * - 短窗口内仍在异步队列中时返回 pending（携带 commandNo），由调用方回落至业务日列表追踪。
 */
export async function resolveRerunCommandReceipt(
  options: ResolveRerunReceiptOptions,
): Promise<RerunCommandReceipt | null> {
  const normalizedCommandNo = typeof options.commandNo === 'string' ? options.commandNo.trim() : ''
  if (!normalizedCommandNo) {
    return { kind: 'accepted', commandNo: '' }
  }
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4)
  const pollIntervalMs = Math.max(0, options.pollIntervalMs ?? 350)
  const sleep = options.delay ?? defaultDelay
  let lastStatus: string | undefined

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (!options.isCurrent()) return null
    try {
      const receipt = await options.fetchStatus(normalizedCommandNo, options.tenantId)
      if (!options.isCurrent()) return null
      lastStatus = receipt.commandStatus
      if (
        typeof receipt.newJobInstanceId === 'number' &&
        Number.isSafeInteger(receipt.newJobInstanceId) &&
        receipt.newJobInstanceId > 0
      ) {
        return {
          kind: 'materialized',
          commandNo: normalizedCommandNo,
          newJobInstanceId: receipt.newJobInstanceId,
          newInstanceNo: receipt.newInstanceNo ?? null,
          commandStatus: receipt.commandStatus,
        }
      }
      const upperStatus = (receipt.commandStatus ?? '').toUpperCase()
      if (FAILED_COMMAND_STATUSES.has(upperStatus)) {
        return {
          kind: 'failed',
          commandNo: normalizedCommandNo,
          commandStatus: receipt.commandStatus,
          errorCode: receipt.errorCode ?? null,
          errorMessage: receipt.errorMessage ?? null,
        }
      }
    } catch {
      if (!options.isCurrent()) return null
    }
    if (attempt + 1 < maxAttempts && pollIntervalMs > 0) {
      await sleep(pollIntervalMs)
    }
  }

  if (!options.isCurrent()) return null
  return {
    kind: 'pending',
    commandNo: normalizedCommandNo,
    commandStatus: lastStatus,
  }
}
