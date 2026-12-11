/**
 * 表格分页全局默认。
 *
 * - DEFAULT_PAGE_SIZE: 列表首次加载与各业务页面 `pageSize = ref(...)` 的默认值。
 * - DEFAULT_PAGE_SIZES: el-pagination `page-sizes` 下拉选项,首项与 DEFAULT_PAGE_SIZE 一致。
 *
 * 个别页面(详情内嵌小表、移动端 segmented 列表)可以覆盖,但不要再硬编码 20/50,
 * 统一从这里 import,避免「默认 N 一页」改动时漏点。
 */
export const DEFAULT_PAGE_SIZE = 15
export const DEFAULT_PAGE_SIZES: readonly number[] = [15, 30, 50, 100]

/** 弹窗、抽屉与次级嵌入式表格固定每页条数，避免单页行数过多撑爆浮层或次级面板。 */
export const EMBEDDED_PAGE_SIZE = 10

/** 详情页次级主表（如节点执行明细）的紧凑分页档位，默认 10 条并限制最大 50 条。 */
export const DETAIL_PAGE_SIZES: readonly number[] = [10, 20, 50]
