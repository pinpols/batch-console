<template>
  <div
    class="json-textarea-input"
    :class="{
      'json-textarea-input--dragover': dragover,
      'json-textarea-input--loaded': hasNonBlankValue(modelValue),
      'json-textarea-input--error': parseStatus.kind === 'error',
    }"
    @dragover.prevent="!effectiveDisabled && (dragover = true)"
    @dragenter.prevent="!effectiveDisabled && (dragover = true)"
    @dragleave.prevent="onDragLeave"
    @drop.prevent.stop="onDropFile"
    @paste="onPasteFile"
  >
    <el-input
      :model-value="modelValue"
      type="textarea"
      :rows="rows"
      :placeholder="effectivePlaceholder"
      :spellcheck="false"
      :disabled="effectiveDisabled"
      :aria-invalid="parseStatus.kind === 'error' ? 'true' : undefined"
      class="json-textarea-input__textarea"
      @update:model-value="onTextInput"
    />
    <div class="json-textarea-input__bar">
      <div class="json-textarea-input__left">
        <el-button
          :icon="UploadFilled"
          size="small"
          :disabled="effectiveDisabled"
          @click="onFilePick"
        >
          {{ t('jsonTextareaInput.chooseFile') }}
        </el-button>
        <span v-if="fileName" class="json-textarea-input__file">
          <el-icon><Document /></el-icon>
          {{ fileName }}
          <span v-if="fileSize" class="json-textarea-input__size"
            >({{ formatBytes(fileSize) }})</span
          >
        </span>
        <span v-else class="json-textarea-input__tip">
          {{ t('jsonTextareaInput.dropOrPasteHint') }}
        </span>
      </div>
      <div class="json-textarea-input__right">
        <span
          v-if="parseStatus.kind === 'error'"
          class="json-textarea-input__parse-err"
          role="alert"
        >
          <el-icon aria-hidden="true"><Warning /></el-icon>
          {{ parseStatus.message }}
        </span>
        <span v-else-if="parseStatus.kind === 'ok'" class="json-textarea-input__parse-ok">
          <el-icon><Check /></el-icon>
          {{ t('jsonTextareaInput.validPrefix') }} · {{ parseStatus.summary }}
        </span>
        <template v-if="parseStatus.kind === 'ok'">
          <el-button
            link
            type="primary"
            size="small"
            :disabled="effectiveDisabled"
            @click="onFormat"
          >
            {{ t('jsonTextareaInput.format') }}
          </el-button>
          <el-button link type="info" size="small" :disabled="effectiveDisabled" @click="onMinify">
            {{ t('jsonTextareaInput.minify') }}
          </el-button>
          <el-button link type="info" size="small" @click="onCopy">
            {{ copied ? t('jsonTextareaInput.copied') : t('jsonTextareaInput.copy') }}
          </el-button>
        </template>
        <el-button
          v-if="showClearButton"
          link
          type="info"
          size="small"
          :disabled="effectiveDisabled"
          @click="onClear"
        >
          {{ t('common.clear') }}
        </el-button>
        <span v-if="$slots.actions" class="json-textarea-input__actions">
          <slot name="actions" />
        </span>
      </div>
    </div>
    <input
      ref="fileInputEl"
      type="file"
      accept="application/json,.json"
      :disabled="effectiveDisabled"
      hidden
      @change="onFileChange"
    />
  </div>
</template>

<script setup lang="ts">
  /**
   * 通用 JSON 文本输入框 — 支持三合一输入(粘贴文本 / 拖入文件 / 选择文件)+ 实时解析提示。
   *
   * v-model:
   *   <JsonTextareaInput v-model="form.payloadJson" />
   *
   * 设计要点:
   *   - 不强校验 JSON 合法性,只解析后给视觉反馈(parse err 红字 / 合法显示摘要)
   *   - 大文件限制 (maxBytes prop,默认 5 MB) 防误传超大 bundle
   *   - 文件类型限制 .json(扩展名 + MIME 双判)
   *   - paste 事件:有文件走文件路径,纯文本不拦截让 el-input 原生 paste 接管
   */
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, useFormDisabled } from 'element-plus'
  import {
    Upload as UploadFilled,
    FileText as Document,
    TriangleAlert as Warning,
    Check,
  } from '@lucide/vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { copyText } from '@/utils/clipboard'
  import { safeParseJson } from '@/utils/safeJson'

  const { t } = useI18n({ useScope: 'global' })

  const props = withDefaults(
    defineProps<{
      modelValue?: string
      rows?: number
      placeholder?: string
      disabled?: boolean
      /** 是否在空值时初始化为与 expect 匹配的 JSON 种子 */
      initializeDefault?: boolean
      /** 文件大小上限,bytes (默认 5MB) */
      maxBytes?: number
      /** 期望根 JSON 类型:object / array / any */
      expect?: 'object' | 'array' | 'any'
    }>(),
    {
      modelValue: '',
      rows: 8,
      placeholder: '',
      disabled: undefined,
      initializeDefault: true,
      maxBytes: 5 * 1024 * 1024,
      expect: 'any',
    },
  )

  const emit = defineEmits<{
    (e: 'update:modelValue', value: string): void
    (e: 'file-loaded', file: File): void
  }>()

  const dragover = ref(false)
  const effectiveDisabled = useFormDisabled()
  const fileReadGeneration = ref(0)
  const fileReading = ref(false)
  const pinia = getActivePinia()
  const tenant = pinia ? useTenantStore(pinia) : null
  function invalidateFileRead() {
    fileReadGeneration.value += 1
    fileReading.value = false
  }
  if (tenant) {
    useTenantChangeGuard(
      () => fileReading.value,
      () => [fileReading.value, fileReadGeneration.value],
    )
    watch(
      () => tenant.revision,
      () => {
        invalidateFileRead()
        fileName.value = ''
        fileSize.value = 0
      },
      { flush: 'sync' },
    )
  }
  watch(
    effectiveDisabled,
    (disabled) => {
      if (disabled) {
        invalidateFileRead()
        dragover.value = false
      }
    },
    { flush: 'sync' },
  )
  watch(() => props.modelValue, invalidateFileRead, { flush: 'sync' })
  onBeforeUnmount(() => {
    invalidateFileRead()
    if (copyTimer) clearTimeout(copyTimer)
  })
  const fileInputEl = ref<HTMLInputElement>()
  const fileName = ref('')
  const fileSize = ref(0)
  const copied = ref(false)
  let copyTimer: ReturnType<typeof setTimeout> | undefined

  const defaultSeed = computed(() => (props.expect === 'array' ? '[]' : '{}'))
  const showClearButton = computed(() => {
    if (!hasNonBlankValue(props.modelValue)) return false
    if (props.initializeDefault && props.modelValue?.trim() === defaultSeed.value) return false
    return true
  })

  function hasNonBlankValue(value?: string): boolean {
    const valueText = value?.toString()
    const trimmedValue = valueText?.trim()
    return Boolean(trimmedValue)
  }

  function ensureDefault() {
    if (effectiveDisabled.value || !props.initializeDefault) return
    const currentValue = props.modelValue
    if (!currentValue) {
      emit('update:modelValue', defaultSeed.value)
      return
    }
    const currentValueText = currentValue.toString()
    const trimmedCurrentValue = currentValueText.trim()
    if (!trimmedCurrentValue) {
      emit('update:modelValue', defaultSeed.value)
    }
  }
  onMounted(ensureDefault)

  const effectivePlaceholder = computed(
    () => props.placeholder || t('jsonTextareaInput.placeholder'),
  )

  type ParseStatus =
    { kind: 'idle' } | { kind: 'ok'; summary: string } | { kind: 'error'; message: string }

  const parseStatus = computed<ParseStatus>(() => {
    const modelValue = props.modelValue
    const modelValueText = modelValue?.toString()
    const raw = modelValueText?.trim()
    if (!raw) return { kind: 'idle' }
    try {
      const parsed = JSON.parse(raw)
      if (props.expect === 'array' && !Array.isArray(parsed)) {
        return { kind: 'error', message: t('jsonTextareaInput.expectArray') }
      }
      if (props.expect === 'object') {
        const isJsonObject = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        if (!isJsonObject) {
          return { kind: 'error', message: t('jsonTextareaInput.expectObject') }
        }
      }
      const summary = Array.isArray(parsed)
        ? t('jsonTextareaInput.summaryArray', { n: parsed.length })
        : typeof parsed === 'object' && parsed !== null
          ? t('jsonTextareaInput.summaryObject', { n: Object.keys(parsed).length })
          : t('jsonTextareaInput.summaryValue', { type: typeof parsed })
      return { kind: 'ok', summary }
    } catch (err) {
      const detail = (err as Error).message.replace(/^JSON\.parse: /, '')
      return { kind: 'error', message: t('jsonTextareaInput.parseError', { detail }) }
    }
  })

  function onFilePick() {
    if (effectiveDisabled.value) return
    fileInputEl.value?.click()
  }

  function onTextInput(value: string) {
    if (effectiveDisabled.value) return
    invalidateFileRead()
    fileName.value = ''
    fileSize.value = 0
    emit('update:modelValue', value)
  }

  function onDragLeave(ev: DragEvent) {
    const current = ev.currentTarget as HTMLElement | null
    const related = ev.relatedTarget as Node | null
    if (current && related && current.contains(related)) return
    dragover.value = false
  }

  function formatCurrent(pretty: boolean) {
    if (effectiveDisabled.value || parseStatus.value.kind !== 'ok') return
    const raw = props.modelValue?.trim() ?? ''
    if (!raw) return
    const parsed = safeParseJson(raw)
    if (parsed === raw && typeof parsed === 'string') return
    emit('update:modelValue', pretty ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed))
  }

  function onFormat() {
    formatCurrent(true)
  }

  function onMinify() {
    formatCurrent(false)
  }

  async function onCopy() {
    if (!hasNonBlankValue(props.modelValue)) return
    if (await copyText(props.modelValue ?? '')) {
      copied.value = true
      if (copyTimer) clearTimeout(copyTimer)
      copyTimer = setTimeout(() => {
        copied.value = false
        copyTimer = undefined
      }, 1500)
    }
  }

  async function loadFile(file: File) {
    if (effectiveDisabled.value) return
    invalidateFileRead()
    const generation = fileReadGeneration.value
    const isJsonFile = /\.json$/i.test(file.name) || file.type === 'application/json'
    if (!isJsonFile) {
      const displayName = file.name || file.type || t('jsonTextareaInput.unknownFile')
      ElMessage.warning(
        t('jsonTextareaInput.onlyJsonFile', {
          name: displayName,
        }),
      )
      return
    }
    if (file.size > props.maxBytes) {
      const sizeLimitMegabytes = Math.round(props.maxBytes / 1024 / 1024)
      ElMessage.error(
        t('jsonTextareaInput.fileTooLarge', {
          mb: sizeLimitMegabytes,
        }),
      )
      return
    }
    fileReading.value = true
    try {
      const text = await file.text()
      if (effectiveDisabled.value || generation !== fileReadGeneration.value) return
      emit('update:modelValue', text)
      emit('file-loaded', file)
      fileName.value = file.name
      fileSize.value = file.size
      ElMessage.success(t('jsonTextareaInput.loaded', { name: file.name }))
    } catch (err) {
      if (effectiveDisabled.value || generation !== fileReadGeneration.value) return
      ElMessage.error(t('jsonTextareaInput.readFailed', { message: (err as Error).message }))
    } finally {
      if (generation === fileReadGeneration.value) fileReading.value = false
    }
  }

  async function onFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) await loadFile(file)
  }

  async function onDropFile(ev: DragEvent) {
    dragover.value = false
    const file = ev.dataTransfer?.files?.[0]
    if (file) await loadFile(file)
  }

  async function onPasteFile(ev: ClipboardEvent) {
    const file = ev.clipboardData?.files?.[0]
    if (file) {
      ev.preventDefault()
      await loadFile(file)
    }
    // 纯文本 paste 不拦截,let el-input 原生 paste 接管
  }

  function onClear() {
    if (effectiveDisabled.value) return
    invalidateFileRead()
    emit('update:modelValue', props.initializeDefault ? defaultSeed.value : '')
    fileName.value = ''
    fileSize.value = 0
  }

  function formatBytes(n: number): string {
    if (n < 1024) return `${n} B`
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
    return `${(n / 1024 / 1024).toFixed(2)} MB`
  }
</script>

<style scoped>
  .json-textarea-input {
    position: relative;
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-control);
    transition: background-color var(--motion-duration-sm) var(--motion-ease-standard);
    width: 100%;
  }

  .json-textarea-input__textarea {
    flex: 1 1 auto;
    min-height: 0;
  }

  .json-textarea-input__textarea :deep(.el-textarea) {
    height: 100%;
  }
  .json-textarea-input--error :deep(.el-textarea__inner) {
    box-shadow: inset 0 0 0 1px var(--color-danger);
  }

  .json-textarea-input--dragover :deep(.el-textarea__inner) {
    box-shadow:
      inset 0 0 0 1.5px var(--color-primary),
      0 0 0 3px color-mix(in srgb, var(--color-primary) 16%, transparent);
    background-color: var(--color-primary-light-9);
  }

  .json-textarea-input__textarea :deep(.el-textarea__inner) {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.55;
  }

  .json-textarea-input__bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 6px 2px 0;
    margin-top: 2px;
    flex-wrap: wrap;
  }

  .json-textarea-input__left,
  .json-textarea-input__right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12px;
  }

  .json-textarea-input__right {
    flex: 1 1 auto;
    justify-content: flex-end;
  }

  .json-textarea-input__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding-left: 8px;
    border-left: 1px solid var(--color-border-light);
  }

  .json-textarea-input__actions :deep(.el-button + .el-button) {
    margin-left: 0;
  }

  .json-textarea-input__file {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-success-text);
    font-family: var(--font-mono);
  }
  .json-textarea-input__size {
    color: var(--color-text-tertiary);
  }
  .json-textarea-input__tip {
    color: var(--color-text-tertiary);
  }

  .json-textarea-input__parse-err {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    line-height: 1.4;
    overflow-wrap: anywhere;
    color: var(--color-danger-text);
  }
  .json-textarea-input__parse-ok {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-success-text);
  }
  @media (prefers-reduced-motion: reduce) {
    .json-textarea-input {
      transition: none;
    }
  }
</style>
