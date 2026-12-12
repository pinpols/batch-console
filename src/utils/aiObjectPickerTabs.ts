import { ROUTE_PATHS } from '@/constants/routes'
import type { AiGuideScene } from '@/utils/aiPageContext'
import type { AiReferenceObjectType } from '@/stores/aiAssistant'

export type PickerTab =
  | 'workflow'
  | 'job'
  | 'deadLetter'
  | 'alert'
  | 'file'
  | 'outbox'
  | 'jobDef'
  | 'approval'
  | 'worker'
  | 'queue'
  | 'fileTemplate'

export interface PickerCandidate {
  key: string
  objectType: AiReferenceObjectType
  objectId: string
  pageType: string
  label: string
  meta: string
  status: string
  tone: 'danger' | 'warning' | 'info'
  prompt: string
  targetRoute?: string
}

export const ALL_PICKER_TABS: PickerTab[] = [
  'workflow',
  'job',
  'deadLetter',
  'alert',
  'file',
  'outbox',
  'jobDef',
]

export const TAB_OBJECT_TYPE_MAP: Record<PickerTab, AiReferenceObjectType> = {
  workflow: 'WORKFLOW_RUN',
  job: 'JOB_INSTANCE',
  deadLetter: 'DEAD_LETTER',
  alert: 'ALERT',
  file: 'FILE',
  outbox: 'OUTBOX',
  jobDef: 'JOB_DEFINITION',
  approval: 'APPROVAL',
  worker: 'WORKER',
  queue: 'QUEUE',
  fileTemplate: 'FILE_TEMPLATE',
}

/** 单领域业务页只展示当前页对应对象；控制面板与完整 AI 助手页展示全局分组；无实体页返回空数组并隐藏 @ 按钮。 */
export function tabsForContext(
  scene?: AiGuideScene,
  routeName?: string,
  routePath?: string,
): PickerTab[] {
  if (!scene && !routeName && !routePath) return ALL_PICKER_TABS
  if (routeName === 'ai-chat' || routePath === '/system/ai-chat' || scene === 'ops-summary') {
    return ALL_PICKER_TABS
  }
  if (routeName === 'job-definition-list' || routeName === 'job-definition-detail') {
    return ['jobDef']
  }
  if (routeName === 'approvals' || routeName === 'm-approvals' || routePath === '/approvals') {
    return ['approval']
  }
  if (routeName === 'file-template-list' || routePath?.startsWith('/files/templates')) {
    return ['fileTemplate']
  }
  if (routeName === 'scheduler-snapshot' || routePath === ROUTE_PATHS.schedulerSnapshot) {
    return ['worker', 'queue']
  }
  if (routeName === 'my-workers' || routePath?.startsWith('/workers')) {
    return ['worker']
  }
  if (routePath?.startsWith('/governance/queues')) {
    return ['queue']
  }
  switch (scene) {
    case 'alerts':
      return ['alert']
    case 'files':
    case 'import-preflight':
      return ['file']
    case 'outbox':
      return ['outbox', 'deadLetter']
    case 'job-instance':
      return ['job']
    case 'workflow-run':
    case 'workflow-definition':
      return ['workflow']
    case 'trace':
      return ['workflow', 'job', 'deadLetter']
    default:
      return []
  }
}
