import type { InjectionKey, Ref } from 'vue'

/**
 * 聚合中心页（如 PlatformSettingsHub）向子页提供顶栏右上角操作区挂载点：
 * 子页的 PageHeader #actions 或嵌入式操作按钮自动 Teleport 到统一右上角，
 * 与单页列表的“标题在左、主操作在右上角”布局完全一致。
 */
export const PAGE_HEADER_HUB_ACTIONS_KEY: InjectionKey<Ref<HTMLElement | null>> =
  Symbol('page-header-hub-actions')
