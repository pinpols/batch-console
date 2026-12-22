export interface ApprovalUserIdentity {
  username?: string | null
  userId?: string | null
}

/**
 * 自助服务审批不能由申请人本人批准；身份回退顺序固定为 username 再 userId。
 * 仅用于前端禁用/提示，最终授权仍由服务端裁决。
 */
export function isSelfApprovalBlocked(
  approvalType: string | null | undefined,
  requesterId: string | null | undefined,
  user: ApprovalUserIdentity | null | undefined,
): boolean {
  const requester = requesterId ?? ''
  const operator = user?.username ?? user?.userId ?? ''
  return approvalType === 'SELF_SERVICE' && requester !== '' && requester === operator
}
