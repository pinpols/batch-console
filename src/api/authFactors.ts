import type { AxiosRequestConfig } from 'axios'
import { del, get, patch, post } from '@/api/client'
import type { ConsoleAuthTokenPayload } from '@/api/auth'
import type { components } from '@/types/api.generated'

export type ConsoleTotpStatus = components['schemas']['ConsoleTotpStatusResponse']
export type ConsoleTotpSetup = components['schemas']['ConsoleTotpSetupResponse']
export type ConsoleTotpRecoveryCodes = components['schemas']['ConsoleTotpRecoveryCodesResponse']
export type ConsoleTotpDisableResult = components['schemas']['ConsoleTotpDisableResultResponse']
export type ConsolePasskeySummary = components['schemas']['ConsolePasskeySummaryResponse']
export type ConsolePasskeyRegisterOptions =
  components['schemas']['ConsolePasskeyRegisterOptionsResponse']
export type ConsolePasskeyRegisterVerifyRequest =
  components['schemas']['ConsolePasskeyRegisterVerifyRequest']
export type ConsolePasskeyLoginOptions = components['schemas']['ConsolePasskeyLoginOptionsResponse']
export type ConsolePasskeyLoginVerifyRequest =
  components['schemas']['ConsolePasskeyLoginVerifyRequest']
export type ConsoleTrustedDeviceSummary =
  components['schemas']['ConsoleTrustedDeviceSummaryResponse']
export type ConsoleTrustedDeviceList = components['schemas']['ConsoleTrustedDeviceListResponse']
export type ConsoleTrustedDeviceRevokeResult =
  components['schemas']['ConsoleTrustedDeviceRevokeResultResponse']
export type ConsoleLoginHistoryItem = components['schemas']['ConsoleLoginHistoryItemResponse']
export type ConsoleOidcIdentitySummary = components['schemas']['ConsoleOidcIdentityResponse']

export interface MfaVerifyOptions {
  trustDevice?: boolean
  deviceName?: string
}

export const mfaApi = {
  verifyLogin: (
    challengeId: string,
    code: string,
    config?: AxiosRequestConfig,
    options?: MfaVerifyOptions,
  ) =>
    post<ConsoleAuthTokenPayload>(
      '/api/console/auth/mfa/verify',
      {
        challengeId,
        code,
        ...(options?.trustDevice ? { trustDevice: true } : {}),
        ...(options?.deviceName ? { deviceName: options.deviceName } : {}),
      },
      config,
    ),
}

export const trustedDeviceApi = {
  list: () => get<ConsoleTrustedDeviceList>('/api/console/auth/devices'),
  revokeOne: (id: number) =>
    del<ConsoleTrustedDeviceRevokeResult>(`/api/console/auth/devices/${id}`),
  revokeAll: () => del<ConsoleTrustedDeviceRevokeResult>('/api/console/auth/devices'),
}

export const oidcSelfApi = {
  listMine: () => get<ConsoleOidcIdentitySummary[]>('/api/console/auth/oidc/me'),
}

export const loginHistoryApi = {
  listRecent: () => get<ConsoleLoginHistoryItem[]>('/api/console/auth/login-history'),
}

export const totpApi = {
  status: () => get<ConsoleTotpStatus>('/api/console/auth/totp/status'),
  setup: () => post<ConsoleTotpSetup>('/api/console/auth/totp/setup', undefined),
  confirm: (code: string) =>
    post<ConsoleTotpRecoveryCodes>('/api/console/auth/totp/confirm', { code }),
  regenerateRecoveryCodes: (currentPassword: string) =>
    post<ConsoleTotpRecoveryCodes>('/api/console/auth/totp/recovery-codes/regenerate', {
      currentPassword,
    }),
  disable: (currentPassword: string, code: string) =>
    post<ConsoleTotpDisableResult>('/api/console/auth/totp/disable', { currentPassword, code }),
}

export const passkeyApi = {
  list: () => get<ConsolePasskeySummary[]>('/api/console/auth/passkeys'),
  beginRegister: () =>
    post<ConsolePasskeyRegisterOptions>('/api/console/auth/passkeys/register/options', undefined),
  finishRegister: (body: ConsolePasskeyRegisterVerifyRequest) =>
    post<ConsolePasskeySummary>('/api/console/auth/passkeys/register/verify', body),
  rename: (id: number, label: string) => patch<void>(`/api/console/auth/passkeys/${id}`, { label }),
  remove: (id: number) => del<void>(`/api/console/auth/passkeys/${id}`),
  beginLogin: (username?: string) =>
    post<ConsolePasskeyLoginOptions>(
      '/api/console/auth/passkeys/login/options',
      username ? { username } : {},
    ),
  finishLogin: (body: ConsolePasskeyLoginVerifyRequest, config?: AxiosRequestConfig) =>
    post<ConsoleAuthTokenPayload>('/api/console/auth/passkeys/login/verify', body, config),
}
