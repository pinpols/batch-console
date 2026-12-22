import { describe, expect, it } from 'vitest'
import { isSelfApprovalBlocked } from './approvalPermission'

describe('isSelfApprovalBlocked', () => {
  it('自助服务审批申请人等于当前 username 时拦截', () => {
    expect(
      isSelfApprovalBlocked('SELF_SERVICE', 'alice', { username: 'alice', userId: 'user-1' }),
    ).toBe(true)
  })

  it('username 缺失时回退到 userId 比较，保留空字符串不回退的顺序', () => {
    expect(isSelfApprovalBlocked('SELF_SERVICE', 'user-1', { userId: 'user-1' })).toBe(true)
    expect(
      isSelfApprovalBlocked('SELF_SERVICE', 'user-1', { username: '', userId: 'user-1' }),
    ).toBe(false)
    expect(
      isSelfApprovalBlocked('SELF_SERVICE', 'user-1', { username: 'alice', userId: 'user-1' }),
    ).toBe(false)
  })

  it('本人以外、缺失申请人或当前身份时不拦截', () => {
    expect(isSelfApprovalBlocked('SELF_SERVICE', 'bob', { username: 'alice' })).toBe(false)
    expect(isSelfApprovalBlocked('SELF_SERVICE', '', { username: 'alice' })).toBe(false)
    expect(isSelfApprovalBlocked('SELF_SERVICE', null, { username: 'alice' })).toBe(false)
    expect(isSelfApprovalBlocked('SELF_SERVICE', 'alice', null)).toBe(false)
    expect(isSelfApprovalBlocked('SELF_SERVICE', 'alice', {})).toBe(false)
  })

  it('非自助服务审批不拦截', () => {
    expect(isSelfApprovalBlocked('CATCH_UP', 'alice', { username: 'alice' })).toBe(false)
    expect(isSelfApprovalBlocked(null, 'alice', { username: 'alice' })).toBe(false)
  })
})
