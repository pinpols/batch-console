/**
 * 从 OpenAPI 生成类型中抽取常用 Schema，避免业务代码直接依赖巨大 `api.generated.ts`。
 * 重新生成：npm run gen:api
 */
import type { components } from '@/types/api.generated'

export type ConsoleJobDefinitionResponse = components['schemas']['ConsoleJobDefinitionResponse']
export type CodeNameOption = components['schemas']['CodeNameOption']
export type ConsoleJobInstanceResponse = components['schemas']['ConsoleJobInstanceResponse']
export type ConsoleJobExecutionLogResponse = components['schemas']['ConsoleJobExecutionLogResponse']
export type ConsoleJobStepInstanceResponse = components['schemas']['ConsoleJobStepInstanceResponse']
export type ConsoleOpsSummaryResponse = components['schemas']['ConsoleOpsSummaryResponse']
export type ConsoleApprovalCommandResponse = components['schemas']['ConsoleApprovalCommandResponse']
export type ConsoleConfigReleaseResponse = components['schemas']['ConsoleConfigReleaseResponse']
export type ConfigGovernanceItemResponse = components['schemas']['ConfigGovernanceItemResponse']
export type ConsoleFileRecordResponse = components['schemas']['ConsoleFileRecordResponse']
export type ConsoleFileRecordDetailResponse =
  components['schemas']['ConsoleFileRecordDetailResponse']
export type ConsoleFileSummaryResponse = components['schemas']['ConsoleFileSummaryResponse']
export type ConsoleFileArrivalGroupResponse =
  components['schemas']['ConsoleFileArrivalGroupResponse']
export type ConsoleFileArrivalGroupActionResponse =
  components['schemas']['ConsoleFileArrivalGroupActionResponse']
export type FileArrivalGroupActionRequest = components['schemas']['FileArrivalGroupActionRequest']
export type ArrivalGroupAction = FileArrivalGroupActionRequest['action']
export type ConsoleFileUploadBindingRequest =
  components['schemas']['ConsoleFileUploadBindingRequest']
export type ConsoleFileUploadTargetResponse =
  components['schemas']['ConsoleFileUploadTargetResponse']
export type ConsoleWorkerRegistryResponse = components['schemas']['ConsoleWorkerRegistryResponse']
export type MyWorkerResponse = components['schemas']['MyWorkerResponse']
export type ConsoleOperationAuditResponse = components['schemas']['ConsoleOperationAuditResponse']
export type ConsoleFileChannelResponse = components['schemas']['ConsoleFileChannelResponse']
export type ConsoleWorkflowDefinitionResponse =
  components['schemas']['ConsoleWorkflowDefinitionResponse']
export type WorkflowDefinitionDetailResponse =
  components['schemas']['WorkflowDefinitionDetailResponse']
export type ConsoleWorkflowNodeResponse = components['schemas']['ConsoleWorkflowNodeResponse']
export type ConsoleWorkflowEdgeResponse = components['schemas']['ConsoleWorkflowEdgeResponse']
export type ConsoleWorkflowRunResponse = components['schemas']['ConsoleWorkflowRunResponse']
export type ConsoleWorkflowNodeRunResponse = components['schemas']['ConsoleWorkflowNodeRunResponse']
export type ConsoleAuditLogResponse = components['schemas']['ConsoleAuditLogResponse']
export type ConsoleOutboxEventResponse = components['schemas']['ConsoleOutboxEventResponse']
export type ConsoleOutboxRetryLogResponse = components['schemas']['ConsoleOutboxRetryLogResponse']
export type ConsoleOutboxDeliveryLogResponse =
  components['schemas']['ConsoleOutboxDeliveryLogResponse']
export type ConsoleSchedulerSnapshotResponse =
  components['schemas']['ConsoleSchedulerSnapshotResponse']
export type ConsoleSchedulerSnapshotHistoryResponse =
  components['schemas']['ConsoleSchedulerSnapshotHistoryResponse']
export type SchedulerCommandResponse = components['schemas']['SchedulerCommandResponse']
export type ConsoleSchedulerQueueSnapshot = components['schemas']['ConsoleSchedulerQueueSnapshot']
export type ConsoleAlertEventResponse = components['schemas']['ConsoleAlertEventResponse']
export type ConsoleBatchDayResponse = components['schemas']['ConsoleBatchDayResponse']
export type ConsoleBatchDayWindowResponse = components['schemas']['ConsoleBatchDayWindowResponse']
export type ConsoleBatchDayCatchUpResponse = components['schemas']['ConsoleBatchDayCatchUpResponse']
export type BatchDayCatchUpRequest = components['schemas']['BatchDayCatchUpRequest']
export type WorkflowDefinitionSaveRequest = components['schemas']['WorkflowDefinitionSaveRequest']
export type WorkflowNodeSaveItem = components['schemas']['WorkflowDefinitionSaveNodeItem']
export type WorkflowEdgeSaveItem = components['schemas']['WorkflowDefinitionSaveEdgeItem']
export type DagValidationFinding = components['schemas']['DagValidationFinding']
export type DagValidationResult = components['schemas']['DagValidationResult']
export type ConsoleFilePipelineResponse = components['schemas']['ConsoleFilePipelineResponse']
export type ConsoleFilePipelineStepResponse =
  components['schemas']['ConsoleFilePipelineStepResponse']
export type ConsoleFileDispatchRecordResponse =
  components['schemas']['ConsoleFileDispatchRecordResponse']
export type ConsoleFileErrorRecordResponse = components['schemas']['ConsoleFileErrorRecordResponse']
export type ConsoleFileTemplateResponse = components['schemas']['ConsoleFileTemplateResponse']
export type AiChatRequest = components['schemas']['AiChatRequest']
export type AiChatResponse = components['schemas']['AiChatResponse']
export type AiAuditLogResponse = components['schemas']['AiAuditLogResponse']
export type ConsolePendingCatchUpResponse = components['schemas']['ConsolePendingCatchUpResponse']
export type ConfigSyncBundlePayload = components['schemas']['ConfigSyncBundlePayload']
export type ConfigSyncExportResponse = components['schemas']['ConfigSyncExportResponse']
export type JobBundleCreateRequest = components['schemas']['JobBundleCreateRequest']
export type JobBundleImportRequest = components['schemas']['JobBundleImportRequest']
export type JobDefinitionCreateRequest = components['schemas']['JobDefinitionCreateRequest']
export type JobDefinitionUpdateRequest = components['schemas']['JobDefinitionUpdateRequest']

// --- 告警操作 ---
export type AlertActionRequest = components['schemas']['AlertActionRequest']
export type ConsoleAlertActionResponse = components['schemas']['ConsoleAlertActionResponse']

// --- 配置 ---
export type ConsoleConfigChangeLogResponse = components['schemas']['ConsoleConfigChangeLogResponse']
export type ConsoleSecretVersionResponse = components['schemas']['ConsoleSecretVersionResponse']

// --- 文件操作 ---
export type ConsoleFileOperationResponse = components['schemas']['ConsoleFileOperationResponse']
export type ConsoleFilePresignUploadResponse =
  components['schemas']['ConsoleFilePresignUploadResponse']
export type ConsoleFileChunksStatusResponse =
  components['schemas']['ConsoleFileChunksStatusResponse']
export type ConsoleFileChunkUploadResponse = components['schemas']['ConsoleFileChunkUploadResponse']
export type ConsoleFileCompleteChunksRequest =
  components['schemas']['ConsoleFileCompleteChunksRequest']

// --- 死信与重试 ---
export type ConsoleDeadLetterTaskResponse = components['schemas']['ConsoleDeadLetterTaskResponse']
export type DeadLetterReplayRequest = components['schemas']['DeadLetterReplayRequest']
export type ConsoleRetryScheduleResponse = components['schemas']['ConsoleRetryScheduleResponse']

// --- Worker 节点 ---
export type ConsoleWorkerClaimedTaskResponse =
  components['schemas']['ConsoleWorkerClaimedTaskResponse']

// --- Trace ---
export type ConsoleTraceSnapshotResponse = components['schemas']['ConsoleTraceSnapshotResponse']
export type ConsoleTraceTimelineItem = components['schemas']['ConsoleTraceTimelineItem']
