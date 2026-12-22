import { describe, expect, it } from 'vitest'
import { sanitizeMermaidId } from './mermaidId'

describe('sanitizeMermaidId', () => {
  it('保留 ASCII 字母数字下划线并原样输出', () => {
    expect(sanitizeMermaidId('Job_Node_01')).toBe('Job_Node_01')
    expect(sanitizeMermaidId('a')).toBe('a')
    expect(sanitizeMermaidId('_hidden')).toBe('n_hidden')
  })

  it('中文、标点和空白逐字符替换为下划线', () => {
    expect(sanitizeMermaidId('节点 A-1')).toBe('n___A_1')
    expect(sanitizeMermaidId('a.b/c d')).toBe('a_b_c_d')
    expect(sanitizeMermaidId('节点')).toBe('n__')
  })

  it('数字开头前缀 n，空串也按首字符下划线处理', () => {
    expect(sanitizeMermaidId('123abc')).toBe('n123abc')
    expect(sanitizeMermaidId('9')).toBe('n9')
    expect(sanitizeMermaidId('')).toBe('n')
  })
})
