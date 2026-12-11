const MAX_FILE_BYTES = 8 * 1024
export const MAX_AI_PROMPT_CHARS = 4000
export const MAX_AI_TEXT_ATTACHMENTS = 3

export type AiTextAttachment = { name: string; text: string }
export type AiTextAttachmentInput =
  AiTextAttachment | readonly AiTextAttachment[] | null | undefined

export class AiTextAttachmentError extends Error {
  constructor(readonly reason: 'type' | 'size' | 'encoding' | 'empty' | 'count') {
    super(reason)
  }
}

export function isSupportedAiTextFile(file: File): boolean {
  return /\.(txt|md|log)$/i.test(file.name)
}

export async function readAiTextAttachment(file: File): Promise<AiTextAttachment> {
  if (!isSupportedAiTextFile(file)) throw new AiTextAttachmentError('type')
  if (file.size > MAX_FILE_BYTES) throw new AiTextAttachmentError('size')
  let text: string
  try {
    const fileBytes = await file.arrayBuffer()
    const decodedText = new TextDecoder('utf-8', { fatal: true }).decode(fileBytes)
    text = decodedText.trim()
  } catch {
    throw new AiTextAttachmentError('encoding')
  }
  if (!text) throw new AiTextAttachmentError('empty')
  return { name: file.name, text }
}

function normalizeAttachments(attachments: AiTextAttachmentInput): readonly AiTextAttachment[] {
  if (!attachments) return []
  return Array.isArray(attachments) ? attachments : [attachments as AiTextAttachment]
}

function composePromptWithAttachments(question: string, list: readonly AiTextAttachment[]): string {
  const cleanQuestion = question.trim()
  if (!list.length) return cleanQuestion
  const blocks = list
    .map((item) => `[Reference file: ${item.name}]\n${item.text}\n[/Reference file]`)
    .join('\n\n')
  return `${cleanQuestion}\n\n${blocks}`
}

/** 安全计算提问正文与全部文本附件拼接后的总字符数（不抛异常，供输入计数器使用）。 */
export function aiPromptCombinedLength(
  question: string,
  attachments: AiTextAttachmentInput,
): number {
  return composePromptWithAttachments(question, normalizeAttachments(attachments)).length
}

export function aiPromptWithAttachment(
  question: string,
  attachments: AiTextAttachmentInput,
): string {
  const list = normalizeAttachments(attachments)
  if (list.length > MAX_AI_TEXT_ATTACHMENTS) throw new AiTextAttachmentError('count')
  const combined = composePromptWithAttachments(question, list)
  if (combined.length > MAX_AI_PROMPT_CHARS) throw new AiTextAttachmentError('size')
  return combined
}
