// @vitest-environment jsdom
import { computed, effectScope, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ElMessageBox } from 'element-plus'
import { fileApi } from '@/api/file'
import { queryFileChannels } from '@/api/fileChannelsQuery'
import { listFileTemplates } from '@/api/system'
import { CHUNK_UPLOAD_THRESHOLD_BYTES } from './chunkedFileUpload'
import { uploadTargetKeyFor, useManualFileUpload } from './useManualFileUpload'

vi.mock('@/api/file', () => ({
  fileApi: {
    listManualUploadTargets: vi.fn(),
    presignUpload: vi.fn(),
    uploadContent: vi.fn(),
    listUploadedChunks: vi.fn(),
    uploadChunk: vi.fn(),
    completeChunks: vi.fn(),
    confirmFileArrival: vi.fn(),
    list: vi.fn(),
  },
}))

vi.mock('@/api/fileChannelsQuery', () => ({
  queryFileChannels: vi.fn(),
}))

vi.mock('@/api/system', () => ({
  listFileTemplates: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessageBox: {
    confirm: vi.fn(),
  },
}))

function createDeferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeLargeFile(name = 'orders.csv', size = CHUNK_UPLOAD_THRESHOLD_BYTES + 1024): File {
  const file = new File(['x'], name, { type: 'text/csv', lastModified: 1_700_000_000_000 })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

function makePresignSession(fileId: number, tenantId: string) {
  return {
    fileId,
    tenantId,
    uploadMode: 'APP_MANAGED',
    uploadMethod: 'PUT',
    contentField: 'file',
    uploadUrl: `/api/console/files/${fileId}/content?tenantId=${tenantId}`,
  }
}

const TARGET = {
  tenantId: 'tenant-a',
  calendarCode: 'CAL_CN',
  workflowDefinitionId: 42,
  workflowCode: 'WF_DAILY',
  workflowName: 'Daily Import',
  fileGroupCode: 'GRP_ORDERS',
}

async function setupUpload(tenantRef = ref('tenant-a'), canMutateRef = ref(true)) {
  const scope = effectScope()
  const onUploaded = vi.fn()
  const state = scope.run(() =>
    useManualFileUpload({
      tenantId: computed(() => tenantRef.value),
      canMutateConfig: computed(() => canMutateRef.value),
      t: (key) => key,
      onUploaded,
    }),
  )!

  await state.openUploadDialog()
  state.uploadChannelCode.value = 'inbound'
  state.uploadTargetKey.value = uploadTargetKeyFor(TARGET)
  state.uploadBizDate.value = '2026-12-26'
  state.uploadRequiredFilesText.value = 'orders.csv'
  state.uploadBundleTemplateCode.value = 'TPL_A'
  state.selectedUploadFile.value = makeLargeFile()
  await nextTick()
  return { state, scope, onUploaded }
}

describe('useManualFileUpload 绑定快照与暂停阶段一致性', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(ElMessageBox.confirm).mockResolvedValue('confirm' as never)
    vi.mocked(queryFileChannels).mockResolvedValue([
      { channelCode: 'inbound', enabled: true } as never,
    ])
    vi.mocked(fileApi.listManualUploadTargets).mockResolvedValue([TARGET as never])
    vi.mocked(listFileTemplates).mockResolvedValue([
      { templateCode: 'TPL_A', templateType: 'IMPORT', enabled: true } as never,
      { templateCode: 'TPL_B', templateType: 'IMPORT', enabled: true } as never,
    ])
    vi.mocked(fileApi.listUploadedChunks).mockResolvedValue({
      fileId: 101,
      uploadedChunks: [0],
    } as never)
    vi.mocked(fileApi.completeChunks).mockResolvedValue({ status: 'UPLOADED' } as never)
    vi.mocked(fileApi.confirmFileArrival).mockResolvedValue({} as never)
  })

  it('Q1: 暂停后保持原绑定续传复用旧 fileId，修改模板或必需文件清单后强制重新确认并创建新会话', async () => {
    let presignSeq = 100
    vi.mocked(fileApi.presignUpload).mockImplementation(
      async (tenantId) => makePresignSession(++presignSeq, tenantId) as never,
    )
    vi.mocked(fileApi.list).mockImplementation(
      async (q) =>
        ({
          records: [{ id: Number(q.fileId), fileName: 'orders.csv', fileStatus: 'RECEIVED' }],
        }) as never,
    )

    // 1. 首次上传在分片 0 时暂停，生成 fileId=101 的断点
    const firstChunkGate = createDeferred()
    vi.mocked(fileApi.uploadChunk).mockImplementationOnce(
      async (_fid, _idx, _tot, _t, _s, _k, opts) => {
        opts?.signal?.addEventListener('abort', () => {
          firstChunkGate.reject(new DOMException('Aborted', 'AbortError'))
        })
        await firstChunkGate.promise
        return {} as never
      },
    )

    const { state, scope } = await setupUpload()
    const firstRun = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.chunkUpload.canPause.value).toBe(true))
    state.chunkUpload.pause()
    await firstRun
    expect(state.uploadStageKey.value).toBe('uploadStagePaused')
    expect(state.chunkUpload.checkpoint.value?.fileId).toBe(101)
    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(1)

    // 2. 仅切换模板为 TPL_B：旧断点与暂停提示立即清空，调用 submitManualUpload(true) 仍必须重新确认并生成新 fileId=102
    state.uploadBundleTemplateCode.value = 'TPL_B'
    await nextTick()
    expect(state.chunkUpload.checkpoint.value).toBeNull()
    expect(state.uploadStageKey.value).toBe('')
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)
    await state.submitManualUpload(true)

    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(2)
    expect(fileApi.presignUpload).toHaveBeenCalledTimes(2)
    expect(vi.mocked(fileApi.presignUpload).mock.calls[1]?.[4]?.bundleTemplateCode).toBe('TPL_B')
    expect(fileApi.confirmFileArrival).toHaveBeenCalledWith(102, 'tenant-a', expect.any(String))
    expect(fileApi.confirmFileArrival).not.toHaveBeenCalledWith(
      101,
      expect.anything(),
      expect.anything(),
    )

    // 3. 仅修改必需文件清单并重新触发暂停后：再改回原清单可从 localStorage 恢复同绑定断点；改清单后不会复用旧 fileId
    state.uploadResult.value = null
    const secondChunkGate = createDeferred()
    vi.mocked(fileApi.uploadChunk).mockImplementationOnce(
      async (_fid, _idx, _tot, _t, _s, _k, opts) => {
        opts?.signal?.addEventListener('abort', () => {
          secondChunkGate.reject(new DOMException('Aborted', 'AbortError'))
        })
        await secondChunkGate.promise
        return {} as never
      },
    )
    const thirdRun = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.chunkUpload.canPause.value).toBe(true))
    state.chunkUpload.pause()
    await thirdRun
    expect(state.chunkUpload.checkpoint.value?.fileId).toBe(103)

    // 修改必需文件清单（仍包含 orders.csv）→ 不可复用 103
    state.uploadRequiredFilesText.value = 'orders.csv\nsummary.csv'
    await nextTick()
    expect(state.chunkUpload.checkpoint.value).toBeNull()
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)
    await state.submitManualUpload(true)
    expect(fileApi.presignUpload).toHaveBeenCalledTimes(4)
    expect(vi.mocked(fileApi.presignUpload).mock.calls[3]?.[4]?.requiredFileNames).toEqual([
      'orders.csv',
      'summary.csv',
    ])
    expect(fileApi.confirmFileArrival).toHaveBeenCalledWith(104, 'tenant-a', expect.any(String))
    expect(fileApi.confirmFileArrival).not.toHaveBeenCalledWith(
      103,
      expect.anything(),
      expect.anything(),
    )
    scope.stop()
  })

  it('Q1: 同绑定原样续传跳过二次确认并复用旧 fileId；切换租户不跨租户复用', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(201, 'tenant-a') as never)
    vi.mocked(fileApi.list).mockResolvedValue({
      records: [{ id: 201, fileName: 'orders.csv', fileStatus: 'RECEIVED' }],
    } as never)

    const pauseGate = createDeferred()
    vi.mocked(fileApi.uploadChunk).mockImplementationOnce(
      async (_fid, _idx, _tot, _t, _s, _k, opts) => {
        opts?.signal?.addEventListener('abort', () => {
          pauseGate.reject(new DOMException('Aborted', 'AbortError'))
        })
        await pauseGate.promise
        return {} as never
      },
    )

    const tenantRef = ref('tenant-a')
    const { state, scope } = await setupUpload(tenantRef)
    const run1 = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.chunkUpload.canPause.value).toBe(true))
    state.chunkUpload.pause()
    await run1
    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(1)

    // 同绑定原样续传：跳过确认，复用 fileId=201
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)
    await state.submitManualUpload(true)
    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(1)
    expect(fileApi.presignUpload).toHaveBeenCalledTimes(1)
    expect(fileApi.confirmFileArrival).toHaveBeenCalledWith(201, 'tenant-a', expect.any(String))

    // 切换租户后清空上传上下文
    tenantRef.value = 'tenant-b'
    await nextTick()
    expect(state.uploadDialogVisible.value).toBe(false)
    expect(state.selectedUploadFile.value).toBeNull()
    scope.stop()
  })

  it('Q3: 仅在分片传输阶段允许暂停，进入合并、确认和回读阶段后关闭暂停且调用 pause 无效', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(301, 'tenant-a') as never)

    const chunkGate = createDeferred()
    const mergeGate = createDeferred()
    const confirmGate = createDeferred()
    const rereadGate = createDeferred()

    vi.mocked(fileApi.uploadChunk).mockImplementation(async () => {
      await chunkGate.promise
      return {} as never
    })
    vi.mocked(fileApi.completeChunks).mockImplementation(async () => {
      await mergeGate.promise
      return { status: 'UPLOADED' } as never
    })
    vi.mocked(fileApi.confirmFileArrival).mockImplementation(async () => {
      await confirmGate.promise
      return {} as never
    })
    vi.mocked(fileApi.list).mockImplementation(async () => {
      await rereadGate.promise
      return {
        records: [{ id: 301, fileName: 'orders.csv', fileStatus: 'RECEIVED' }],
      } as never
    })

    const { state, scope } = await setupUpload()
    const uploadPromise = state.submitManualUpload(false)

    // 1. 传输阶段：允许暂停
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageTransferring'))
    expect(state.chunkUpload.canPause.value).toBe(true)

    // 2. 放行分片，进入合并阶段：立即关闭暂停，调用 pause() 不会将 paused 置为 true
    chunkGate.resolve()
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageMerging'))
    expect(state.chunkUpload.canPause.value).toBe(false)
    state.chunkUpload.pause()
    expect(state.chunkUpload.paused.value).toBe(false)

    // 3. 放行合并，进入确认阶段：仍不可暂停
    mergeGate.resolve()
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageConfirming'))
    expect(state.chunkUpload.canPause.value).toBe(false)
    state.chunkUpload.pause()
    expect(state.chunkUpload.paused.value).toBe(false)

    // 4. 放行确认，进入回读阶段：仍不可暂停，最终完成
    confirmGate.resolve()
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageVerifying'))
    expect(state.chunkUpload.canPause.value).toBe(false)
    state.chunkUpload.pause()
    expect(state.chunkUpload.paused.value).toBe(false)

    rereadGate.resolve()
    await uploadPromise
    expect(state.uploadResult.value?.id).toBe(301)
    expect(state.chunkUpload.canPause.value).toBe(false)
    scope.stop()
  })

  it('R1: 上传途中切换租户（含 A→B、A→B→A 与迟到失败）立即隔离弹窗，旧结果/旧报错不回写当前界面且按原断点清理', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(401, 'tenant-a') as never)
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)

    const listGateA = createDeferred<{
      records: Array<{ id: number; fileName: string; fileStatus: string }>
    }>()
    vi.mocked(fileApi.list).mockImplementationOnce(async () => listGateA.promise as never)

    const tenantRef = ref('tenant-a')
    const { state, scope, onUploaded } = await setupUpload(tenantRef)
    const runA = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageVerifying'))

    // 切到租户 B：弹窗立即关闭并清空状态
    tenantRef.value = 'tenant-b'
    await nextTick()
    expect(state.uploadDialogVisible.value).toBe(false)
    expect(state.uploadResult.value).toBeNull()

    // 释放租户 A 迟到成功响应：不得回写到当前弹窗，也不得触发 onUploaded
    listGateA.resolve({
      records: [{ id: 401, fileName: 'orders.csv', fileStatus: 'RECEIVED' }],
    })
    await runA
    expect(state.uploadDialogVisible.value).toBe(false)
    expect(state.uploadResult.value).toBeNull()
    expect(onUploaded).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)

    // A → B → A 往返场景：旧 A 的迟到失败也不得污染新开的 A 弹窗
    tenantRef.value = 'tenant-a'
    await nextTick()
    await state.openUploadDialog()
    state.uploadChannelCode.value = 'inbound'
    state.uploadTargetKey.value = uploadTargetKeyFor(TARGET)
    state.uploadBizDate.value = '2026-12-26'
    state.uploadRequiredFilesText.value = 'orders.csv'
    state.uploadBundleTemplateCode.value = 'TPL_A'
    state.selectedUploadFile.value = makeLargeFile()
    await nextTick()

    const failGateA = createDeferred<never>()
    vi.mocked(fileApi.list).mockImplementationOnce(async () => failGateA.promise)
    const runOldA = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageVerifying'))

    tenantRef.value = 'tenant-b'
    await nextTick()
    tenantRef.value = 'tenant-a'
    await nextTick()
    await state.openUploadDialog()

    failGateA.reject(new Error('late network error'))
    await runOldA
    expect(state.uploadErrorKey.value).toBe('')
    expect(state.uploadErrorFileId.value).toBeNull()
    expect(state.uploadDialogVisible.value).toBe(true)
    scope.stop()
  })

  it('R2: 确认期间撤权不发起 presignUpload，并发重复提交仅创建一次会话且取消确认后释放互斥锁', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(501, 'tenant-a') as never)
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)
    vi.mocked(fileApi.list).mockResolvedValue({
      records: [{ id: 501, fileName: 'orders.csv', fileStatus: 'RECEIVED' }],
    } as never)

    // 1. 确认期间撤权 → presignUpload 调用 0 次
    const confirmGate1 = createDeferred<string>()
    vi.mocked(ElMessageBox.confirm).mockImplementationOnce(() => confirmGate1.promise as never)
    const tenantRef = ref('tenant-a')
    const canMutateRef = ref(true)
    const { state, scope } = await setupUpload(tenantRef, canMutateRef)
    const revokedRun = state.submitManualUpload(false)
    canMutateRef.value = false
    await nextTick()
    confirmGate1.resolve('confirm')
    await revokedRun
    expect(fileApi.presignUpload).not.toHaveBeenCalled()

    // 2. 恢复权限后取消确认 → 锁释放，允许后续再次提交
    canMutateRef.value = true
    await nextTick()
    vi.mocked(ElMessageBox.confirm).mockRejectedValueOnce('cancel')
    await state.submitManualUpload(false)
    expect(fileApi.presignUpload).not.toHaveBeenCalled()

    // 3. 并发两次进入 submitManualUpload → 仅弹出一次确认且 presignUpload 仅调用 1 次
    const confirmGate2 = createDeferred<string>()
    vi.mocked(ElMessageBox.confirm).mockImplementationOnce(() => confirmGate2.promise as never)
    const p1 = state.submitManualUpload(false)
    const p2 = state.submitManualUpload(false)
    confirmGate2.resolve('confirm')
    await Promise.all([p1, p2])
    expect(fileApi.presignUpload).toHaveBeenCalledTimes(1)
    expect(state.uploadResult.value?.id).toBe(501)
    scope.stop()
  })

  it('R1a: 合并阶段切换租户后，旧合并响应返回不再发起旧租户的 confirmFileArrival', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(601, 'tenant-a') as never)
    vi.mocked(fileApi.uploadChunk).mockResolvedValue({} as never)
    const mergeGate = createDeferred<{ status: string }>()
    vi.mocked(fileApi.completeChunks).mockImplementationOnce(async () => mergeGate.promise as never)

    const tenantRef = ref('tenant-a')
    const { state, scope } = await setupUpload(tenantRef)
    const runA = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.uploadStageKey.value).toBe('uploadStageMerging'))

    tenantRef.value = 'tenant-b'
    await nextTick()
    mergeGate.resolve({ status: 'UPLOADED' })
    await runA

    expect(fileApi.confirmFileArrival).not.toHaveBeenCalled()
    expect(fileApi.list).not.toHaveBeenCalled()
    scope.stop()
  })

  it('R1b: 切租户并重开弹窗后，旧分片中止回调不再污染新租户进度', async () => {
    vi.mocked(fileApi.presignUpload).mockResolvedValue(makePresignSession(701, 'tenant-a') as never)
    const abortGate = createDeferred<void>()
    vi.mocked(fileApi.uploadChunk).mockImplementationOnce(
      async (_fid, _idx, _tot, _t, _s, _k, opts) => {
        opts?.onProgress?.(1024)
        opts?.signal?.addEventListener('abort', () => {
          // 模拟网络层在下一个微任务才抛出 AbortError，触发 uploadFileInChunks 内部 catch -> emitProgress
          queueMicrotask(() => abortGate.reject(new DOMException('Aborted', 'AbortError')))
        })
        await abortGate.promise
        return {} as never
      },
    )

    const tenantRef = ref('tenant-a')
    const { state, scope } = await setupUpload(tenantRef)
    const runA = state.submitManualUpload(false)
    await vi.waitFor(() => expect(state.chunkUpload.canPause.value).toBe(true))

    tenantRef.value = 'tenant-b'
    await nextTick()
    await state.openUploadDialog()
    await runA

    expect(state.chunkUpload.progress.value).toBeNull()
    expect(state.chunkUpload.phase.value).toBe('idle')
    scope.stop()
  })
})
