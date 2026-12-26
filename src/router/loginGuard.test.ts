import { describe, expect, it, vi } from 'vitest'
import { resolveAuthenticatedLoginRedirect, type LoginGuardAuthLike } from './loginGuard'

function makeAuth(overrides: Partial<LoginGuardAuthLike> = {}): LoginGuardAuthLike {
  return {
    isLoggedIn: true,
    profileLoaded: false,
    fetchMe: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(true),
    ...overrides,
  }
}

describe('resolveAuthenticatedLoginRedirect', () => {
  it('stays on login when user is not logged in', async () => {
    const auth = makeAuth({ isLoggedIn: false })
    expect(await resolveAuthenticatedLoginRedirect({}, auth)).toBeNull()
    expect(auth.fetchMe).not.toHaveBeenCalled()
  })

  it('stays on login when authError query param is present', async () => {
    const auth = makeAuth({ isLoggedIn: true, profileLoaded: true })
    expect(await resolveAuthenticatedLoginRedirect({ authError: 'oidc' }, auth)).toBeNull()
    expect(auth.fetchMe).not.toHaveBeenCalled()
  })

  it('redirects immediately to safe target when profile is already loaded', async () => {
    const auth = makeAuth({ isLoggedIn: true, profileLoaded: true })
    expect(await resolveAuthenticatedLoginRedirect({ redirect: '/ops/jobs' }, auth)).toBe(
      '/ops/jobs',
    )
    expect(await resolveAuthenticatedLoginRedirect({ redirect: '//evil.com' }, auth)).toBe('/')
    expect(await resolveAuthenticatedLoginRedirect({ redirect: '/login' }, auth)).toBe('/')
    expect(auth.fetchMe).not.toHaveBeenCalled()
  })

  it('verifies session via fetchMe in a new tab and redirects when valid', async () => {
    let loaded = false
    const auth: LoginGuardAuthLike = {
      get isLoggedIn() {
        return true
      },
      get profileLoaded() {
        return loaded
      },
      fetchMe: vi.fn(async () => {
        loaded = true
      }),
      logout: vi.fn().mockResolvedValue(true),
    }

    expect(await resolveAuthenticatedLoginRedirect({}, auth)).toBe('/')
    expect(auth.fetchMe).toHaveBeenCalledTimes(1)
    expect(auth.logout).not.toHaveBeenCalled()
  })

  it('clears stale local session and stays on login when fetchMe returns 401', async () => {
    const auth = makeAuth({
      fetchMe: vi.fn().mockRejectedValue({ response: { status: 401 } }),
    })

    expect(await resolveAuthenticatedLoginRedirect({ redirect: '/ops/jobs' }, auth)).toBeNull()
    expect(auth.logout).toHaveBeenCalledTimes(1)
  })

  it('stays on login without logging out when fetchMe fails with network/5xx error', async () => {
    const auth = makeAuth({
      fetchMe: vi.fn().mockRejectedValue({ response: { status: 503 } }),
    })

    expect(await resolveAuthenticatedLoginRedirect({}, auth)).toBeNull()
    expect(auth.logout).not.toHaveBeenCalled()
  })
})
