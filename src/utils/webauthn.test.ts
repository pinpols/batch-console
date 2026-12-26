import { describe, expect, it } from 'vitest'
import {
  base64UrlToBuffer,
  bufferToBase64Url,
  isWebAuthnCancelError,
  isWebAuthnUnsupportedError,
  WebAuthnClientError,
} from './webauthn'

describe('webauthn base64url helpers', () => {
  it('roundtrips binary buffers via unpadded base64url', () => {
    const raw = new Uint8Array([0, 1, 2, 251, 252, 253, 254, 255]).buffer
    const encoded = bufferToBase64Url(raw)
    expect(encoded).not.toContain('+')
    expect(encoded).not.toContain('/')
    expect(encoded).not.toContain('=')
    const decoded = new Uint8Array(base64UrlToBuffer(encoded))
    expect(Array.from(decoded)).toEqual([0, 1, 2, 251, 252, 253, 254, 255])
  })

  it('classifies WebAuthn cancel and unsupported errors accurately', () => {
    expect(isWebAuthnCancelError(new WebAuthnClientError('CANCELLED', 'cancelled'))).toBe(true)
    expect(isWebAuthnCancelError(new DOMException('user cancelled', 'NotAllowedError'))).toBe(true)
    expect(isWebAuthnCancelError(new DOMException('aborted', 'AbortError'))).toBe(true)
    expect(isWebAuthnCancelError(new Error('network error'))).toBe(false)

    expect(isWebAuthnUnsupportedError(new WebAuthnClientError('UNSUPPORTED', 'unsupported'))).toBe(
      true,
    )
    expect(isWebAuthnUnsupportedError(new WebAuthnClientError('CANCELLED', 'cancelled'))).toBe(
      false,
    )
  })
})
