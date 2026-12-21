const opsClarity = {
  fourLayer: {
    stripAria: 'Four-layer operational status',
    dimExecution: 'Execution',
    dimResult: 'Result validity',
    dimDelivery: 'Delivery ack',
    dimSettlement: 'Batch-day settlement',
    execDone: 'Executed',
    execRunning: 'Running',
    execFailed: 'Failed',
    execPending: 'Not started',
    resultEffective: 'Effective',
    resultPendingEffective: 'Produced (pending effective)',
    resultPendingEffectiveHint:
      'Execution succeeded, but the result version is not yet effective for downstream use.',
    resultSuperseded: 'Superseded / revoked',
    resultNotProduced: 'Pending',
    deliveryAcked: 'Recipient acked',
    deliverySentPendingAck: 'Sent (awaiting receipt)',
    deliverySentPendingAckHint:
      'Dispatch was sent while receipt is still PENDING. Do not treat as recipient-acknowledged yet.',
    deliveryInProgress: 'Sending',
    deliveryFailed: 'Delivery failed / rejected',
    deliveryFailedHint: 'Verify external outcome via the recovery playbook before any resend.',
    deliveryNotStarted: 'Not dispatched',
    deliveryNotApplicable: 'No external delivery',
    settlementDone: 'Settled',
    settlementCutoff: 'Cutoff / replay',
    settlementOpen: 'Open (unsettled)',
    settlementUnknown: 'No batch day',
    unknownEvidence: 'Unknown (no evidence)',
    filterAll: 'All dispatches',
    filterSentPendingAck: 'Sent (awaiting receipt)',
    filterAcked: 'Recipient acked',
    filterFailed: 'Delivery failed',
    colDeliveryAck: 'Delivery confirmation',
  },
  recoveryPlaybook: {
    sectionTitle: 'Recovery playbook',
    sectionSub: 'Generated from 8 standard platform exception recovery rules',
    forbidBlindRetry: 'Do not blindly retry/resend',
    labelVerifyFirst: 'Verify first',
    labelAction: 'Recommended action',
    labelImpact: 'Impact scope',
    risk: {
      high: 'High risk',
      medium: 'Medium risk',
      low: 'Low risk',
    },
    externalUnknownTitle: 'External outcome unknown / timeout',
    externalUnknownVerify:
      'Check recipient receipt status, channel receipt log, or reconcile by externalRequestId first.',
    externalUnknownAction:
      'Resend with a new idempotency key only after confirming non-receipt; otherwise record the receipt.',
    externalUnknownImpact: 'Blind resend may cause duplicate external files or double accounting.',
    receiptPendingTitle: 'Sent awaiting receipt / cross-day pending receipt',
    receiptPendingVerify:
      'Verify dispatch timestamp, receipt timeout window, and cross-day open receipts.',
    receiptPendingAction:
      'Await or poll recipient receipt; if resending, keep the original attempt isolated.',
    receiptPendingImpact:
      'Cannot be marked recipient-acknowledged before receipt; batch-day settlement remains open.',
    lateReceiptTitle: 'Late receipt / stale attempt conflict',
    lateReceiptVerify:
      'Compare attempt and externalRequestId on the receipt against the latest active dispatch.',
    lateReceiptAction:
      'Ignore late receipts from superseded attempts; honor only the receipt bound to the latest attempt.',
    lateReceiptImpact:
      'Without attempt/requestId isolation, late receipts can overwrite the latest delivery state.',
    fileMissingTitle: 'Upstream file missing / incomplete file group',
    fileMissingVerify:
      'Inspect missing file names, business date, and inbound channel in Arrival Groups.',
    fileMissingAction:
      'Ask upstream to deliver or upload manually in File Center; workflow starts once all files arrive.',
    fileMissingImpact: 'Downstream workflows remain waiting and may compress the cutoff window.',
    partialFailTitle: 'Partial partition failure',
    partialFailVerify:
      'Inspect failed partition list and confirm succeeded partitions have no dirty writes.',
    partialFailAction:
      'Use "Retry failed partitions" instead of re-running already succeeded partitions.',
    partialFailImpact: 'Scoped to failed partitions only; targeted retry minimizes recovery time.',
    capacityLockTitle: 'Worker capacity saturated / lease or lock conflict',
    capacityLockVerify: 'Check worker slot utilization, queue backlog, and any stale leases.',
    capacityLockAction:
      'Release stale leases or stagger schedules; scale workers or evaluate intake backpressure.',
    capacityLockImpact: 'Increases drain latency and can cascade into SLA warnings across jobs.',
    configMismatchTitle: 'Config template / field mapping / validation mismatch',
    configMismatchVerify:
      'Inspect validation errors to locate the exact sheet, row, column, or rule.',
    configMismatchAction:
      'Fix the config package or template and publish a new version before re-running.',
    configMismatchImpact:
      'Retrying under the same invalid config will fail again and create alert noise.',
    batchDayClosedTitle: 'Batch day cutoff or settled',
    batchDayClosedVerify:
      'Verify current dayStatus (CUTOFF / SETTLED) and closure reason in Batch Day Governance.',
    batchDayClosedAction:
      'Follow controlled reopen or batch-day replay approval; never bypass settlement gates.',
    batchDayClosedImpact:
      'Affects closed/reconciled business days and requires full audit & version isolation.',
  },
  bizDayOps: {
    ariaLabel: 'Business-day global operations overview',
    title: 'Business-day operations overview',
    subtitle: 'Read-only aggregation of obligations, waits, SLA, effectiveness & pending receipts',
    readinessBadge: 'Settlement readiness {pct}%',
    planned: 'Planned today',
    notStarted: 'Not started today',
    waitingFiles: 'Waiting today',
    slaAlert: 'SLA alerts',
    pendingEffective: 'Succeeded (pending effective)',
    pendingReceipt: 'Sent (awaiting receipt)',
    readiness: 'Settlement readiness',
  },
  intakeDigest: {
    level: {
      safe: 'Drain capacity healthy',
      warning: 'Drain approaching cutoff',
      critical: 'Cutoff overrun risk',
    },
    summary: 'Backlog {backlog} · Est. drain {drainMin} min · {cutoffMin} min until daily cutoff',
    backpressureHint:
      'Estimated drain exceeds cutoff; stagger/scale workers and evaluate intake backpressure',
    noSlotsHint: 'No online worker slots; backlog cannot drain. Restore worker nodes first',
    basisLabel: 'Estimate basis: {detail}',
    basisAvgJob: 'Avg {n} min/job',
    basisSlots: '{n} online concurrent slots',
    basisDefaultCutoff: 'Cutoff 23:00',
    basisDefaultTag: ' (default)',
    aiExplainAction: 'AI Explain',
    aiExplainPrompt:
      'Explain the current intake drain capacity alert for this tenant (level: {level}; backlog: {backlog}; est. drain: {drainMin} min; remaining until daily cutoff: {cutoffMin} min; basis: {basis}). Identify likely bottlenecks (such as online worker slots, queue buildup, or slow jobs) and provide actionable remediation steps.',
  },
} as const

export default opsClarity
