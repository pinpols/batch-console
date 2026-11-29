/** Element Plus 清空下拉或输入会把 v-model 写成 null，不能直接调用 trim。 */
export function trimmedText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
