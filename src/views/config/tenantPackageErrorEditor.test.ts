import { describe, expect, it } from 'vitest'
import {
  formatWorkbookFileSize,
  indexColumnGuides,
  partitionErrorRowColumns,
} from './tenantPackageErrorEditor'

describe('tenantPackageErrorEditor', () => {
  it('将错误消息中提及的列拆入 flagged 并保留其余列', () => {
    const result = partitionErrorRowColumns({
      sheetName: 'job_definition',
      rowNo: 2,
      values: {
        job_code: 'J1',
        job_type: 'INVALID',
        queue_code: 'missing-q',
        description: 'demo',
      },
      messages: [
        'job_type must be one of IMPORT/EXPORT',
        'queue_code references unknown resource_queue: missing-q',
      ],
    })
    expect(result.flagged).toEqual(['job_type', 'queue_code'])
    expect(result.others).toEqual(['job_code', 'description'])
  })

  it('按词边界匹配列名，避免短列名误匹配长列名子串', () => {
    const result = partitionErrorRowColumns({
      sheetName: 'job_definition',
      rowNo: 3,
      values: {
        code: 'A',
        job_code: 'B',
      },
      messages: ['job_code is required'],
    })
    expect(result.flagged).toEqual(['job_code'])
    expect(result.others).toEqual(['code'])
  })

  it('无法从消息匹配到列名时，flagged 为空并保留全部列在 others', () => {
    const result = partitionErrorRowColumns({
      sheetName: 'job_definition',
      rowNo: 4,
      values: { job_code: 'J1', job_name: 'N1' },
      messages: ['cross-row duplicate detected'],
    })
    expect(result.flagged).toEqual([])
    expect(result.others).toEqual(['job_code', 'job_name'])
  })

  it('构建 sheet -> column 的字段指南索引', () => {
    const idx = indexColumnGuides([
      {
        sheetName: 'job_definition',
        appliesTo: 'ALL',
        columns: [
          {
            columnName: 'job_type',
            required: true,
            readOnly: false,
            guideLevel: '必填',
            format: 'ENUM',
            allowedValues: ['IMPORT', 'EXPORT'],
            description: 'Job type',
            example: 'IMPORT',
            fillExample: 'IMPORT',
            defaultBehavior: 'Required',
            appliesTo: 'ALL',
          },
        ],
      },
    ])
    expect(idx.get('job_definition')?.get('job_type')?.allowedValues).toEqual(['IMPORT', 'EXPORT'])
  })

  it('格式化文件大小为易读单位', () => {
    expect(formatWorkbookFileSize(512)).toBe('512 B')
    expect(formatWorkbookFileSize(2048)).toBe('2.0 KB')
    expect(formatWorkbookFileSize(150 * 1024)).toBe('150 KB')
    expect(formatWorkbookFileSize(2.5 * 1024 * 1024)).toBe('2.5 MB')
  })
})
