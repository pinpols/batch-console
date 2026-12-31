import { nextTick, ref, type Ref } from 'vue'

/** 移动端 AI 输入框单/多行自适应高度与清空聚焦逻辑。 */
export function useAiMobileComposerResize(
  inputRef: Ref<HTMLTextAreaElement | null>,
  prompt: Ref<string>,
) {
  const multiline = ref(false)

  function autoResize() {
    const el = inputRef.value
    if (!el) return
    const val = prompt.value
    el.style.height = 'auto'
    if (!val) {
      multiline.value = false
      return
    }
    if (!multiline.value && (val.includes('\n') || el.scrollHeight > 34)) {
      multiline.value = true
      void nextTick(autoResize)
      return
    }
    if (multiline.value && !val.includes('\n') && val.length <= 12) {
      multiline.value = false
    }
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
  }

  function clearPrompt() {
    prompt.value = ''
    void nextTick(() => {
      autoResize()
      inputRef.value?.focus()
    })
  }

  return {
    multiline,
    autoResize,
    clearPrompt,
  }
}
