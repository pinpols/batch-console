import { describe, expect, it } from 'vitest'
import {
  analyzeTextContent,
  computeInspectPopoverWidth,
  isPathOrIdentifier,
  splitMiddleTruncate,
  tryFormatJsonText,
} from './textOverflow'

describe('textOverflow 结构化分析与有界宽度计算', () => {
  it('路径与 URL 按末尾文件名段做中间省略拆分，普通长标识按尾部字符数拆分', () => {
    const s3Path = 's3://batch-prod-bucket/tenant-a/2026-12-31/settle_detail.csv'
    expect(splitMiddleTruncate(s3Path)).toEqual({
      head: 's3://batch-prod-bucket/tenant-a/2026-12-31',
      tail: '/settle_detail.csv',
    })

    const longId = 'inst-20261231T140500Z-1a764fbc9088'
    expect(splitMiddleTruncate(longId, 12)).toEqual({
      head: 'inst-20261231T140500Z-',
      tail: '1a764fbc9088',
    })

    expect(splitMiddleTruncate('short-id')).toBeNull()
  })

  it('保留 > 2^53 雪花大整数精度并格式化合法 JSON', () => {
    const raw = '{"jobId":900719925474099312,"jobCode":"TB_IMPORT","retryMax":3}'
    const formatted = tryFormatJsonText(raw)
    expect(formatted).toContain('"900719925474099312"')
    expect(formatted).toContain('"jobCode": "TB_IMPORT"')
    expect(tryFormatJsonText('plain text')).toBeNull()
  })

  it('将 JSON 对象解析为精简单元格摘要 + 完整键值结构与有界浮层宽度', () => {
    const raw =
      '{"batchSize":500,"jobCode":"TB_IMPORT","status":"FAILED","fileId":900719925474099312}'
    const analyzed = analyzeTextContent(raw)

    expect(analyzed.kind).toBe('kv-json')
    expect(analyzed.entries).toHaveLength(4)
    expect(analyzed.entries[0].key).toBe('jobCode')
    expect(analyzed.cellSummary).toBe('jobCode: TB_IMPORT · fileId: 900719925474099312')
    expect(analyzed.extraCount).toBe(2)
    expect(analyzed.popoverWidth).toBeGreaterThanOrEqual(360)
    expect(analyzed.popoverWidth).toBeLessThanOrEqual(500)
  })

  it('识别分隔符键值摘要、JSON 数组、错误码堆栈与路径标识', () => {
    const kv = analyzeTextContent('jobCode=TB_EXPORT · status=SUCCESS · count=128')
    expect(kv.kind).toBe('kv-pairs')
    expect(kv.entries).toHaveLength(3)
    expect(kv.extraCount).toBe(1)

    const arr = analyzeTextContent('["JOB_A","JOB_B","JOB_C","JOB_D"]')
    expect(arr.kind).toBe('json-array')
    expect(arr.items).toEqual(['JOB_A', 'JOB_B', 'JOB_C', 'JOB_D'])
    expect(arr.cellSummary).toBe('JOB_A, JOB_B')
    expect(arr.extraCount).toBe(2)

    const err = analyzeTextContent(
      '[FILE_NOT_FOUND] Missing statement\n  at ImportWorker.run(Import.java:42)',
    )
    expect(err.kind).toBe('error')
    expect(err.errorInfo?.code).toBe('FILE_NOT_FOUND')
    expect(err.errorInfo?.summary).toBe('Missing statement')
    expect(err.errorInfo?.detail).toContain('ImportWorker.run')

    const path = analyzeTextContent('s3://bucket/tenant-a/2026-12-31/reconcile_output.csv')
    expect(path.kind).toBe('path')
    expect(isPathOrIdentifier(path.raw)).toBe(true)
  })

  it('任何内容类型的建议浮层宽度均严格封顶，绝不撑满整屏', () => {
    expect(computeInspectPopoverWidth('prose', 20)).toBe(300)
    expect(computeInspectPopoverWidth('prose', 5000)).toBeLessThanOrEqual(520)
    expect(computeInspectPopoverWidth('error', 8000)).toBeLessThanOrEqual(520)
    expect(computeInspectPopoverWidth('kv-json', 4000, 30)).toBeLessThanOrEqual(520)
  })
})
