import { describe, expect, it, vi } from 'vitest'
import { dispatchDiagnosisAction } from './aiDiagnosisAction'
import type { DiagnosisNextAction } from './aiWorkflowDiagnosis'

function action(overrides: Partial<DiagnosisNextAction> = {}): DiagnosisNextAction {
  return {
    id: 'a1',
    kind: 'navigate',
    priority: 1,
    labelKey: 'label',
    ...overrides,
  }
}

function handlers() {
  return { navigate: vi.fn(), prompt: vi.fn() }
}

describe('dispatchDiagnosisAction', () => {
  it('navigate 有目标时只派发一次导航', () => {
    const h = handlers()
    const translate = vi.fn(() => 'translated')
    dispatchDiagnosisAction(action({ to: '/monitor/job-instances/1' }), h, translate)
    expect(h.navigate).toHaveBeenCalledOnce()
    expect(h.navigate).toHaveBeenCalledWith('/monitor/job-instances/1')
    expect(h.prompt).not.toHaveBeenCalled()
    expect(translate).not.toHaveBeenCalled()
  })

  it('prompt 有 key 时按参数翻译并只派发一次提示', () => {
    const h = handlers()
    const translate = vi.fn(
      (_key: string, params: Record<string, string | number>) => `p:${params.id}`,
    )
    dispatchDiagnosisAction(
      action({ kind: 'prompt', promptKey: 'ai.prompt', params: { id: 7 } }),
      h,
      translate,
    )
    expect(translate).toHaveBeenCalledWith('ai.prompt', { id: 7 })
    expect(h.prompt).toHaveBeenCalledWith('p:7')
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('缺失目标或提示 key 时不派发任何事件', () => {
    const h = handlers()
    const translate = vi.fn(() => 'translated')
    dispatchDiagnosisAction(action({ kind: 'navigate' }), h, translate)
    dispatchDiagnosisAction(action({ kind: 'prompt', params: { id: 1 } }), h, translate)
    expect(h.navigate).not.toHaveBeenCalled()
    expect(h.prompt).not.toHaveBeenCalled()
    expect(translate).not.toHaveBeenCalled()
  })
})
