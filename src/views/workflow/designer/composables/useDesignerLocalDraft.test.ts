// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { useDesignerStore } from '../store/useDesignerStore'
import { useDesignerLocalDraft } from './useDesignerLocalDraft'

function mountDraftHelper(tenant = 'ta', workflowIdValue: number | null = 1) {
  const tenantId = ref(tenant)
  const workflowId = ref<number | null>(workflowIdValue)
  const layoutDirection = ref<'TB' | 'LR'>('LR')
  const store = useDesignerStore()
  const onRestored = vi.fn()
  let helper!: ReturnType<typeof useDesignerLocalDraft>

  const Host = defineComponent({
    setup() {
      helper = useDesignerLocalDraft({
        tenantId,
        workflowId,
        layoutDirection,
        store,
        onRestored,
      })
      return () => null
    },
  })

  const wrapper = mount(Host)
  return { wrapper, helper, store, tenantId, workflowId, layoutDirection, onRestored }
}

describe('useDesignerLocalDraft', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('暂存本地草稿后在重入时检出并支持一键恢复且保持未保存态', () => {
    const first = mountDraftHelper('ta', 42)
    first.store.setLock({ isMine: true, lockedBy: 'me', expiresAt: '' })
    first.store.reset({
      nodes: [{ id: 's', nodeCode: 's', nodeName: '开始', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    first.store.addNode({
      nodeCode: 'job_1',
      nodeName: '汇总作业',
      nodeType: 'JOB',
      x: 200,
      y: 0,
    })
    first.layoutDirection.value = 'TB'
    expect(first.helper.saveCurrentDraft()).toBe(true)
    expect(localStorage.getItem(`${STORAGE_KEYS.designerLocalDraftPrefix}ta:42`)).toBeTruthy()
    first.wrapper.unmount()

    // 模拟重新进入并加载服务端基线（只有 START 节点）
    const second = mountDraftHelper('ta', 42)
    second.store.setLock({ isMine: true, lockedBy: 'me', expiresAt: '' })
    second.store.reset({
      nodes: [{ id: 's', nodeCode: 's', nodeName: '开始', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    second.helper.checkPendingDraft()
    expect(second.helper.pendingDraft.value).not.toBeNull()
    expect(second.helper.pendingDraft.value?.snapshot.nodes).toHaveLength(2)

    expect(second.helper.restorePendingDraft()).toBe(true)
    expect(second.store.nodes).toHaveLength(2)
    expect(second.store.dirty).toBe(true)
    expect(second.layoutDirection.value).toBe('TB')
    expect(second.helper.pendingDraft.value).toBeNull()
    expect(second.onRestored).toHaveBeenCalledOnce()
    second.wrapper.unmount()
  })

  it('草稿与当前画布基线一致时自动清理不重复提示，丢弃后彻底清除', () => {
    const ctx = mountDraftHelper('ta', 7)
    ctx.store.setLock({ isMine: true, lockedBy: 'me', expiresAt: '' })
    ctx.store.reset({
      nodes: [{ id: 's', nodeCode: 's', nodeName: '开始', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    ctx.helper.saveCurrentDraft()
    ctx.helper.checkPendingDraft()
    expect(ctx.helper.pendingDraft.value).toBeNull()
    expect(localStorage.getItem(`${STORAGE_KEYS.designerLocalDraftPrefix}ta:7`)).toBeNull()

    ctx.store.addNode({ nodeCode: 'j1', nodeName: '作业1', nodeType: 'JOB', x: 100, y: 0 })
    ctx.helper.saveCurrentDraft()
    ctx.store.reset({
      nodes: [{ id: 's', nodeCode: 's', nodeName: '开始', nodeType: 'START', x: 0, y: 0 }],
      edges: [],
    })
    ctx.helper.checkPendingDraft()
    expect(ctx.helper.pendingDraft.value).not.toBeNull()
    ctx.helper.discardPendingDraft()
    expect(ctx.helper.pendingDraft.value).toBeNull()
    expect(localStorage.getItem(`${STORAGE_KEYS.designerLocalDraftPrefix}ta:7`)).toBeNull()
    ctx.wrapper.unmount()
  })

  it('按租户与工作流维度隔离，损坏 JSON 静默忽略', () => {
    localStorage.setItem(`${STORAGE_KEYS.designerLocalDraftPrefix}ta:new`, '{bad json')
    const ctx = mountDraftHelper('ta', null)
    ctx.helper.checkPendingDraft()
    expect(ctx.helper.pendingDraft.value).toBeNull()
    ctx.wrapper.unmount()
  })
})
