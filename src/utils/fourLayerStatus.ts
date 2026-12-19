export type FourLayerTone = 'success' | 'warning' | 'danger' | 'info' | 'muted'

export interface FourLayerDimension {
  key: 'execution' | 'result' | 'delivery' | 'settlement'
  labelKey: string
  statusTextKey: string
  tone: FourLayerTone
  hintKey?: string
}

export interface FourLayerStatusInput {
  /** 执行态：JobInstance.instanceStatus / WorkflowRun.runStatus */
  executionStatus?: string | null
  /** 结果有效态：ResultVersion.status / effectiveVersion 是否生效 */
  resultVersionStatus?: string | null
  hasEffectiveResult?: boolean | null
  /** 交付确认态：Dispatch.dispatchStatus + Receipt.receiptStatus */
  dispatchStatus?: string | null
  receiptStatus?: string | null
  requiresExternalDelivery?: boolean
  /** 业务日日结态：BatchDay.dayStatus */
  batchDayStatus?: string | null
}

function norm(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : ''
}

/** 判定「交付确认」维度：严格区分“已发出待回执”与“对方已签收”，杜绝把 SENT+PENDING 误读为已签收。 */
export function resolveDeliveryAckDimension(
  dispatchStatus?: string | null,
  receiptStatus?: string | null,
  requiresExternalDelivery = true,
): FourLayerDimension {
  const ds = norm(dispatchStatus)
  const rs = norm(receiptStatus)

  if (!requiresExternalDelivery && !ds && !rs) {
    return {
      key: 'delivery',
      labelKey: 'fourLayer.dimDelivery',
      statusTextKey: 'fourLayer.deliveryNotApplicable',
      tone: 'muted',
    }
  }
  if (rs === 'ACKED' || rs === 'ACCEPTED' || rs === 'CONFIRMED' || rs === 'SUCCESS') {
    return {
      key: 'delivery',
      labelKey: 'fourLayer.dimDelivery',
      statusTextKey: 'fourLayer.deliveryAcked',
      tone: 'success',
    }
  }
  if (rs === 'REJECTED' || rs === 'NACK' || rs === 'FAILED' || ds === 'FAILED') {
    return {
      key: 'delivery',
      labelKey: 'fourLayer.dimDelivery',
      statusTextKey: 'fourLayer.deliveryFailed',
      tone: 'danger',
      hintKey: 'fourLayer.deliveryFailedHint',
    }
  }
  if (ds === 'SENT' || ds === 'DISPATCHED' || ds === 'SUCCESS') {
    return {
      key: 'delivery',
      labelKey: 'fourLayer.dimDelivery',
      statusTextKey: 'fourLayer.deliverySentPendingAck',
      tone: 'warning',
      hintKey: 'fourLayer.deliverySentPendingAckHint',
    }
  }
  if (ds === 'PENDING' || ds === 'SENDING' || ds === 'RETRYING') {
    return {
      key: 'delivery',
      labelKey: 'fourLayer.dimDelivery',
      statusTextKey: 'fourLayer.deliveryInProgress',
      tone: 'info',
    }
  }
  return {
    key: 'delivery',
    labelKey: 'fourLayer.dimDelivery',
    statusTextKey: 'fourLayer.deliveryNotStarted',
    tone: 'muted',
  }
}

/** 构建「执行完成 / 结果有效 / 交付确认 / 日结完成」四层独立业务状态模型。 */
export function buildFourLayerStatuses(input: FourLayerStatusInput): FourLayerDimension[] {
  const exec = norm(input.executionStatus)
  const execution: FourLayerDimension =
    exec === 'SUCCESS' || exec === 'SUCCEEDED' || exec === 'COMPLETED'
      ? {
          key: 'execution',
          labelKey: 'fourLayer.dimExecution',
          statusTextKey: 'fourLayer.execDone',
          tone: 'success',
        }
      : exec === 'FAILED' || exec === 'ERROR' || exec === 'TERMINATED' || exec === 'CANCELLED'
        ? {
            key: 'execution',
            labelKey: 'fourLayer.dimExecution',
            statusTextKey: 'fourLayer.execFailed',
            tone: 'danger',
          }
        : exec === 'RUNNING' || exec === 'DISPATCHING' || exec === 'RETRYING'
          ? {
              key: 'execution',
              labelKey: 'fourLayer.dimExecution',
              statusTextKey: 'fourLayer.execRunning',
              tone: 'info',
            }
          : {
              key: 'execution',
              labelKey: 'fourLayer.dimExecution',
              statusTextKey: 'fourLayer.execPending',
              tone: 'muted',
            }

  const rv = norm(input.resultVersionStatus)
  const result: FourLayerDimension =
    rv === 'EFFECTIVE' || rv === 'ACTIVE' || input.hasEffectiveResult === true
      ? {
          key: 'result',
          labelKey: 'fourLayer.dimResult',
          statusTextKey: 'fourLayer.resultEffective',
          tone: 'success',
        }
      : rv === 'SUPERSEDED' || rv === 'REVOKED' || rv === 'INVALIDATED'
        ? {
            key: 'result',
            labelKey: 'fourLayer.dimResult',
            statusTextKey: 'fourLayer.resultSuperseded',
            tone: 'warning',
          }
        : execution.tone === 'success'
          ? {
              key: 'result',
              labelKey: 'fourLayer.dimResult',
              statusTextKey: 'fourLayer.resultPendingEffective',
              tone: 'warning',
              hintKey: 'fourLayer.resultPendingEffectiveHint',
            }
          : {
              key: 'result',
              labelKey: 'fourLayer.dimResult',
              statusTextKey: 'fourLayer.resultNotProduced',
              tone: 'muted',
            }

  const delivery = resolveDeliveryAckDimension(
    input.dispatchStatus,
    input.receiptStatus,
    input.requiresExternalDelivery,
  )

  const day = norm(input.batchDayStatus)
  const settlement: FourLayerDimension =
    day === 'SETTLED' || day === 'CLOSED'
      ? {
          key: 'settlement',
          labelKey: 'fourLayer.dimSettlement',
          statusTextKey: 'fourLayer.settlementDone',
          tone: 'success',
        }
      : day === 'CUTOFF' || day === 'REOPENED'
        ? {
            key: 'settlement',
            labelKey: 'fourLayer.dimSettlement',
            statusTextKey: 'fourLayer.settlementCutoff',
            tone: 'warning',
          }
        : day === 'OPEN'
          ? {
              key: 'settlement',
              labelKey: 'fourLayer.dimSettlement',
              statusTextKey: 'fourLayer.settlementOpen',
              tone: 'info',
            }
          : {
              key: 'settlement',
              labelKey: 'fourLayer.dimSettlement',
              statusTextKey: 'fourLayer.settlementUnknown',
              tone: 'muted',
            }

  return [execution, result, delivery, settlement]
}
