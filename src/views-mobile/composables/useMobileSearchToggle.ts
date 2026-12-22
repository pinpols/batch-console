import { nextTick, type Ref } from 'vue'

/** 移动端顶栏搜索开关：打开后聚焦搜索框；传入 keyword 时关闭同时清空关键词。 */
export function useMobileSearchToggle(options: {
  searchOpen: Ref<boolean>
  searchBarRef: Ref<{ focus: () => void } | null>
  keyword?: Ref<string>
}) {
  async function toggleSearch() {
    if (options.searchOpen.value) {
      if (options.keyword) options.keyword.value = ''
      options.searchOpen.value = false
      return
    }
    options.searchOpen.value = true
    await nextTick()
    options.searchBarRef.value?.focus()
  }

  return { toggleSearch }
}
