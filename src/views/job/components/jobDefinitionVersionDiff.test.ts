import { describe, expect, it } from 'vitest'
import {
  classifyRollbackError,
  classifyVersionFieldDiff,
  formatVersionDiffValue,
  resolveVersionChangeTypeKey,
  summarizeDependencyRules,
  summarizeVersionDiffKinds,
} from './jobDefinitionVersionDiff'

describe('jobDefinitionVersionDiff', () => {
  it('区分字段差异的新增 / 修改 / 移除并输出计数汇总', () => {
    const diffs = [
      { field: 'windowCode', fromValue: null, toValue: 'NIGHT_WIN' },
      { field: 'timeoutSeconds', fromValue: 600, toValue: 1200 },
      { field: 'watermarkField', fromValue: 'updated_at', toValue: '' },
      { field: 'dependencyRules', fromValue: [], toValue: [{ upstreamJobCode: 'UP_A' }] },
    ]
    expect(diffs.map(classifyVersionFieldDiff)).toEqual(['added', 'changed', 'removed', 'added'])
    expect(summarizeVersionDiffKinds(diffs)).toEqual({
      total: 4,
      added: 2,
      changed: 1,
      removed: 1,
    })
  })

  it('覆盖包括 BACKFILL 在内的全部版本变更类型词条映射', () => {
    expect(resolveVersionChangeTypeKey('CREATE')).toBe('jobDefinitionVersions.changeTypeCreate')
    expect(resolveVersionChangeTypeKey('UPDATE')).toBe('jobDefinitionVersions.changeTypeUpdate')
    expect(resolveVersionChangeTypeKey('ROLLBACK')).toBe('jobDefinitionVersions.changeTypeRollback')
    expect(resolveVersionChangeTypeKey('IMPORT')).toBe('jobDefinitionVersions.changeTypeImport')
    expect(resolveVersionChangeTypeKey('BACKFILL')).toBe('jobDefinitionVersions.changeTypeBackfill')
    expect(resolveVersionChangeTypeKey('migration')).toBe(
      'jobDefinitionVersions.changeTypeMigration',
    )
    expect(resolveVersionChangeTypeKey('UNKNOWN')).toBeNull()
  })

  it('准确归类回滚错误（409 冲突 / 400&422 校验 / 403 权限 / 404 不存在 / 其他）', () => {
    expect(classifyRollbackError({ status: 409 })).toBe('conflict')
    expect(classifyRollbackError({ response: { status: 409 } })).toBe('conflict')
    expect(classifyRollbackError({ code: 'CONFLICT' })).toBe('conflict')
    expect(classifyRollbackError({ status: 400, code: 'INVALID_ARGUMENT' })).toBe('validation')
    expect(classifyRollbackError({ response: { status: 422 } })).toBe('validation')
    expect(classifyRollbackError({ response: { status: 403 } })).toBe('forbidden')
    expect(classifyRollbackError({ response: { status: 404 } })).toBe('notFound')
    expect(classifyRollbackError({ status: 500 })).toBe('other')
  })

  it('格式化空值与对象差异值，并提取上游依赖规则可读摘要', () => {
    expect(formatVersionDiffValue(null, '(empty)')).toBe('(empty)')
    expect(formatVersionDiffValue([], '(empty)')).toBe('(empty)')
    expect(formatVersionDiffValue({ a: 1 }, '(empty)')).toContain('"a": 1')
    expect(
      summarizeDependencyRules([
        { upstreamJobCode: 'JOB_UP', bizDateAlignment: 'SAME_DAY', offsetDays: 0, optional: true },
      ]),
    ).toEqual([{ upstreamJobCode: 'JOB_UP', metaText: 'SAME_DAY · offset=0d · optional' }])
  })
})
