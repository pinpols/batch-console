import { describe, expect, it } from 'vitest'
import {
  ADMIN_OR_TENANT_ADMIN_ROLES,
  AUTHORITY_ROLES,
  PRIVILEGED_READ_ROLES,
  authorityRoleLabelKeyMap,
  hasAnyAuthorityRole,
  resolveAuthorityRole,
} from './role'

const viewAndComponentSources = import.meta.glob<string>(
  ['../views/**/*.{vue,ts}', '../components/**/*.{vue,ts}', '!**/*.test.ts'],
  { query: '?raw', import: 'default', eager: true },
)

describe('role constants and helpers', () => {
  it('exposes canonical authority role codes', () => {
    expect(AUTHORITY_ROLES.ADMIN).toBe('ROLE_ADMIN')
    expect(AUTHORITY_ROLES.AUDITOR).toBe('ROLE_AUDITOR')
    expect(AUTHORITY_ROLES.TENANT_ADMIN).toBe('ROLE_TENANT_ADMIN')
    expect(AUTHORITY_ROLES.TENANT_USER).toBe('ROLE_TENANT_USER')
    expect(authorityRoleLabelKeyMap[AUTHORITY_ROLES.ADMIN]).toBe('roleOptions.admin')
  })

  it('checks authority role membership via hasAnyAuthorityRole', () => {
    const grant = (allowed: string[]) => (role: string) => allowed.includes(role)
    expect(hasAnyAuthorityRole(grant([AUTHORITY_ROLES.ADMIN]), ADMIN_OR_TENANT_ADMIN_ROLES)).toBe(
      true,
    )
    expect(
      hasAnyAuthorityRole(grant([AUTHORITY_ROLES.TENANT_ADMIN]), ADMIN_OR_TENANT_ADMIN_ROLES),
    ).toBe(true)
    expect(
      hasAnyAuthorityRole(grant([AUTHORITY_ROLES.TENANT_USER]), ADMIN_OR_TENANT_ADMIN_ROLES),
    ).toBe(false)
    expect(hasAnyAuthorityRole(grant([AUTHORITY_ROLES.AUDITOR]), PRIVILEGED_READ_ROLES)).toBe(true)
    expect(hasAnyAuthorityRole(grant([]), PRIVILEGED_READ_ROLES)).toBe(false)
  })

  it('resolves canonical authority roles by precedence', () => {
    expect(resolveAuthorityRole([AUTHORITY_ROLES.TENANT_USER, AUTHORITY_ROLES.ADMIN])).toBe(
      AUTHORITY_ROLES.ADMIN,
    )
    expect(resolveAuthorityRole([AUTHORITY_ROLES.AUDITOR])).toBe(AUTHORITY_ROLES.AUDITOR)
    expect(resolveAuthorityRole([])).toBeUndefined()
  })

  it('forbids bare ROLE_* literals in views and components (ARCH-20261113-08)', () => {
    const bareRolePattern = /['"]ROLE_(?:ADMIN|AUDITOR|TENANT_ADMIN|TENANT_USER)['"]/g
    const offenders: string[] = []
    const entries = Object.entries(viewAndComponentSources)
    expect(entries.length).toBeGreaterThan(50)

    for (const [relPath, content] of entries) {
      if (bareRolePattern.test(content)) {
        offenders.push(relPath)
      }
      bareRolePattern.lastIndex = 0
    }
    expect(offenders).toEqual([])
  })
})
