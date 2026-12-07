import type { InjectionKey, Ref } from 'vue'

/**
 * ProTable 向内部 ListPageQueryBar 提供尾部挂载点引用：
 * 当页面没有自定义 toolbar 插槽时，把“列设置”图标按钮内联收进筛选操作组尾部，
 * 避免为了单个“列设置”按钮多占一整行高度。
 */
export const PRO_TABLE_QUERY_TAIL_KEY: InjectionKey<Ref<HTMLElement | null>> =
  Symbol('pro-table-query-tail')
