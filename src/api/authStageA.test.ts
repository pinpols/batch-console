// @vitest-environment jsdom
import axios from 'axios'
import { describe, expect, it, vi } from 'vitest'
import { ConsoleAuthChallengeError } from './auth'
import { applyApiInterceptors, isStepUpAuthError } from './interceptors'
import { STORAGE_KEYS } from '@/constants/storageKeys'

describe('auth stage A security contracts', () => {
  it('recognizes step-up required and insufficient auth level responses', () => {
    expect(
      isStepUpAuthError({ response: { data: { code: 'STEP_UP_REQUIRED', message: '' } } }),
    ).toBe(true)
    expect(
      isStepUpAuthError({ response: { data: { code: 'AUTH_LEVEL_INSUFFICIENT', message: '' } } }),
    ).toBe(true)
    expect(
      isStepUpAuthError({
        response: { data: { code: 'UNAUTHORIZED', message: 'error.auth.step_up_required' } },
      }),
    ).toBe(true)
    expect(
      isStepUpAuthError({
        response: { data: { code: 'UNAUTHORIZED', data: { authStatus: 'STEP_UP_REQUIRED' } } },
      }),
    ).toBe(true)
    expect(
      isStepUpAuthError({ response: { data: { code: 'UNAUTHORIZED', message: 'token expired' } } }),
    ).toBe(false)
  })

  it('marks both 401 and 403 STEP_UP_REQUIRED errors with stepUpRequired without auto-replay (F5)', async () => {
    localStorage.setItem(STORAGE_KEYS.session, '1')
    try {
      for (const status of [401, 403]) {
        const client = axios.create()
        applyApiInterceptors(client)
        const adapter = vi.fn().mockImplementation((config) =>
          Promise.reject({
            isAxiosError: true,
            config,
            response: {
              status,
              data: { code: 'STEP_UP_REQUIRED', message: 'error.auth.step_up_required' },
            },
          }),
        )
        client.defaults.adapter = adapter

        await expect(client.post('/api/console/jobs/rerun')).rejects.toMatchObject({
          stepUpRequired: true,
        })
        // 严禁发起 /auth/token 换票或重放原请求，adapter 只被调用 1 次
        expect(adapter).toHaveBeenCalledTimes(1)
      }
    } finally {
      localStorage.removeItem(STORAGE_KEYS.session)
    }
  })

  it('never triggers /auth/token refresh or replays auth factor mutations on 401 (P1-01)', async () => {
    localStorage.setItem(STORAGE_KEYS.session, '1')
    try {
      const client = axios.create()
      applyApiInterceptors(client)
      const calledUrls: string[] = []
      const adapter = vi.fn().mockImplementation((config) => {
        calledUrls.push(String(config.url ?? ''))
        return Promise.reject({
          isAxiosError: true,
          config,
          response: {
            status: 401,
            data: { code: 'UNAUTHORIZED', message: 'error.auth.totp_code_invalid' },
          },
        })
      })
      client.defaults.adapter = adapter

      await expect(
        client.post('/api/console/auth/totp/confirm', { code: '000000' }),
      ).rejects.toBeTruthy()
      expect(calledUrls).toEqual(['/api/console/auth/totp/confirm'])
    } finally {
      localStorage.removeItem(STORAGE_KEYS.session)
    }
  })

  it('constructs typed ConsoleAuthChallengeError for pending MFA statuses', () => {
    const err = new ConsoleAuthChallengeError('MFA_REQUIRED', {
      tokenType: 'Bearer',
      issuedAt: '2026-12-26T08:00:00Z',
      expiresAt: '2026-12-26T08:05:00Z',
      username: 'alice',
      tenantId: 't1',
      authorities: [],
      mustChangePassword: false,
      authStatus: 'MFA_REQUIRED',
      challengeId: 'chal-1',
    })
    expect(err).toBeInstanceOf(Error)
    expect(err.authStatus).toBe('MFA_REQUIRED')
    expect(err.name).toBe('ConsoleAuthChallengeError')
  })
})
