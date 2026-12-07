import type { InjectionKey, Ref } from 'vue'

export interface JsonExpandCommand {
  version: number
  expanded: boolean
}

/** JsonPreview 向任意深度的 JsonNode 广播一键“全部展开 / 全部收起”指令 */
export const JSON_PREVIEW_EXPAND_KEY: InjectionKey<Ref<JsonExpandCommand>> =
  Symbol('json-preview-expand')
