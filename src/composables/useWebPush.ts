/**
 * Web Push 推送订阅前端骨架。
 *
 * iOS 16.4+ / 所有现代 Android 都支持。前提:
 *   1. 站点是 HTTPS(本地 dev 用 localhost 也算 secure context)
 *   2. PWA 已"添加到主屏幕"(iOS 强制要求,不在 standalone 模式不让请求权限)
 *   3. Service Worker 已 register
 *
 * 后端提供:
 *   - VAPID 公钥端点 `GET /api/console/push/vapid-public-key`
 *   - 订阅注册 `POST /api/console/push/subscribe?tenantId=...` body: `{ endpoint, keys: { p256dh, auth } }`
 *   - 取消 `POST /api/console/push/unsubscribe?tenantId=...`
 *   - 推送发送 internal 端点(告警 / 审批触发时调)
 */

import { pushApi } from '@/api/push'
import { readActiveTenantId } from '@/utils/tenantContext'
import { currentAuthSession } from '@/api/authSession'

export type PushPermissionResult =
  'granted' | 'denied' | 'unsupported' | 'not-standalone' | 'default' | 'no-worker'

/** 当前环境是否能用 Push */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** PWA 是否已加到主屏幕(iOS 强制条件) */
function isInStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  const matchMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  return iosStandalone || matchMode
}

/** base64-url-safe → Uint8Array(VAPID applicationServerKey 用) */
function urlBase64ToUint8(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const paddedBase64Url = base64 + padding
  const base64WithPlusSigns = paddedBase64Url.replace(/-/g, '+')
  const base64WithStandardAlphabet = base64WithPlusSigns.replace(/_/g, '/')
  const raw = atob(base64WithStandardAlphabet)
  const arr = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
  return arr
}

/**
 * 请求 push 授权 + 订阅 + 上报后端。
 * 调用方应在用户显式行动(点击 "Enable notifications" 按钮)后调,不要悄悄请求。
 */
export async function requestPushPermission(): Promise<PushPermissionResult> {
  if (!isPushSupported()) return 'unsupported'
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios && !isInStandalone()) return 'not-standalone'
  const tenantId = readActiveTenantId()
  const session = currentAuthSession()
  if (!tenantId) throw new Error('Missing tenant')

  // 1. 浏览器原生权限弹窗
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg?.active) return 'no-worker'

  // 2. 拿 VAPID 公钥
  const { publicKey } = await pushApi.getVapidPublicKey()
  if (!publicKey) throw new Error('VAPID key missing')

  // 3. SW 注册 + 订阅
  const vapidKey = urlBase64ToUint8(publicKey)
  const applicationServerKey = new ArrayBuffer(vapidKey.byteLength)
  const applicationServerKeyView = new Uint8Array(applicationServerKey)
  applicationServerKeyView.set(vapidKey)
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true, // Web Push API 要求所有 push 必须有 UI(防 silent push)
      applicationServerKey,
    }))

  // 4. 上报后端持久化
  if (session !== currentAuthSession() || tenantId !== readActiveTenantId())
    throw new Error('Notification context changed')
  const subscriptionPayload = sub.toJSON()
  await pushApi.subscribe(tenantId, subscriptionPayload)

  return 'granted'
}

/** 取消订阅 */
export async function unsubscribePush(): Promise<void> {
  if (!isPushSupported()) return
  const tenantId = readActiveTenantId()
  const session = currentAuthSession()
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  if (session !== currentAuthSession() || tenantId !== readActiveTenantId())
    throw new Error('Notification context changed')
  // 原生 endpoint 可能也用于其他租户；仅删除当前用户、当前租户的绑定。
  await pushApi.unsubscribe(tenantId, sub.endpoint)
}

/** 当前是否已订阅 */
export async function isPushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return !!sub
}
