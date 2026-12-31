import { describe, expect, it } from 'vitest'
import {
  adaptAiInternalRouteForDevice,
  decodeSafeDisplayEntities,
  healStreamingMarkdown,
  normalizeMermaidSource,
  quoteMermaidNodeLabels,
  renderAiMarkdown,
  softenMermaidFlowchartDiamonds,
  splitAiMarkdownSegments,
  splitMarkdownBlocks,
} from './aiMarkdown'

describe('renderAiMarkdown', () => {
  it('renders ordinary Markdown and a copyable escaped code block', () => {
    const html = renderAiMarkdown('**诊断**\n\n```sh\necho "<job>"\n```', '复制代码')
    expect(html).toContain('<strong>诊断</strong>')
    expect(html).toContain('data-ai-copy-code')
    expect(html).toContain('aria-label="复制代码"')
    expect(html).toContain('<span class="ai-tok ai-tok--kw">echo</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--str">&quot;&lt;job&gt;&quot;</span>')
    expect(html).not.toContain('<job>')
  })

  it('does not render raw HTML, remote images, or script links', () => {
    const html = renderAiMarkdown(
      '<script>alert(1)</script>\n\n![remote](https://example.com/tracker.png)\n\n[open](javascript:alert(1))',
      'Copy code',
    )
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('href="javascript:')
  })

  it('secures allowed links opened in a new tab', () => {
    const html = renderAiMarkdown('[details](/monitor/job-instances)', 'Copy code')
    expect(html).toContain('href="/monitor/job-instances"')
    expect(html).toContain('data-ai-internal-link="1"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer nofollow"')
  })

  it('自动将工作流运行、作业实例、死信与 Trace 文本转为内联直链，不改写代码块', () => {
    const html = renderAiMarkdown(
      '工作流运行 #1024 卡住，见作业实例 #2048、死信 #88、traceId=trace-abc-9988。\n\n`作业实例 #9999`',
      '复制代码',
    )
    expect(html).toContain('href="/monitor/workflow-runs/1024"')
    expect(html).toContain('href="/monitor/job-instances/2048"')
    expect(html).toContain('href="/observability/queries?tab=deadLetters&amp;deadLetterId=88"')
    expect(html).toContain('href="/observability/trace?traceId=trace-abc-9988"')
    expect(html).toContain('<code>作业实例 #9999</code>')
    expect(html).not.toContain('/monitor/job-instances/9999')

    const mobileHtml = renderAiMarkdown(
      '工作流运行 #1024 与 [作业](/monitor/job-instances/2048) 以及死信 #88',
      '复制代码',
      {
        mobile: true,
      },
    )
    expect(mobileHtml).toContain('href="/m/workflow/run/1024"')
    expect(mobileHtml).toContain('href="/m/jobs/2048"')
    expect(mobileHtml).toContain('href="/m/outbox"')
  })
})

describe('splitAiMarkdownSegments', () => {
  it('将 mermaid 与 diff 代码块拆分为独立段，普通文本与其他语言代码块保持原样', () => {
    const md =
      '前置结论\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n```diff\n- maxRunning: 2\n+ maxRunning: 4\n```\n\n```sql\nSELECT 1;\n```'
    const segments = splitAiMarkdownSegments(md)
    expect(segments).toEqual([
      { type: 'markdown', content: '前置结论\n\n' },
      { type: 'mermaid', code: 'flowchart LR\n  A --> B' },
      { type: 'diff', code: '- maxRunning: 2\n+ maxRunning: 4' },
      { type: 'markdown', content: '\n\n```sql\nSELECT 1;\n```' },
    ])
  })

  it('解码服务端 safeDisplay 实体转义，保证 Mermaid 箭头、行内代码与代码块不被双重转义', () => {
    const escapedMd =
      '行内 `a -&gt; b` 与\n\n```mermaid\nflowchart TD\n  A[队列/等待] --&gt; B{是否开窗?}\n```\n\n```sh\necho &quot;a &gt; b&quot;\n```'
    const segments = splitAiMarkdownSegments(escapedMd)
    expect(segments[1]).toEqual({
      type: 'mermaid',
      code: 'flowchart TD\n  A[队列/等待] --> B{是否开窗?}',
    })
    const html = renderAiMarkdown(escapedMd, '复制代码')
    expect(html).toContain('<code>a -&gt; b</code>')
    expect(html).not.toContain('&amp;gt;')
    expect(html).toContain('<span class="ai-tok ai-tok--kw">echo</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--str">&quot;a &gt; b&quot;</span>')
    expect(decodeSafeDisplayEntities('A --&gt; B &amp; &quot;C&quot;')).toBe('A --> B & "C"')
    expect(normalizeMermaidSource('  A --&gt; B  ')).toBe('A --> B')
    expect(
      quoteMermaidNodeLabels('flowchart TD\n  C[查工作日历/业务日窗口: 是否开窗] --> D{上游依赖?}'),
    ).toBe('flowchart TD\n  C["查工作日历/业务日窗口: 是否开窗"] --> D{"上游依赖?"}')
  })

  it('软化流程图菱形时跳过双引号内部花括号，并兼容 quoteMermaidNodeLabels 对六边形容错补引号', () => {
    const raw = 'flowchart TD\n  A["foo{bar}"] --> B{耗时 > 30s (超时)?}'
    const softened = softenMermaidFlowchartDiamonds(raw)
    expect(softened).toBe('flowchart TD\n  A["foo{bar}"] --> B{{耗时 > 30s (超时)?}}')
    expect(quoteMermaidNodeLabels(softened)).toBe(
      'flowchart TD\n  A["foo{bar}"] --> B{{"耗时 > 30s (超时)?"}}',
    )
  })

  it('流式输出未闭合 mermaid 围栏时拆分前置正文并转为 mermaid-pending 占位段', () => {
    const partial =
      '## 判定流程\n\n|维度|说明|\n|--|--|\n|窗口|未开|\n\n```mermaid\nflowchart TD\n  A --> B'
    const segments = splitAiMarkdownSegments(partial, { streaming: true })
    expect(segments).toEqual([
      { type: 'markdown', content: '## 判定流程\n\n|维度|说明|\n|--|--|\n|窗口|未开|\n' },
      { type: 'mermaid-pending', code: 'flowchart TD\n  A --> B' },
    ])
  })

  it('回答结束时若 mermaid 围栏被截断未闭合，自动补全末尾残缺括号并继续作为 mermaid 渲染', () => {
    const truncated =
      '判定树\n\n```mermaid\nflowchart TD\nD1{"窗口有记录?"}\nD1 -- "是" --> D2{"file_record 已解析成功?"'
    const segments = splitAiMarkdownSegments(truncated, { streaming: false })
    expect(segments).toEqual([
      { type: 'markdown', content: '判定树\n' },
      {
        type: 'mermaid',
        code: 'flowchart TD\nD1{"窗口有记录?"}\nD1 -- "是" --> D2{"file_record 已解析成功?"}',
      },
    ])
  })

  it('为 SQL 与 JSON 代码块输出安全语法高亮 token', () => {
    const html = renderAiMarkdown(
      '```sql\nSELECT id FROM job_instance WHERE status = \'FAILED\' LIMIT 10;\n```\n\n```json\n{"ok": true, "count": 3}\n```',
      '复制代码',
    )
    expect(html).toContain('<span class="ai-tok ai-tok--kw">SELECT</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--str">&#39;FAILED&#39;</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--num">10</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--key">&quot;ok&quot;</span>')
    expect(html).toContain('<span class="ai-tok ai-tok--kw">true</span>')
  })
})

describe('adaptAiInternalRouteForDevice', () => {
  it('将作业实例与运营概览链接转换为移动端路由', () => {
    expect(adaptAiInternalRouteForDevice('/monitor/job-instances?status=FAILED', true)).toBe(
      '/m/jobs',
    )
    expect(adaptAiInternalRouteForDevice('/ops/summary?tab=daily', true)).toBe('/m/ops/summary')
    expect(adaptAiInternalRouteForDevice('/ops/summary', false)).toBe('/ops/summary')
  })
})

describe('splitMarkdownBlocks & healStreamingMarkdown', () => {
  it('按空行拆分顶级块且保留围栏代码块内部空行不被误切', () => {
    const md = '## 结论\n\n第一段说明\n\n```sql\nSELECT 1;\n\nSELECT 2;\n```\n\n收尾建议'
    expect(splitMarkdownBlocks(md)).toEqual([
      '## 结论',
      '第一段说明',
      '```sql\nSELECT 1;\n\nSELECT 2;\n```',
      '收尾建议',
    ])
  })

  it('流式输出末尾未闭合围栏、行内代码、加粗与链接时自动无副作用补全', () => {
    expect(healStreamingMarkdown('```sql\nSELECT * FROM batch.job')).toBe(
      '```sql\nSELECT * FROM batch.job\n```',
    )
    expect(healStreamingMarkdown('排查字段 `job_code')).toBe('排查字段 `job_code`')
    expect(healStreamingMarkdown('当前 **根因位于触发器')).toBe('当前 **根因位于触发器**')
    expect(healStreamingMarkdown('点击 [作业详情](/monitor/job-in')).toBe('点击 作业详情')
    expect(healStreamingMarkdown('已经 **闭合** 的 `代码` 保持原样')).toBe(
      '已经 **闭合** 的 `代码` 保持原样',
    )
  })

  it('流式输出半截表格与孤立标题/强调起始符时预补全或暂缓暴露原始符号', () => {
    expect(healStreamingMarkdown('| 指标 | 当前值 |\n| --')).toBe(
      '| 指标 | 当前值 |\n| --- | --- |',
    )
    expect(healStreamingMarkdown('| 指标 | 当前值 |\n| --- | --- |\n| CPU | 82%')).toBe(
      '| 指标 | 当前值 |\n| --- | --- |\n| CPU | 82% |',
    )
    expect(healStreamingMarkdown('第一段\n###')).toBe('第一段\n')
    expect(healStreamingMarkdown('状态正常 **')).toBe('状态正常 ')
  })
})
