// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ElMessage } from 'element-plus'
import * as toolkit from '@/utils/operationsToolkit'
import FileInspectorPanel from './FileInspectorPanel.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string) => key,
  }),
}))

function createMockFile(name: string, content: string): File {
  const bytes = new TextEncoder().encode(content)
  const file = new File([bytes], name, { type: 'text/plain' })
  // jsdom File.prototype.arrayBuffer 兼容性兜底
  Object.defineProperty(file, 'arrayBuffer', {
    configurable: true,
    value: () => Promise.resolve(bytes.buffer.slice(0)),
  })
  const origSlice = file.slice.bind(file)
  Object.defineProperty(file, 'slice', {
    configurable: true,
    value: (start?: number, end?: number) => {
      const sliced = origSlice(start, end)
      Object.defineProperty(sliced, 'arrayBuffer', {
        configurable: true,
        value: () => Promise.resolve(bytes.slice(start ?? 0, end ?? bytes.length).buffer),
      })
      return sliced
    },
  })
  return file
}

let capturedOnChange: ((file: { raw: File }) => void) | null = null

function mountPanel() {
  capturedOnChange = null
  return mount(FileInspectorPanel, {
    global: {
      stubs: {
        'el-upload': {
          props: ['onChange'],
          mounted() {
            capturedOnChange = this.onChange as (file: { raw: File }) => void
          },
          updated() {
            capturedOnChange = this.onChange as (file: { raw: File }) => void
          },
          template: '<div class="upload-stub"><slot /></div>',
        },
        'el-icon': { template: '<span />' },
        'el-descriptions': { template: '<div><slot /></div>' },
        'el-descriptions-item': { template: '<div><slot /></div>' },
        'el-alert': { template: '<div />' },
        'el-button': {
          props: ['loading'],
          emits: ['click'],
          template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
        },
        CopyableText: {
          props: ['text'],
          template: '<span class="hash-result">{{ text }}</span>',
        },
      },
    },
  })
}

describe('FileInspectorPanel', () => {
  beforeEach(() => {
    vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: vi.fn() }))
    vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: vi.fn() }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('非 HTTPS 上下文缺少 crypto.subtle 时给出友好提示而不抛未捕获异常', async () => {
    vi.spyOn(toolkit, 'isWebCryptoSha256Supported').mockReturnValue(false)
    const wrapper = mountPanel()
    capturedOnChange?.({ raw: createMockFile('a.csv', 'a,b\n1,2\n') })
    await flushPromises()

    const hashBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('operationsToolkit.file.calculateHash'))
    expect(hashBtn).toBeDefined()
    await hashBtn!.trigger('click')
    await flushPromises()

    expect(ElMessage.warning).toHaveBeenCalledWith('operationsToolkit.file.hashUnavailable')
    expect(wrapper.find('.hash-result').exists()).toBe(false)
    wrapper.unmount()
  })

  it('计算 SHA-256 期间更换文件，旧文件的过期哈希结果不会覆盖新文件', async () => {
    vi.spyOn(toolkit, 'isWebCryptoSha256Supported').mockReturnValue(true)
    let resolveOldHash!: (hash: string) => void
    vi.spyOn(toolkit, 'sha256Hex').mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveOldHash = resolve
        }),
    )

    const wrapper = mountPanel()
    capturedOnChange?.({ raw: createMockFile('old.csv', 'a,b\n1,2\n') })
    await flushPromises()

    const hashBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('operationsToolkit.file.calculateHash'))
    await hashBtn!.trigger('click')

    // 哈希计算尚未返回时切换到新文件
    capturedOnChange?.({ raw: createMockFile('new.csv', 'x,y\n3,4\n') })
    await flushPromises()

    resolveOldHash('stale-hash-from-old-file')
    await flushPromises()

    expect(wrapper.find('.hash-result').exists()).toBe(false)
    wrapper.unmount()
  })
})
