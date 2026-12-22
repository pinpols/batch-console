import { describe, expect, it } from 'vitest'
import type { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { RETRY_MAX, isRetryableError, nextRetryDelay } from './interceptorRetry'

function config(method: string): InternalAxiosRequestConfig {
  return { method } as InternalAxiosRequestConfig
}

function error(status?: number): AxiosError {
  return {
    isAxiosError: true,
    response: status === undefined ? undefined : { status },
  } as AxiosError
}

describe('interceptorRetry', () => {
  it('retries only idempotent GET failures for bounded transient statuses and network errors', () => {
    expect(RETRY_MAX).toBe(2)
    expect(isRetryableError(error(503), config('get'))).toBe(true)
    expect(isRetryableError(error(429), config('GET'))).toBe(true)
    expect(isRetryableError(error(), config('get'))).toBe(true)
    expect(isRetryableError(error(400), config('get'))).toBe(false)
  })

  it('never auto-replays mutating requests or requests with unknown outcome', () => {
    expect(isRetryableError(error(503), config('post'))).toBe(false)
    expect(isRetryableError(error(), config('post'))).toBe(false)
    expect(isRetryableError(error(503), config('put'))).toBe(false)
    expect(isRetryableError(error(503), config('patch'))).toBe(false)
    expect(isRetryableError(error(503), config('delete'))).toBe(false)
  })

  it('keeps exponential backoff within the documented bounded range', () => {
    const first = nextRetryDelay(0)
    const second = nextRetryDelay(1)
    expect(first).toBeGreaterThanOrEqual(500)
    expect(first).toBeLessThan(700)
    expect(second).toBeGreaterThanOrEqual(1_000)
    expect(second).toBeLessThan(1_200)
  })
})
