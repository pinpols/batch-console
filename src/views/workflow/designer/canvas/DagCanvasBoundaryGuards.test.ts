// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ElementPlus, { ElMessage } from 'element-plus'
import { i18n } from '@/locales'
import { useDesignerStore } from '../store/useDesignerStore'
import NodePalette from '../toolbar/NodePalette.vue'
import PassthroughNodeForm from '../inspector/PassthroughNodeForm.vue'
import DagCanvas from './DagCanvas.vue'

vi.mock('@vue-flow/core', async () => {
  const { defineComponent, ref } = await import('vue')
  return {
    ConnectionLineType: { SmoothStep: 'smoothstep' },
    ConnectionMode: { Loose: 'loose' },
    MarkerType: { ArrowClosed: 'arrowclosed' },
    Position: { Top: 'top', Right: 'right', Bottom: 'bottom', Left: 'left' },
    getSmoothStepPath: () => ['M 0 0 L 10 10'],
    Handle: defineComponent({ template: '<div />' }),
    VueFlow: defineComponent({ template: '<div class="vue-flow-stub" />' }),
    useVueFlow: () => ({
      setNodes: vi.fn(),
      setEdges: vi.fn(),
      fitView: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      zoomTo: vi.fn(),
      viewport: ref({ zoom: 1 }),
      setCenter: vi.fn(),
      screenToFlowCoordinate: ({ x, y }: { x: number; y: number }) => ({ x, y }),
      onNodesInitialized: vi.fn(),
    }),
  }
})
vi.mock('@vue-flow/background', async () => {
  const { defineComponent } = await import('vue')
  return { Background: defineComponent({ template: '<div />' }) }
})
vi.mock('./FlowMinimap.vue', async () => {
  const { defineComponent } = await import('vue')
  return { default: defineComponent({ template: '<div />' }) }
})

describe('WF-END-02 画布边界守卫、节点库限制与只读透传检查器', () => {
  it('左侧节点库仅开放 JOB 与 GATEWAY', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDesignerStore()
    store.setLock({ isMine: true, lockedBy: 'test', expiresAt: '' })
    const wrapper = mount(NodePalette, {
      props: { collapsed: false },
      global: { plugins: [pinia, i18n, ElementPlus] },
    })
    try {
      const items = wrapper.findAll('.palette-item')
      expect(items).toHaveLength(2)
      expect(items.map((el) => el.attributes('aria-label'))).toEqual([
        i18n.global.t('workflowDesignerSpike.nodeJob'),
        i18n.global.t('workflowDesignerMvp.nodeGateway'),
      ])
    } finally {
      wrapper.unmount()
    }
  })

  it('画布拦截拖入第二个 START/END，并拦截键盘删除唯一 START/END（多 END 存量图允许删多余 END）', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDesignerStore()
    store.setLock({ isMine: true, lockedBy: 'test', expiresAt: '' })
    store.reset({
      nodes: [
        { id: 'START', nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 160 },
        { id: 'job_1', nodeCode: 'job_1', nodeName: 'Job 1', nodeType: 'JOB', x: 300, y: 160 },
        { id: 'END', nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 560, y: 160 },
      ],
      edges: [
        { id: 'e1', source: 'START', target: 'job_1' },
        { id: 'e2', source: 'job_1', target: 'END' },
      ],
    })
    const warnSpy = vi
      .spyOn(ElMessage, 'warning')
      .mockImplementation(() => ({ close: vi.fn() }) as never)
    const wrapper = mount(DagCanvas, {
      global: { plugins: [pinia, i18n, ElementPlus] },
    })
    try {
      const canvas = wrapper.get('.dag-canvas')
      // 阻止拖入第二个 START 或 END
      for (const boundaryType of ['START', 'END']) {
        await canvas.trigger('drop', {
          clientX: 200,
          clientY: 200,
          dataTransfer: { getData: () => boundaryType },
        })
      }
      expect(store.nodes.filter((n) => n.nodeType === 'START')).toHaveLength(1)
      expect(store.nodes.filter((n) => n.nodeType === 'END')).toHaveLength(1)
      expect(warnSpy).toHaveBeenCalledTimes(2)

      // 拦截删除唯一 START / END，但允许删除普通 JOB
      store.setSelection(['START', 'END', 'job_1'])
      await canvas.trigger('keydown', { key: 'Delete' })
      expect(store.nodes.map((n) => n.id)).toEqual(['START', 'END'])

      // 若存在多个 END（存量不合规图），允许删除多余 END，仅保留唯一 END
      store.addNode({ nodeCode: 'END_2', nodeName: 'END_2', nodeType: 'END', x: 600, y: 260 })
      store.setSelection(['END_2'])
      await canvas.trigger('keydown', { key: 'Delete' })
      expect(store.nodes.map((n) => n.id)).toEqual(['START', 'END'])
    } finally {
      wrapper.unmount()
      warnSpy.mockRestore()
    }
  })

  it('PassthroughNodeForm 只读展示 WAIT / TASK 的保留字段', () => {
    const wrapper = mount(PassthroughNodeForm, {
      props: {
        node: {
          id: 'wait_1',
          nodeCode: 'wait_1',
          nodeName: 'Wait File',
          nodeType: 'WAIT',
          x: 0,
          y: 0,
          attrs: {
            nodeCode: 'wait_1',
            nodeType: 'WAIT',
            timeoutSeconds: 600,
            sensorType: 'FILE',
          },
        },
        readonly: true,
      },
      global: { plugins: [i18n, ElementPlus] },
    })
    try {
      expect(wrapper.text()).toContain('WAIT')
      expect(wrapper.text()).toContain('timeoutSeconds')
      expect(wrapper.text()).toContain('600')
      expect(wrapper.text()).toContain('sensorType')
      expect(wrapper.text()).toContain('FILE')
    } finally {
      wrapper.unmount()
    }
  })

  it('画布不支持通过拖拽创建 WAIT / TASK 透传节点', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDesignerStore()
    store.setLock({ isMine: true, lockedBy: 'test', expiresAt: '' })
    store.reset({
      nodes: [
        { id: 'START', nodeCode: 'START', nodeName: 'START', nodeType: 'START', x: 80, y: 160 },
        { id: 'END', nodeCode: 'END', nodeName: 'END', nodeType: 'END', x: 560, y: 160 },
      ],
      edges: [],
    })
    const wrapper = mount(DagCanvas, {
      global: { plugins: [pinia, i18n, ElementPlus] },
    })
    try {
      const canvas = wrapper.get('.dag-canvas')
      for (const passthroughType of ['WAIT', 'TASK']) {
        await canvas.trigger('drop', {
          clientX: 200,
          clientY: 200,
          dataTransfer: { getData: () => passthroughType },
        })
      }
      expect(store.nodes.map((n) => n.nodeType)).toEqual(['START', 'END'])
    } finally {
      wrapper.unmount()
    }
  })
})
