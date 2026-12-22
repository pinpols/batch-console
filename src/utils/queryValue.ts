/** 读取路由查询值：数组取首项，字符串裁剪首尾空白，其余返回空串。 */
export function readQueryText(raw: unknown): string {
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim()
  return typeof raw === 'string' ? raw.trim() : ''
}
