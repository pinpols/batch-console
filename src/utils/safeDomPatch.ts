import { purifyHtml } from '@/utils/safeHtml'

/**
 * 同步两个同名元素节点的属性，仅增删改存在差异的属性，避免无意义 DOM 重绘。
 */
function syncElementAttributes(target: Element, source: Element) {
  const targetAttrs = target.attributes
  for (let i = targetAttrs.length - 1; i >= 0; i -= 1) {
    const attrName = targetAttrs[i].name
    if (!source.hasAttribute(attrName)) {
      target.removeAttribute(attrName)
    }
  }
  const sourceAttrs = source.attributes
  for (let i = 0; i < sourceAttrs.length; i += 1) {
    const attr = sourceAttrs[i]
    if (target.getAttribute(attr.name) !== attr.value) {
      target.setAttribute(attr.name, attr.value)
    }
  }
}

/**
 * 轻量原地 DOM Diff：复用同名节点与既有子树，仅更新发生变化的文本节点与末尾新增节点。
 * 供 `v-safe-html` 在流式渲染末尾活跃块时使用，消除长段落、表格与代码块的整块重绘闪烁。
 */
function morphChildNodes(target: Node, source: Node) {
  const sourceChildren = Array.from(source.childNodes)
  const targetChildren = Array.from(target.childNodes)

  for (let i = 0; i < sourceChildren.length; i += 1) {
    const nextNode = sourceChildren[i]
    const prevNode = targetChildren[i]
    if (!prevNode) {
      target.appendChild(nextNode)
      continue
    }
    if (prevNode.nodeType === Node.TEXT_NODE && nextNode.nodeType === Node.TEXT_NODE) {
      if (prevNode.nodeValue !== nextNode.nodeValue) {
        prevNode.nodeValue = nextNode.nodeValue
      }
      continue
    }
    if (
      prevNode.nodeType === Node.ELEMENT_NODE &&
      nextNode.nodeType === Node.ELEMENT_NODE &&
      (prevNode as Element).tagName === (nextNode as Element).tagName
    ) {
      syncElementAttributes(prevNode as Element, nextNode as Element)
      morphChildNodes(prevNode, nextNode)
      continue
    }
    target.replaceChild(nextNode, prevNode)
  }

  for (let i = targetChildren.length - 1; i >= sourceChildren.length; i -= 1) {
    target.removeChild(targetChildren[i])
  }
}

const lastRenderedRaw = new WeakMap<HTMLElement, unknown>()

/**
 * 先经 DOMPurify 净化，再对目标容器执行原地 DOM Diff 更新。
 * 保留 `purifyHtml()` 单一安全边界，同时通过 WeakMap 短路未变化块，避免整块 `innerHTML` 重建导致的闪烁与选区丢失。
 */
export function patchSanitizedHtml(target: HTMLElement, raw: unknown) {
  if (lastRenderedRaw.has(target) && lastRenderedRaw.get(target) === raw) {
    return
  }
  lastRenderedRaw.set(target, raw)
  if (raw == null || raw === '') {
    target.innerHTML = ''
    return
  }
  const template = document.createElement('template')
  template.innerHTML = purifyHtml(raw)
  morphChildNodes(target, template.content)
}

export function clearSanitizedHtmlCache(target: HTMLElement) {
  lastRenderedRaw.delete(target)
}
