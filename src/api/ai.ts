import { del, get, post } from './client'
import type { AxiosRequestConfig } from 'axios'
import type { components, operations } from '@/types/api.generated'

export type AiConversation = components['schemas']['ConsoleAiConversationView']
export type AiConversationPage = components['schemas']['ConsoleAiConversationPageResponse']
export type AiTurn = components['schemas']['ConsoleAiTurnView']
export type AiCostSummary = components['schemas']['ConsoleAiCostSummary']
export type AiCapabilities = components['schemas']['ConsoleAiCapabilities']
export type AiAttachment = components['schemas']['ConsoleAiAttachmentView']
export type AiAttachmentSummary = components['schemas']['ConsoleAiAttachmentSummary']
export type AiClientTurn = components['schemas']['ConsoleAiClientTurnView']
type ConversationQuery = NonNullable<
  operations['listConsoleAiConversations']['parameters']['query']
>
type ConversationPageQuery = NonNullable<
  operations['pageConsoleAiConversations']['parameters']['query']
>
type TurnsQuery = NonNullable<operations['listConsoleAiConversationTurns']['parameters']['query']>

export function listAiConversations(query: ConversationQuery = {}): Promise<AiConversation[]> {
  return get<AiConversation[]>('/api/console/ai/conversations', query, {
    _silent: true,
  } as AxiosRequestConfig)
}

export function pageAiConversations(
  query: ConversationPageQuery = {},
): Promise<AiConversationPage> {
  return get<AiConversationPage>('/api/console/ai/conversations/page', query, {
    _silent: true,
  } as AxiosRequestConfig)
}

export function listAiTurns(conversationId: string, query: TurnsQuery = {}): Promise<AiTurn[]> {
  return get<AiTurn[]>(
    `/api/console/ai/conversations/${encodeURIComponent(conversationId)}/turns`,
    query,
  )
}

export function deleteAiConversation(conversationId: string): Promise<void> {
  return del<void>(`/api/console/ai/conversations/${encodeURIComponent(conversationId)}`)
}

export function getAiCostSummary(
  month?: string,
  options?: { silent?: boolean },
): Promise<AiCostSummary> {
  return get<AiCostSummary>(
    '/api/console/ai/cost-summary',
    month ? { month } : {},
    options?.silent ? ({ _silent: true } as AxiosRequestConfig) : undefined,
  )
}

export function getAiCapabilities(): Promise<AiCapabilities> {
  return get<AiCapabilities>('/api/console/ai/capabilities', {}, {
    _silent: true,
  } as AxiosRequestConfig)
}

export function uploadAiAttachment(file: File, clientAttachmentId: string): Promise<AiAttachment> {
  const form = new FormData()
  form.append('clientAttachmentId', clientAttachmentId)
  form.append('file', file)
  return post<AiAttachment>('/api/console/ai/attachments', form, {
    timeout: 60_000,
    _silent: true,
  } as AxiosRequestConfig)
}

export function getAiAttachmentByClientId(clientAttachmentId: string): Promise<AiAttachment> {
  return get<AiAttachment>(
    `/api/console/ai/attachments/by-client-id/${encodeURIComponent(clientAttachmentId)}`,
    {},
    { _silent: true } as AxiosRequestConfig,
  )
}

export function getAiAttachmentContent(id: string): Promise<Blob> {
  return get<Blob>(`/api/console/ai/attachments/${encodeURIComponent(id)}/content`, {}, {
    responseType: 'blob',
    _silent: true,
  } as AxiosRequestConfig)
}

export function deleteAiAttachment(id: string): Promise<void> {
  return del<void>(`/api/console/ai/attachments/${encodeURIComponent(id)}`)
}

export function getAiTurnByClientId(clientTurnId: string): Promise<AiClientTurn> {
  return get<AiClientTurn>(
    `/api/console/ai/turns/by-client-id/${encodeURIComponent(clientTurnId)}`,
    {},
    { _silent: true } as AxiosRequestConfig,
  )
}

export interface AiKnowledgeDocument {
  source: string
  title: string
  content: string
}

const knowledgeDocCache = new Map<string, AiKnowledgeDocument>()

/** 只读拉取单篇内置 AI 知识库 Markdown 文档（带内存缓存，用于参考来源弹窗渲染查阅）。 */
export async function getAiKnowledgeDocument(source: string): Promise<AiKnowledgeDocument> {
  const key = source.trim()
  const cached = knowledgeDocCache.get(key)
  if (cached) return cached
  const doc = await get<AiKnowledgeDocument>(
    `/api/console/ai/knowledge/${encodeURIComponent(key)}`,
    {},
    { _silent: true } as AxiosRequestConfig,
  )
  knowledgeDocCache.set(key, doc)
  return doc
}

export interface AiConversationShare {
  shareToken: string
  conversationId: string
  title: string
  sharedBy: string
  maxTurnNo: number
  createdAt: string
  expiresAt: string
}

export interface AiSharedTurn {
  turnNo: number
  prompt: string
  response: string | null
  status: string
  promptDecision: string | null
  modelName: string | null
  createdAt: string | null
  completedAt: string | null
}

export interface AiSharedConversation {
  shareToken: string
  tenantId: string
  title: string
  sharedBy: string
  createdAt: string
  expiresAt: string
  turns: AiSharedTurn[]
}

export function createAiConversationShare(
  conversationId: string,
  expireDays = 7,
): Promise<AiConversationShare> {
  return post<AiConversationShare>(
    `/api/console/ai/conversations/${encodeURIComponent(conversationId)}/shares`,
    { expireDays },
  )
}

export function listAiConversationShares(conversationId: string): Promise<AiConversationShare[]> {
  return get<AiConversationShare[]>(
    `/api/console/ai/conversations/${encodeURIComponent(conversationId)}/shares`,
    {},
    { _silent: true } as AxiosRequestConfig,
  )
}

export function revokeAiConversationShare(
  conversationId: string,
  shareToken: string,
): Promise<void> {
  return del<void>(
    `/api/console/ai/conversations/${encodeURIComponent(conversationId)}/shares/${encodeURIComponent(shareToken)}`,
  )
}

export function getAiSharedConversation(shareToken: string): Promise<AiSharedConversation> {
  return get<AiSharedConversation>(`/api/console/ai/shares/${encodeURIComponent(shareToken)}`, {}, {
    _silent: true,
  } as AxiosRequestConfig)
}
