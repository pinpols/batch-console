import {
  Bell,
  BookmarkCheck,
  Calculator,
  CircleCheck,
  ClipboardList,
  Clock,
  Cog,
  Cpu,
  Database,
  FileCheck2,
  FileCode2,
  FileDown,
  FileOutput,
  FileUp,
  GitCommitHorizontal,
  Globe,
  HardDrive,
  Inbox,
  Layers,
  MailCheck,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Undo2,
  Zap,
} from '@lucide/vue'
import type { Component } from 'vue'

/**
 * 全站语义图标单一事实源（统一 Lucide 线性描边风格，按“5 类 Worker/作业域”与“17 类流水线阶段/步骤”分组）：
 * - 状态类继续沿用 StatusTag 语义色圆点体系，不叠图标制造视觉噪音；
 * - 中性分类（Worker 分组、作业类型、流水线阶段/步骤）通过统一线条风格图标强化一眼辨识度。
 */

export type WorkerDomainKind = 'IMPORT' | 'EXPORT' | 'PROCESS' | 'DISPATCH' | 'ATOMIC'

/** 5 类 Worker / 作业域图标：统一线性风格，用于 Worker 卡片、作业定义、分片与详情属性栏 */
export const WORKER_TYPE_ICONS: Record<WorkerDomainKind, Component> = {
  IMPORT: FileDown,
  EXPORT: FileUp,
  PROCESS: Cog,
  DISPATCH: Send,
  ATOMIC: Zap,
}

/** 根据 Worker 分组名或作业类型编码解析对应的 5 类 Worker 图标；未知分组兜底 Server 图标 */
export function resolveWorkerTypeIcon(raw?: string | null): Component {
  const upper = String(raw ?? '')
    .trim()
    .toUpperCase()
  if (!upper) return Server
  if (upper === 'IMPORT' || upper === 'BUNDLE_IMPORT' || upper.includes('IMPORT')) return FileDown
  if (upper === 'EXPORT' || upper === 'BUNDLE_EXPORT' || upper.includes('EXPORT')) return FileUp
  if (upper === 'PROCESS' || upper.includes('PROCESS')) return Cog
  if (upper === 'DISPATCH' || upper === 'BUNDLE_DISPATCH' || upper.includes('DISPATCH')) return Send
  if (upper === 'ATOMIC' || upper === 'GENERAL' || upper.includes('ATOMIC')) return Zap
  return Server
}

/** 17 类系统流水线规范阶段图标（与后端 SystemPipelineCatalog 一一对应） */
export const PIPELINE_STAGE_ICONS: Record<string, Component> = {
  RECEIVE: Inbox,
  PREPROCESS: SlidersHorizontal,
  PARSE: FileCode2,
  VALIDATE: ShieldCheck,
  LOAD: Database,
  FEEDBACK: FileCheck2,
  PREPARE: ClipboardList,
  GENERATE: FileOutput,
  STORE: HardDrive,
  REGISTER: BookmarkCheck,
  COMPLETE: CircleCheck,
  COMPUTE: Calculator,
  COMMIT: GitCommitHorizontal,
  DISPATCH: Send,
  ACK: MailCheck,
  RETRY: RotateCcw,
  COMPENSATE: Undo2,
}

/** 根据阶段/步骤/非作业节点类型解析专属小图标；工作流普通 JOB 节点保留 Cpu 图标 */
export function resolveExecutionStepIcon(
  nodeType?: string | null,
  nodeCode?: string | null,
): Component {
  const typeUpper = String(nodeType ?? '')
    .trim()
    .toUpperCase()
  const codeUpper = String(nodeCode ?? '')
    .trim()
    .toUpperCase()

  if (typeUpper === 'STAGE' || typeUpper === 'STEP' || codeUpper in PIPELINE_STAGE_ICONS) {
    if (codeUpper in PIPELINE_STAGE_ICONS) return PIPELINE_STAGE_ICONS[codeUpper]
  }
  if (typeUpper in PIPELINE_STAGE_ICONS) return PIPELINE_STAGE_ICONS[typeUpper]

  const combined = `${typeUpper} ${codeUpper}`
  if (/WAIT|DELAY|TIMER/.test(combined)) return Clock
  if (typeUpper !== 'JOB') {
    if (/HTTP|WEBHOOK|REST|API/.test(combined)) return Globe
    if (/SQL|JDBC|DATABASE|DB_/.test(combined)) return Database
    if (/SHELL|BASH|CMD|SCRIPT|CLI/.test(combined)) return Terminal
    if (/OSS|S3|SFTP|FTP|FILE|STORAGE/.test(combined)) return HardDrive
    if (/NOTIFY|ALERT|MAIL|EMAIL/.test(combined)) return Bell
    if (typeUpper === 'STAGE' || typeUpper === 'STEP' || typeUpper) return Layers
  }

  return Cpu
}
