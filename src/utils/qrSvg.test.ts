import { describe, expect, it } from 'vitest'
import { encodeQrSvg } from './qrSvg'

describe('encodeQrSvg', () => {
  it('encodes otpauth TOTP URI into a valid Version 6-8 QR SVG path with 4-module quiet zone', () => {
    const uri =
      'otpauth://totp/OtterFlow:admin?secret=WHZ6BDRHENZGQKTWYOTVCF6X366ZKVIL&issuer=OtterFlow&algorithm=SHA1&digits=6&period=30'
    const qr = encodeQrSvg(uri)
    expect(qr.matrixSize).toBeGreaterThanOrEqual(41)
    expect(qr.viewBoxSize).toBe(qr.matrixSize + 8)
    expect(qr.pathData).toMatch(/^M\d+,\d+h\d+v1h-\d+z/)
    // 左上定位符顶行（含 4 静区偏移）：M4,4h7v1h-7z
    expect(qr.pathData).toContain('M4,4h7v1h-7z')
  })

  it('encodes short text cleanly in Version 1', () => {
    const qr = encodeQrSvg('HELLO')
    expect(qr.matrixSize).toBe(21)
    expect(qr.viewBoxSize).toBe(29)
    expect(qr.pathData.length).toBeGreaterThan(50)
  })

  it('encodes 128-char ASCII and URL-escaped TOTP URIs beyond 213 bytes (P2-15)', () => {
    const longUsername = 'u'.repeat(128)
    const longUri = `otpauth://totp/OtterFlow:${longUsername}?secret=WHZ6BDRHENZGQKTWYOTVCF6X366ZKVIL&issuer=OtterFlow&algorithm=SHA1&digits=6&period=30`
    expect(new TextEncoder().encode(longUri).length).toBeGreaterThan(240)
    const qr = encodeQrSvg(longUri)
    expect(qr.matrixSize).toBeGreaterThanOrEqual(61)
    expect(qr.viewBoxSize).toBe(qr.matrixSize + 8)
    expect(qr.pathData).toContain('M4,4h7v1h-7z')

    const escapedUsername = encodeURIComponent('user+ops/prod@corp.example.com!'.repeat(4))
    const escapedUri = `otpauth://totp/OtterFlow:${escapedUsername}?secret=WHZ6BDRHENZGQKTWYOTVCF6X366ZKVIL&issuer=OtterFlow&algorithm=SHA1&digits=6&period=30`
    expect(new TextEncoder().encode(escapedUri).length).toBeGreaterThan(250)
    const escapedQr = encodeQrSvg(escapedUri)
    expect(escapedQr.matrixSize).toBeGreaterThanOrEqual(65)
    expect(escapedQr.pathData).toContain('M4,4h7v1h-7z')
  })
})
