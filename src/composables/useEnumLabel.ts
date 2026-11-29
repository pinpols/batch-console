import type { Ref } from 'vue'
import { useI18n } from 'vue-i18n'

type MetaEnumMap = Record<string, Array<{ value?: string; label?: string }> | undefined>

export interface UseEnumLabelOptions {
  /** 值为空时的默认占位文本，默认空字符串（移动端或详情页可传 '—'） */
  emptyText?: string
  /** 可选后端元数据枚举映射，当 i18n 词条未命中时作为次级回退 */
  metaEnums?: Ref<MetaEnumMap | undefined | null>
}

/**
 * 统一枚举文案解析：按 `enum.<group>.<value>` 查国际化词条，
 * 未命中时按需回退到 metaEnums，最后回退原值。
 */
export function useEnumLabel(options: UseEnumLabelOptions = {}) {
  const { t, te } = useI18n({ useScope: 'global' })
  const emptyText = options.emptyText ?? ''

  function resolveEnumLabel(group: string, value?: string | null): string {
    if (!value) return emptyText
    const key = `enum.${group}.${value}`
    if (typeof te === 'function' ? te(key) : t(key) !== key) {
      return t(key)
    }
    const fromMeta = options.metaEnums?.value?.[group]?.find((item) => item.value === value)?.label
    return fromMeta ?? value
  }

  return { resolveEnumLabel }
}
