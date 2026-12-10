<template>
  <div class="code-name-builder">
    <div class="cnb-row">
      <el-select
        v-model="domain"
        class="cnb-domain"
        @change="domainTouched = true"
        :aria-label="t('codeNameBuilder.domainLabel')"
        :placeholder="t('codeNameBuilder.domainLabel')"
      >
        <el-option v-for="d in DOMAINS" :key="d" :label="d" :value="d" />
      </el-select>
      <span class="cnb-sep">_</span>
      <el-input
        v-model="biz"
        class="cnb-biz"
        :aria-label="t('codeNameBuilder.bizLabel')"
        :placeholder="t('codeNameBuilder.bizPlaceholder')"
        maxlength="30"
        show-word-limit
        @input="onBizInput"
      />
      <span class="cnb-sep">_</span>
      <el-input
        v-model="version"
        class="cnb-version"
        :aria-label="t('codeNameBuilder.versionLabel')"
        :placeholder="t('codeNameBuilder.versionPlaceholder')"
        maxlength="6"
      />
    </div>
    <div class="cnb-meta">
      <div class="cnb-preview" :class="{ 'cnb-preview--err': !ok && biz }">
        <span class="cnb-preview__label">{{ t('codeNameBuilder.previewLabel') }}:</span>
        <code>{{ finalCode || '—' }}</code>
        <span v-if="!ok && biz" class="cnb-preview__err" role="alert">{{ errMsg }}</span>
      </div>
      <div v-if="similar.length > 0" class="cnb-similar">
        <span>{{ t('codeNameBuilder.existingPrefix', { list: similarCodeSummary }) }}</span>
      </div>
      <div v-else class="cnb-hint">{{ t('codeNameBuilder.bizHint') }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 资源 code 命名向导(jobCode / workflowCode / templateCode / channelCode 通用)。
   *
   * 3 段:DOMAIN 下拉(Worker 执行类型) + 业务名 input(自动转大写 + 非法字符转 _) + 可选版本。
   * 实时拼接为 `{DOMAIN}_{BIZ}[_v{N}]`,emit 给父组件。可选 existingCodes 显示同前缀已有,
   * 帮助避免重名 / 跟现有命名风格保持一致。
   */
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'

  const { t } = useI18n({ useScope: 'global' })

  const DOMAINS = ['IMPORT', 'EXPORT', 'PROCESS', 'DISPATCH', 'ATOMIC']
  const BIZ_RE = /^[A-Z][A-Z0-9_]{2,29}$/

  const props = withDefaults(
    defineProps<{
      modelValue: string
      defaultDomain?: string
      /** 同业务域已存在的 code 列表(autocomplete 用) */
      existingCodes?: string[]
    }>(),
    { defaultDomain: 'IMPORT', existingCodes: () => [] },
  )

  const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

  const domain = ref(props.defaultDomain ?? 'IMPORT')
  /** 用户手动选过前缀后，不再随 defaultDomain（作业类型）变化覆盖 */
  const domainTouched = ref(false)
  watch(
    () => props.defaultDomain,
    (next) => {
      if (next && !domainTouched.value && DOMAINS.includes(next)) domain.value = next
    },
  )
  const biz = ref('')
  const version = ref('')

  function onBizInput(v: string) {
    const uppercaseBizText = v.toUpperCase()
    const normalizedBizCode = uppercaseBizText.replace(/[^A-Z0-9_]/g, '_')
    biz.value = normalizedBizCode
  }

  const versionSuffix = computed(() => {
    if (!version.value.trim()) return ''
    const versionNumberText = version.value.replace(/^v/i, '')
    if (!/^\d+$/.test(versionNumberText)) return ''
    return `_v${versionNumberText}`
  })

  const finalCode = computed(() => {
    if (!biz.value) return ''
    return `${domain.value}_${biz.value}${versionSuffix.value}`
  })

  // 反解 modelValue:DOMAIN_BIZ[_vN]。
  // 必须声明在 finalCode 之后:immediate watch 同步执行,若在其前会因 TDZ
  // (Cannot access 'finalCode' before initialization)在 modelValue 非空时整组件崩溃。
  watch(
    () => props.modelValue,
    (v) => {
      if (!v || v === finalCode.value) return
      const m = /^([A-Z]+)_([A-Z][A-Z0-9_]*?)(?:_v(\d+))?$/.exec(v)
      if (m && DOMAINS.includes(m[1])) {
        domain.value = m[1]
        biz.value = m[2]
        version.value = m[3] ? `v${m[3]}` : ''
      } else {
        biz.value = v
      }
    },
    { immediate: true },
  )

  const validation = computed(() => {
    if (!biz.value) return { ok: false, errMsg: '' }
    if (biz.value.length < 3 || biz.value.length > 30) {
      return { ok: false, errMsg: t('codeNameBuilder.errBizLength') }
    }
    if (!BIZ_RE.test(biz.value)) {
      return { ok: false, errMsg: t('codeNameBuilder.errBizFormat') }
    }
    return { ok: true, errMsg: '' }
  })

  const ok = computed(() => validation.value.ok)
  const errMsg = computed(() => validation.value.errMsg)

  const similar = computed(() => {
    if (!props.existingCodes?.length) return []
    const prefix = `${domain.value}_`
    return props.existingCodes.filter((c) => c.startsWith(prefix) && c !== finalCode.value)
  })
  const similarCodeSummary = computed(() => similar.value.slice(0, 3).join(' / '))

  watch(finalCode, (v) => emit('update:modelValue', v))
</script>

<style scoped>
  .code-name-builder {
    width: 100%;
    min-width: 0;
    container-type: inline-size;
    container-name: code-name-builder;
  }
  .cnb-row {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    min-width: 0;
  }
  /* 覆盖弹窗/抽屉表单全局 .el-select/.el-input { width: 100% }，防止三段拼接把右侧控件顶出弹窗产生横向滚动条 */
  .cnb-row :deep(.cnb-domain.el-select) {
    flex: 0 0 152px;
    width: 152px !important;
  }
  .cnb-row :deep(.cnb-biz.el-input) {
    flex: 1 1 0;
    width: auto !important;
    min-width: 0;
  }
  .cnb-row :deep(.cnb-version.el-input) {
    flex: 0 0 96px;
    width: 96px !important;
  }
  .cnb-sep {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    font-weight: 600;
    user-select: none;
  }

  @container code-name-builder (max-width: 440px) {
    .cnb-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-sm);
    }

    .cnb-row :deep(.cnb-domain.el-select),
    .cnb-row :deep(.cnb-biz.el-input),
    .cnb-row :deep(.cnb-version.el-input) {
      width: 100% !important;
    }

    .cnb-row :deep(.cnb-version.el-input) {
      grid-column: 1 / -1;
    }

    .cnb-sep {
      display: none;
    }
  }
  .cnb-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
    margin-top: 6px;
  }
  .cnb-preview {
    font-size: var(--font-size-xs);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .cnb-preview__label {
    color: var(--color-text-tertiary);
  }
  .cnb-preview code {
    font-family: var(--font-mono);
    color: var(--color-primary-text);
    font-weight: 600;
  }
  .cnb-preview--err code {
    color: var(--color-danger-text);
  }
  .cnb-preview__err {
    color: var(--color-danger-text);
  }
  .cnb-hint,
  .cnb-similar {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }
</style>
