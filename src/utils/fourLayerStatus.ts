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
  /** 结果有效态：来自 ResultVersion 权威事实；无证据时保持 null/undefined，不得由执行态推断 */
  resultVersionStatus?: string | null
  hasEffectiveResult?: boolean | null
  /** 交付确认态：来自 DispatchRecord + Receipt 权威事实 */
  dispatchStatus?: string | null
  receiptStatus?: string | null
  /** 仅当明确知晓无需外部交付时传 false；未知时传 undefined 显示“未采集/未知” */
  requiresExternalDelivery?: boolean
  /** 业务日日结态：来自 BatchDay.dayStatus 权威事实；无证据时传 null/undefined */
  batchDayStatus?: string | null
}

function norm(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : ''
}

/** 判定「交付确认」维度：严格区分“已发出待回执”与“对方已签收”，缺证据时显式标为未知。 */
export function resolveDeliveryAckDimension(
  dispatchStatus?: string | null,
  receiptStatus?: string | null,
  requiresExternalDelivery?: boolean,
): FourLayerDimension {
  const ds = norm(dispatchStatus)
  const rs = norm(receiptStatus)

  if (requiresExternalDelivery === false && !ds && !rs) {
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
    statusTextKey:
      requiresExternalDelivery === true
        ? 'fourLayer.deliveryNotStarted'
        : 'fourLayer.unknownEvidence',
    tone: 'muted',
  }
}

/** 构建「执行完成 / 结果有效 / 交付确认 / 日结完成」四层独立业务状态模型；缺权威证据时显式未知，禁止跨层推断。 */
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
          : exec
            ? {
                key: 'execution',
                labelKey: 'fourLayer.dimExecution',
                statusTextKey: 'fourLayer.execPending',
                tone: 'muted',
              }
            : {
                key: 'execution',
                labelKey: 'fourLayer.dimExecution',
                statusTextKey: 'fourLayer.unknownEvidence',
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
        : rv === 'CANDIDATE' || rv === 'PENDING' || input.hasEffectiveResult === false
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
              statusTextKey: 'fourLayer.unknownEvidence',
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
              statusTextKey: 'fourLayer.unknownEvidence',
              tone: 'muted',
            }

  return [execution, result, delivery, settlement]
}
