import { describe, expect, it } from 'vitest'
import {
  buildAnswerMarkdown,
  buildConversationMarkdown,
  detectMermaidDirection,
  setMermaidDirection,
} from './aiExport'

describe('aiExport', () => {
  it('准确识别并互换 Mermaid 流程图横向与纵向方向', () => {
    const td = 'flowchart TD\n  A["开始"] --> B["结束"]'
    expect(detectMermaidDirection(td)).toBe('TD')
    const lr = setMermaidDirection(td, 'LR')
    expect(lr).toBe('flowchart LR\n  A["开始"] --> B["结束"]')
    expect(detectMermaidDirection(lr)).toBe('LR')
    expect(detectMermaidDirection('sequenceDiagram\n  A->>B: hi')).toBeNull()
  })

  it('构建单条回答与整段会话的 Markdown 文档', () => {
    const md = buildAnswerMarkdown({
      question: '作业失败怎么查',
      answer: '先看失败分片日志。',
      modelName: 'deepseek',
      sources: [{ title: '06-failure-root-causes.md' }],
    })
    expect(md).toContain('# 作业失败怎么查')
    expect(md).toContain('先看失败分片日志。')
    expect(md).toContain('06-failure-root-causes.md')

    const conv = buildConversationMarkdown({
      title: '日批排障',
      messages: [
        { id: '1', role: 'user', content: '卡在哪里？' },
        { id: '2', role: 'assistant', content: '卡在依赖等待。' },
      ],
    })
    expect(conv).toContain('# 日批排障')
    expect(conv).toContain('## 提问\n\n卡在哪里？')
    expect(conv).toContain('## 回答\n\n卡在依赖等待。')
  })
})
