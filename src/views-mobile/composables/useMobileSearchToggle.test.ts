import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useMobileSearchToggle } from './useMobileSearchToggle'

describe('useMobileSearchToggle', () => {
  it('打开时聚焦，关闭时保留关键词', async () => {
    const searchOpen = ref(false)
    const focus = vi.fn()
    const searchBarRef = ref<{ focus: () => void } | null>({ focus })
    const keyword = ref('trace')
    const { toggleSearch } = useMobileSearchToggle({ searchOpen, searchBarRef })

    await toggleSearch()
    expect(searchOpen.value).toBe(true)
    expect(focus).toHaveBeenCalledOnce()
    await toggleSearch()
    expect(searchOpen.value).toBe(false)
    expect(keyword.value).toBe('trace')
  })

  it('传入关键词时关闭先清空关键词再收起搜索框', async () => {
    const searchOpen = ref(true)
    const keyword = ref('worker-a')
    const searchBarRef = ref<{ focus: () => void } | null>(null)
    const { toggleSearch } = useMobileSearchToggle({ searchOpen, searchBarRef, keyword })

    await toggleSearch()
    expect(keyword.value).toBe('')
    expect(searchOpen.value).toBe(false)
  })
})
