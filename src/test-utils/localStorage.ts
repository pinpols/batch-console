import { vi } from 'vitest'

export function stubLocalStorage() {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    get length() {
      return values.size
    },
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  } satisfies Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear' | 'key'> & {
    length: number
  })

  return values
}
