import type { AxiosError } from 'axios'
import type { CommonResponse } from '@/types'
import { showErrorToast } from '@/utils/errorToast'
import { resolveErrorSuggestion } from '@/utils/errorCatalog'
import { i18n } from '@/locales'
import { translateKnownBackendPhrase, userErrorMessage } from '@/utils/userErrorMessage'

type SpringLikeErrorBody = {
  message?: string
  error?: string
  path?: string
}

export type ErrorCorrelation = {
  traceId?: string
  requestId?: string
}

/**
 * 把后端 BizException 下发的 i18n key(形如 "error.auth.invalid_credentials")翻成中/英文。
 * 命中 vue-i18n 字典就返回译文,否则原样返回 raw,让上层继续走兜底文案。
 */
export function translateBizMessage(raw: string | undefined): string | undefined {
  if (!raw) return raw
  const rawText = String(raw)
  const trimmed = rawText.trim()
  if (/^error\.[a-z][a-z0-9_]*(?:\.[a-zA-Z0-9_]+)+$/.test(trimmed)) {
    const { t, te } = i18n.global
    return te(trimmed) ? t(trimmed) : i18n.global.t('apiError.requestFailed')
  }
  return translateKnownBackendPhrase(trimmed) ?? raw
}

/** 提取面向用户的 HTTP 错误消息，过滤 Spring 静态资源 404 原文。 */
export function extractHttpErrorMessage(error: unknown): string {
  const ax = error as AxiosError<SpringLikeErrorBody | string>
  const status = ax.response?.status
  const d = ax.response?.data
  if (d && typeof d === 'object') {
    const isSpringStaticResourceNotFound =
      status === 404 && typeof d.message === 'string' && /No static resource/i.test(d.message)
    if (isSpringStaticResourceNotFound) {
      return i18n.global.t('apiError.endpointVersionMismatch')
    }
  }
  return userErrorMessage(error)
}

function readResponseHeader(headers: unknown, name: string): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined
  const getter = (headers as { get?: (headerName: string) => unknown }).get
  const value =
    typeof getter === 'function'
      ? getter.call(headers, name)
      : (headers as Record<string, unknown>)[name.toLowerCase()]
  if (value == null) return undefined
  const presenceText = String(value)
  const trimmedPresenceText = presenceText.trim()
  if (trimmedPresenceText === '') return undefined
  const headerText = String(value)
  return headerText
}

/** 从响应体 meta 或响应头提取 traceId / requestId 供排障关联。 */
export function extractErrorCorrelation(error: unknown): ErrorCorrelation {
  const ax = error as AxiosError<CommonResponse<unknown> | SpringLikeErrorBody>
  const d = ax.response?.data
  if (d && typeof d === 'object' && 'meta' in d) {
    const meta = (d as CommonResponse<unknown>).meta
    if (meta?.traceId || meta?.requestId) {
      return {
        ...(meta.traceId ? { traceId: String(meta.traceId) } : {}),
        ...(meta.requestId ? { requestId: String(meta.requestId) } : {}),
      }
    }
  }
  return {
    traceId: readResponseHeader(ax.response?.headers, 'x-trace-id'),
    requestId: readResponseHeader(ax.response?.headers, 'x-request-id'),
  }
}

export function extractErrorTrace(error: unknown): string | undefined {
  const correlation = extractErrorCorrelation(error)
  return correlation.traceId ?? correlation.requestId
}

/** 从 AxiosError 解析「下一步建议」:优先后端 BizException key,回退 HTTP 状态 / 网络错误。 */
export function suggestionFromError(error: unknown): string | undefined {
  const ax = error as AxiosError<CommonResponse<unknown> | SpringLikeErrorBody | string>
  const code = (ax as AxiosError & { code?: string }).code
  const network =
    !ax.response &&
    (code === 'ECONNREFUSED' || code === 'ERR_NETWORK' || /Network Error/i.test(String(ax.message)))
  const status = ax.response?.status
  const d = ax.response?.data
  let bizKey: string | undefined
  if (d && typeof d === 'object' && 'message' in d) {
    bizKey = String((d as { message?: unknown }).message ?? '')
  }
  return resolveErrorSuggestion({ bizKey, status, network })
}

/** 统一弹出 API 失败提示（自动附带 traceId 与建议操作）。 */
export function showApiErrorToast(message: string, error?: unknown) {
  const trace = error !== undefined ? extractErrorTrace(error) : undefined
  const suggestion = error !== undefined ? suggestionFromError(error) : undefined
  showErrorToast({
    title: i18n.global.t('apiError.requestFailed'),
    message,
    traceId: trace,
    suggestion,
  })
}
