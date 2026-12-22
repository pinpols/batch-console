import { describe, expect, it } from 'vitest'
import { computed, ref } from 'vue'
import { useLocalList } from './useLocalList'

describe('useLocalList', () => {
  it('对过滤后的集合切片并维护页码与条数', () => {
    const items = ref([1, 2, 3, 4, 5, 6, 7])
    const even = computed(() => items.value.filter((n) => n % 2 === 0))
    const list = useLocalList(even, { pageSize: 2 })

    expect(list.total.value).toBe(3)
    expect(list.rows.value).toEqual([2, 4])
    expect(list.page.value).toBe(1)

    list.goToPage(2)
    expect(list.rows.value).toEqual([6])
    list.goToPage(99)
    expect(list.rows.value).toEqual([])

    list.changePageSize(3)
    expect(list.page.value).toBe(1)
    expect(list.pageSize.value).toBe(3)
    expect(list.rows.value).toEqual([2, 4, 6])

    list.resetPage()
    expect(list.page.value).toBe(1)
  })
})
