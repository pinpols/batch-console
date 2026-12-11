/**
 * 给 ElMessage 全局打补丁：
 *  1. 默认开启 grouping，避免相同内容连续触发时出现堆叠 toast（合并并显示 ×N 计数）。
 *  2. 为未显式指定时长的 warning / error 裸调用提供更充裕的阅读时长，error 默认带关闭按钮。
 */
import { ElMessage } from 'element-plus'

type MessageType = 'success' | 'warning' | 'info' | 'error'

const types: MessageType[] = ['success', 'warning', 'info', 'error']

const DEFAULT_TYPE_OPTIONS: Partial<
  Record<MessageType, { duration: number; showClose?: boolean }>
> = {
  warning: { duration: 3200 },
  error: { duration: 4500, showClose: true },
}

export function installMessagePatch() {
  for (const t of types) {
    const original = ElMessage[t].bind(ElMessage)
    const defaults = DEFAULT_TYPE_OPTIONS[t]
    ElMessage[t] = ((opts: unknown) => {
      const base: Record<string, unknown> =
        typeof opts === 'string'
          ? { message: opts }
          : opts && typeof opts === 'object'
            ? { ...(opts as Record<string, unknown>) }
            : { message: String(opts ?? '') }
      const norm = {
        ...defaults,
        ...base,
        grouping: base.grouping ?? true,
      }
      return original(norm as never)
    }) as (typeof ElMessage)[typeof t]
  }
}
