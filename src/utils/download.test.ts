import { describe, expect, it } from 'vitest'
import { parseContentDispositionFilename } from './download'

describe('parseContentDispositionFilename', () => {
  it('prefers RFC 5987 UTF-8 filename* regardless of parameter order', () => {
    const header1 = `attachment; filename="report.xlsx"; filename*=UTF-8''%E6%8A%A5%E8%A1%A8.xlsx`
    const header2 = `attachment; filename*=UTF-8''%E6%8A%A5%E8%A1%A8.xlsx; filename="report.xlsx"`
    expect(parseContentDispositionFilename(header1, 'fallback.xlsx')).toBe('报表.xlsx')
    expect(parseContentDispositionFilename(header2, 'fallback.xlsx')).toBe('报表.xlsx')
  })

  it('handles plain filenames with spaces and quotes', () => {
    expect(
      parseContentDispositionFilename('attachment; filename="daily report 2026.xlsx"', 'f.xlsx'),
    ).toBe('daily report 2026.xlsx')
    expect(
      parseContentDispositionFilename('attachment; filename=plain-report.xlsx', 'f.xlsx'),
    ).toBe('plain-report.xlsx')
  })

  it('falls back gracefully on malformed percent escapes or empty header', () => {
    expect(
      parseContentDispositionFilename(`attachment; filename*=UTF-8''%E0%A4%A.xlsx`, 'f.xlsx'),
    ).toBe('%E0%A4%A.xlsx')
    expect(parseContentDispositionFilename(undefined, 'f.xlsx')).toBe('f.xlsx')
    expect(parseContentDispositionFilename('', 'f.xlsx')).toBe('f.xlsx')
  })

  it('strips directory traversal segments', () => {
    expect(
      parseContentDispositionFilename('attachment; filename="../../evil.xlsx"', 'f.xlsx'),
    ).toBe('evil.xlsx')
  })
})
