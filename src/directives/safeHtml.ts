import type { ObjectDirective } from 'vue'
import { clearSanitizedHtmlCache, patchSanitizedHtml } from '@/utils/safeDomPatch'

/**
 * 安全版 `v-html`。使用 DOMPurify 过滤，更新时通过原地 DOM Diff + WeakMap 短路复用既有节点，消除流式重绘闪烁。
 *
 * 项目已通过 ESLint `vue/no-v-html: error` 禁用原生 `v-html`；
 * 任何需要以 HTML 形式渲染的字符串，请统一用 `v-safe-html="content"`。
 *
 *   <div v-safe-html="content" />
 */
export const safeHtmlDirective: ObjectDirective<HTMLElement, unknown> = {
  mounted(el, binding) {
    patchSanitizedHtml(el, binding.value)
  },
  updated(el, binding) {
    if (binding.value === binding.oldValue) return
    patchSanitizedHtml(el, binding.value)
  },
  beforeUnmount(el) {
    clearSanitizedHtmlCache(el)
    el.innerHTML = ''
  },
}
