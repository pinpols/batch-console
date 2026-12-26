import { ref } from 'vue'
import { authApi, type ConsoleAuthCapabilities } from '@/api/auth'
import {
  loginHistoryApi,
  oidcSelfApi,
  passkeyApi,
  totpApi,
  trustedDeviceApi,
  type ConsoleLoginHistoryItem,
  type ConsoleOidcIdentitySummary,
  type ConsolePasskeySummary,
  type ConsoleTotpStatus,
  type ConsoleTrustedDeviceList,
} from '@/api/authFactors'

export type FactorLoadState = 'idle' | 'loading' | 'loaded' | 'error'

const capabilities = ref<ConsoleAuthCapabilities | null>(null)
const capabilitiesState = ref<FactorLoadState>('idle')
const passkeys = ref<ConsolePasskeySummary[]>([])
const passkeysState = ref<FactorLoadState>('idle')
const totpStatus = ref<ConsoleTotpStatus | null>(null)
const totpState = ref<FactorLoadState>('idle')
const trustedDevices = ref<ConsoleTrustedDeviceList | null>(null)
const devicesState = ref<FactorLoadState>('idle')
const oidcIdentities = ref<ConsoleOidcIdentitySummary[]>([])
const oidcState = ref<FactorLoadState>('idle')
const loginHistory = ref<ConsoleLoginHistoryItem[]>([])
const loginHistoryState = ref<FactorLoadState>('idle')
const activeScopeKey = ref('')

// 按因子维度独立维护单调版本号，防止全量刷新与单项刷新交错返回时旧响应覆盖新状态
let capabilitiesRev = 0
let passkeysRev = 0
let totpRev = 0
let devicesRev = 0
let oidcRev = 0
let loginHistoryRev = 0
let inFlightRefresh: { scopeKey: string; promise: Promise<void> } | null = null

/** 切换账号或登出时清空共享因子状态，并作废全部在途请求。 */
export function resetAccountSecurityState() {
  ++capabilitiesRev
  ++passkeysRev
  ++totpRev
  ++devicesRev
  ++oidcRev
  ++loginHistoryRev
  inFlightRefresh = null
  activeScopeKey.value = ''
  capabilities.value = null
  capabilitiesState.value = 'idle'
  passkeys.value = []
  passkeysState.value = 'idle'
  totpStatus.value = null
  totpState.value = 'idle'
  trustedDevices.value = null
  devicesState.value = 'idle'
  oidcIdentities.value = []
  oidcState.value = 'idle'
  loginHistory.value = []
  loginHistoryState.value = 'idle'
}

export function useAccountSecurityState() {
  async function refreshPasskeys() {
    const rev = ++passkeysRev
    passkeysState.value = 'loading'
    try {
      const list = await passkeyApi.list()
      if (rev !== passkeysRev) return
      passkeys.value = list
      passkeysState.value = 'loaded'
    } catch {
      if (rev !== passkeysRev) return
      passkeys.value = []
      passkeysState.value = 'error'
    }
  }

  async function refreshTotp() {
    const rev = ++totpRev
    totpState.value = 'loading'
    try {
      const status = await totpApi.status()
      if (rev !== totpRev) return
      totpStatus.value = status
      totpState.value = 'loaded'
    } catch {
      if (rev !== totpRev) return
      totpStatus.value = null
      totpState.value = 'error'
    }
  }

  async function refreshDevices() {
    const rev = ++devicesRev
    devicesState.value = 'loading'
    try {
      const list = await trustedDeviceApi.list()
      if (rev !== devicesRev) return
      trustedDevices.value = list
      devicesState.value = 'loaded'
    } catch {
      if (rev !== devicesRev) return
      trustedDevices.value = null
      devicesState.value = 'error'
    }
  }

  async function refreshOidcIdentities() {
    const rev = ++oidcRev
    oidcState.value = 'loading'
    try {
      const list = await oidcSelfApi.listMine()
      if (rev !== oidcRev) return
      oidcIdentities.value = list
      oidcState.value = 'loaded'
    } catch {
      if (rev !== oidcRev) return
      oidcIdentities.value = []
      oidcState.value = 'error'
    }
  }

  async function refreshLoginHistory() {
    const rev = ++loginHistoryRev
    loginHistoryState.value = 'loading'
    try {
      const list = await loginHistoryApi.listRecent()
      if (rev !== loginHistoryRev) return
      loginHistory.value = list ?? []
      loginHistoryState.value = 'loaded'
    } catch {
      if (rev !== loginHistoryRev) return
      loginHistory.value = []
      loginHistoryState.value = 'error'
    }
  }

  async function refreshAll(scopeKey: string) {
    if (inFlightRefresh && inFlightRefresh.scopeKey === scopeKey) {
      return inFlightRefresh.promise
    }
    if (activeScopeKey.value && activeScopeKey.value !== scopeKey) {
      resetAccountSecurityState()
    }
    activeScopeKey.value = scopeKey
    const cRev = ++capabilitiesRev
    capabilitiesState.value = 'loading'
    const run = (async () => {
      try {
        const caps = await authApi.capabilities()
        if (cRev !== capabilitiesRev) return
        capabilities.value = caps
        capabilitiesState.value = 'loaded'

        const tasks: Promise<void>[] = []
        if (caps.passkeyEnabled) {
          tasks.push(refreshPasskeys())
        } else {
          ++passkeysRev
          passkeys.value = []
          passkeysState.value = 'idle'
        }

        if (caps.totpEnabled) {
          tasks.push(refreshTotp())
        } else {
          ++totpRev
          totpStatus.value = null
          totpState.value = 'idle'
        }

        if (caps.trustedDeviceEnabled) {
          tasks.push(refreshDevices())
        } else {
          ++devicesRev
          trustedDevices.value = null
          devicesState.value = 'idle'
        }

        if (caps.oidcEnabled) {
          tasks.push(refreshOidcIdentities())
        } else {
          ++oidcRev
          oidcIdentities.value = []
          oidcState.value = 'idle'
        }

        tasks.push(refreshLoginHistory())
        await Promise.all(tasks)
      } catch {
        if (cRev !== capabilitiesRev) return
        capabilities.value = null
        capabilitiesState.value = 'error'
        ++passkeysRev
        passkeys.value = []
        passkeysState.value = 'error'
        ++totpRev
        totpStatus.value = null
        totpState.value = 'error'
        ++devicesRev
        trustedDevices.value = null
        devicesState.value = 'error'
        ++oidcRev
        oidcIdentities.value = []
        oidcState.value = 'error'
      }
    })()

    const tracked = { scopeKey, promise: run }
    inFlightRefresh = tracked
    try {
      await run
    } finally {
      if (inFlightRefresh === tracked) {
        inFlightRefresh = null
      }
    }
  }

  return {
    capabilities,
    capabilitiesState,
    passkeys,
    passkeysState,
    totpStatus,
    totpState,
    trustedDevices,
    devicesState,
    oidcIdentities,
    oidcState,
    loginHistory,
    loginHistoryState,
    refreshAll,
    refreshPasskeys,
    refreshTotp,
    refreshDevices,
    refreshOidcIdentities,
    refreshLoginHistory,
    resetAccountSecurityState,
  }
}
