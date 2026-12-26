import type {
  ConsolePasskeyLoginOptions,
  ConsolePasskeyLoginVerifyRequest,
  ConsolePasskeyRegisterOptions,
  ConsolePasskeyRegisterVerifyRequest,
} from '@/api/authFactors'

export type WebAuthnErrorCode = 'UNSUPPORTED' | 'CANCELLED' | 'TIMEOUT' | 'INVALID_CREDENTIAL'

export class WebAuthnClientError extends Error {
  readonly code: WebAuthnErrorCode

  constructor(code: WebAuthnErrorCode, message: string) {
    super(message)
    this.name = 'WebAuthnClientError'
    this.code = code
  }
}

/** 识别用户主动取消系统认证器或浏览器中止 WebAuthn 交互的错误。 */
export function isWebAuthnCancelError(error: unknown): boolean {
  if (error instanceof WebAuthnClientError && error.code === 'CANCELLED') {
    return true
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = String((error as { name?: unknown }).name ?? '')
    return name === 'NotAllowedError' || name === 'AbortError'
  }
  return false
}

/** 识别浏览器环境不支持 WebAuthn API 的错误。 */
export function isWebAuthnUnsupportedError(error: unknown): boolean {
  return error instanceof WebAuthnClientError && error.code === 'UNSUPPORTED'
}

/** 识别系统认证器无响应或内置 WebView 无法弹出 WebAuthn 弹窗导致的超时错误。 */
export function isWebAuthnTimeoutError(error: unknown): boolean {
  return error instanceof WebAuthnClientError && error.code === 'TIMEOUT'
}

const MAX_WEBAUTHN_WAIT_MS = 30_000

/**
 * 为原生 WebAuthn 调用附加 AbortController + 客户端超时兜底：
 * 防止内置 WebView 暴露了 API 却未挂载系统认证器弹窗时按钮永久转圈。
 */
async function runWithWebAuthnTimeout<T>(
  executor: (signal: AbortSignal) => Promise<T>,
  timeoutMs?: number,
): Promise<T> {
  const limitMs = Math.min(
    Math.max(timeoutMs ?? MAX_WEBAUTHN_WAIT_MS, 10_000),
    MAX_WEBAUTHN_WAIT_MS,
  )
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new WebAuthnClientError('TIMEOUT', 'WebAuthn authenticator did not respond in time'))
    }, limitMs)
  })
  try {
    return await Promise.race([executor(controller.signal), timeoutPromise])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/**
 * 按当前设备的系统与浏览器自动生成默认通行密钥名称，避免绑定前强制弹框手输。
 * 绑定完成后仍可在列表中随时重命名。
 */
export function inferDefaultPasskeyLabel(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
  const lower = ua.toLowerCase()
  let os = 'Desktop'
  if (lower.includes('iphone')) os = 'iPhone'
  else if (lower.includes('ipad')) os = 'iPad'
  else if (lower.includes('android')) os = 'Android'
  else if (lower.includes('mac os x') || lower.includes('macintosh')) os = 'macOS'
  else if (lower.includes('windows')) os = 'Windows'
  else if (lower.includes('linux')) os = 'Linux'

  let browser = 'Browser'
  if (lower.includes('edg/')) browser = 'Edge'
  else if (lower.includes('chrome/') || lower.includes('crios/')) browser = 'Chrome'
  else if (lower.includes('firefox/') || lower.includes('fxios/')) browser = 'Firefox'
  else if (lower.includes('safari/')) browser = 'Safari'

  return `${os} · ${browser}`
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  )
}

export function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

export function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

/**
 * 调用浏览器原生 WebAuthn 创建通行密钥，提取标准 SPKI 公钥与认证器数据提交后端验证。
 */
export async function createPasskeyCredential(
  options: ConsolePasskeyRegisterOptions,
  label: string,
): Promise<ConsolePasskeyRegisterVerifyRequest> {
  if (!isWebAuthnSupported()) {
    throw new WebAuthnClientError('UNSUPPORTED', 'WebAuthn is not supported in this browser')
  }
  const creationOptions: PublicKeyCredentialCreationOptions = {
    challenge: base64UrlToBuffer(options.challenge),
    rp: {
      id: options.rpId,
      name: options.rpName,
    },
    user: {
      id: base64UrlToBuffer(options.userHandle),
      name: options.username,
      displayName: options.displayName,
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    timeout: options.timeoutMs,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'required',
    },
    excludeCredentials: options.excludeCredentialIds.map((id) => ({
      type: 'public-key' as const,
      id: base64UrlToBuffer(id),
    })),
  }
  const credential = (await runWithWebAuthnTimeout(
    (signal) =>
      navigator.credentials.create({
        publicKey: creationOptions,
        signal,
      }),
    options.timeoutMs,
  )) as PublicKeyCredential | null
  if (!credential) {
    throw new WebAuthnClientError('CANCELLED', 'Passkey registration was cancelled')
  }
  const response = credential.response as AuthenticatorAttestationResponse
  const publicKeyBuf = response.getPublicKey?.()
  const authDataBuf = response.getAuthenticatorData?.()
  if (!publicKeyBuf || !authDataBuf) {
    throw new WebAuthnClientError(
      'INVALID_CREDENTIAL',
      'Browser did not return WebAuthn public key or authenticator data',
    )
  }
  return {
    challengeId: options.challengeId,
    credentialId: bufferToBase64Url(credential.rawId),
    clientDataJson: bufferToBase64Url(response.clientDataJSON),
    authenticatorData: bufferToBase64Url(authDataBuf),
    publicKeySpki: bufferToBase64Url(publicKeyBuf),
    publicKeyAlgorithm: response.getPublicKeyAlgorithm?.() ?? -7,
    label,
    transports: response.getTransports?.() ?? [],
  }
}

/**
 * 调用浏览器原生 WebAuthn 获取通行密钥登录断言（支持无用户名发现式登录及跨设备扫码）。
 */
export async function getPasskeyAssertion(
  options: ConsolePasskeyLoginOptions,
): Promise<ConsolePasskeyLoginVerifyRequest> {
  if (!isWebAuthnSupported()) {
    throw new WebAuthnClientError('UNSUPPORTED', 'WebAuthn is not supported in this browser')
  }
  const requestOptions: PublicKeyCredentialRequestOptions = {
    challenge: base64UrlToBuffer(options.challenge),
    rpId: options.rpId,
    timeout: options.timeoutMs,
    userVerification: 'required',
    allowCredentials:
      options.allowCredentialIds.length > 0
        ? options.allowCredentialIds.map((id) => ({
            type: 'public-key' as const,
            id: base64UrlToBuffer(id),
          }))
        : undefined,
  }
  const credential = (await runWithWebAuthnTimeout(
    (signal) =>
      navigator.credentials.get({
        publicKey: requestOptions,
        signal,
      }),
    options.timeoutMs,
  )) as PublicKeyCredential | null
  if (!credential) {
    throw new WebAuthnClientError('CANCELLED', 'Passkey sign-in was cancelled')
  }
  const response = credential.response as AuthenticatorAssertionResponse
  return {
    challengeId: options.challengeId,
    credentialId: bufferToBase64Url(credential.rawId),
    clientDataJson: bufferToBase64Url(response.clientDataJSON),
    authenticatorData: bufferToBase64Url(response.authenticatorData),
    signature: bufferToBase64Url(response.signature),
  }
}
