// @vitest-environment jsdom
import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { describe, expect, it, vi } from 'vitest'
import { buildConsoleQueryKey, useConsoleQuery } from './useConsoleQuery'

describe('useConsoleQuery', () => {
  it('按租户与参数生成隔离的 queryKey，缺省租户归一为 __global__', () => {
    expect(buildConsoleQueryKey(['jobs', 'list'], ' tenant-a ', { pageNo: 1 })).toEqual([
      'jobs',
      'list',
      'tenant-a',
      { pageNo: 1 },
    ])
    expect(buildConsoleQueryKey(['workers', 'overview'], '')).toEqual([
      'workers',
      'overview',
      '__global__',
    ])
  })

  it('requireTenant=true 且租户为空时不触发查询，切换有效租户后自动拉取', async () => {
    const queryFn = vi.fn(async ({ tenantId }: { tenantId: string | undefined }) => ({
      items: [tenantId],
    }))
    const tenant = ref<string>('')
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    const Probe = defineComponent({
      setup() {
        return useConsoleQuery({
          scope: ['probe', 'list'],
          tenantId: tenant,
          requireTenant: true,
          queryFn,
        })
      },
      template: '<div />',
    })

    const wrapper = mount(Probe, {
      global: { plugins: [[VueQueryPlugin, { queryClient }]] },
    })

    expect(queryFn).not.toHaveBeenCalled()
    expect(wrapper.vm.loading).toBe(false)

    tenant.value = 'tenant-a'
    await vi.waitFor(() => {
      expect(queryFn).toHaveBeenCalledTimes(1)
      expect(wrapper.vm.data).toEqual({ items: ['tenant-a'] })
    })
  })
})
