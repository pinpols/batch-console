import type { DiagnosisNextAction } from '@/utils/aiWorkflowDiagnosis'

export interface DiagnosisActionHandlers {
  navigate: (to: string) => void
  prompt: (text: string) => void
}

export type DiagnosisActionTranslate = (
  key: string,
  params: Record<string, string | number>,
) => string

/** 统一分派诊断卡片的下一步动作；缺失目标或提示 key 时不派发。 */
export function dispatchDiagnosisAction(
  action: DiagnosisNextAction,
  handlers: DiagnosisActionHandlers,
  translate: DiagnosisActionTranslate,
): void {
  if (action.kind === 'navigate' && action.to) {
    handlers.navigate(action.to)
    return
  }
  if (action.kind === 'prompt' && action.promptKey) {
    handlers.prompt(translate(action.promptKey, action.params ?? {}))
  }
}
