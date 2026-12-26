<template>
  <div class="strong-password-root">
    <div
      class="strong-password-input"
      :class="{ 'strong-password-input--actions-outside': actionsOutside }"
      data-native-contextmenu
    >
      <el-input
        v-model="model"
        type="password"
        show-password
        :placeholder="placeholder || t('common.passwordHint')"
        :maxlength="maxlength"
        @input="onChange"
      >
        <template v-if="!actionsOutside" #suffix>
          <span class="pwd-inline-actions">
            <el-tooltip :content="t('common.passwordGenerate')" :trigger-keys="[]" placement="top">
              <button
                type="button"
                class="pwd-inline-btn"
                :aria-label="t('common.passwordGenerate')"
                @click.stop="onGenerate"
              >
                <MagicStick :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
            <el-tooltip :content="t('common.passwordCopy')" :trigger-keys="[]" placement="top">
              <button
                type="button"
                class="pwd-inline-btn"
                :disabled="!model"
                :aria-label="t('common.passwordCopy')"
                @click.stop="onCopy"
              >
                <DocumentCopy :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </span>
        </template>
      </el-input>
      <div v-if="actionsOutside" class="pwd-actions">
        <el-tooltip :content="t('common.passwordGenerate')" :trigger-keys="[]" placement="top">
          <el-button
            circle
            :icon="MagicStick"
            :aria-label="t('common.passwordGenerate')"
            @click="onGenerate"
          />
        </el-tooltip>
        <el-tooltip :content="t('common.passwordCopy')" :trigger-keys="[]" placement="top">
          <el-button
            circle
            :icon="DocumentCopy"
            :disabled="!model"
            :aria-label="t('common.passwordCopy')"
            @click="onCopy"
          />
        </el-tooltip>
      </div>
    </div>
    <div v-if="model && showStrength" class="pwd-meta">
      <div
        class="pwd-strength"
        :class="`pwd-strength--${strength.level}`"
        role="progressbar"
        :aria-valuenow="strength.score"
        aria-valuemin="0"
        aria-valuemax="4"
        :aria-valuetext="t(`common.pwdStrength.${strength.level}`)"
      >
        <span class="pwd-strength__bar" :style="{ transform: `scaleX(${strength.score / 4})` }" />
      </div>
      <span class="pwd-strength__label" aria-live="polite">{{
        t(`common.pwdStrength.${strength.level}`)
      }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 强密码输入框 — 整合「输入 + 🎲 一键生成 + 📋 复制 + 强度指示」4 件套。
   *
   * 替代 4 处散落实现:UserAccountList create / reset / TenantFormDialog adminPassword /
   * TenantBatchCreateDialog adminPassword。改一处样式 / 长度 / 强度规则,4 处同步。
   *
   * 生成规则:`generatePassword(length)`(已有 utils),16 字符,大小写 + 数字 + 特殊。
   * 复制成功 toast。
   * 强度:基于字符集的简易打分(weak/fair/good/strong),不依赖外部库。
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { copyText } from '@/utils/clipboard'
  import { ElMessage } from 'element-plus'
  import { Sparkles as MagicStick, Copy as DocumentCopy } from '@lucide/vue'
  import { generatePassword } from '@/utils/passwordGenerator'

  const { t } = useI18n({ useScope: 'global' })

  const props = withDefaults(
    defineProps<{
      modelValue: string
      placeholder?: string
      /** 生成时长度,默认 16 */
      length?: number
      maxlength?: number
      /** 是否显示强度指示条,默认 true */
      showStrength?: boolean
      /** 将生成/复制按钮放在输入框外侧,适用于需要与相邻输入框等宽的表单 */
      actionsOutside?: boolean
    }>(),
    { placeholder: '', length: 16, maxlength: 256, showStrength: true, actionsOutside: false },
  )

  const emit = defineEmits<{
    (e: 'update:modelValue', v: string): void
    (e: 'generated', v: string): void
  }>()

  const model = computed({
    get: () => props.modelValue,
    set: (v: string) => emit('update:modelValue', v),
  })

  function onChange(v: string) {
    emit('update:modelValue', v)
  }

  function onGenerate() {
    const pw = generatePassword(props.length)
    emit('update:modelValue', pw)
    emit('generated', pw)
    ElMessage.success(t('common.passwordGeneratedToast'))
  }

  async function onCopy() {
    if (!props.modelValue) return
    const ok = await copyText(props.modelValue)
    if (ok) ElMessage.success(t('common.passwordCopiedToast'))
    else ElMessage.warning(t('common.passwordCopyFailed'))
  }

  // 简易强度评估:字符集广度 + 长度。0-4 分,对应 weak/fair/good/strong/strong。
  const strength = computed(() => {
    const pw = props.modelValue
    if (!pw) return { score: 0, level: 'weak' as const }
    let s = 0
    if (pw.length >= 8) s++
    if (pw.length >= 12) s++
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
    if (/[0-9]/.test(pw)) s++
    if (/[^A-Za-z0-9]/.test(pw)) s++
    const score = Math.min(s, 4)
    const level =
      score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : ('strong' as const)
    return { score, level }
  })
</script>

<style scoped>
  .strong-password-root {
    width: 100%;
    min-width: 0;
  }

  .strong-password-input {
    display: flex;
    width: 100%;
  }

  /* 输入框内嵌右侧操作图标：与相邻普通密码框保持 100% 一致的圆角、边框与聚焦阴影 */
  .pwd-inline-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-right: 2px;
  }

  .pwd-inline-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .pwd-inline-btn:hover:not(:disabled) {
    background: var(--color-bg-hover);
    color: var(--color-primary-text);
  }

  .pwd-inline-btn:disabled {
    opacity: 0.38;
    cursor: not-allowed;
  }

  .strong-password-input--actions-outside {
    width: 100%;
    max-width: 100%;
    align-items: center;
    gap: var(--control-inline-gap);
  }

  .strong-password-input--actions-outside :deep(.el-input) {
    flex: 1 1 0;
    width: 0;
    min-width: 0;
  }

  .pwd-actions {
    display: flex;
    flex: 0 0 auto;
    gap: var(--control-inline-gap);
  }

  .pwd-actions :deep(.el-button) {
    flex: 0 0 var(--control-height-lg);
    min-width: var(--control-height-lg);
    width: var(--control-height-lg);
    height: var(--control-height-lg);
    min-height: var(--control-height-lg);
    margin: 0;
    padding: 0;
  }

  @media (max-width: 1360px) {
    .strong-password-input--actions-outside {
      width: 100%;
      flex-wrap: wrap;
    }

    .strong-password-input--actions-outside :deep(.el-input) {
      flex-basis: 100%;
    }

    .strong-password-input--actions-outside .pwd-actions {
      width: 100%;
    }
  }

  .pwd-meta {
    margin-top: 4px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .pwd-strength {
    flex: 1;
    height: 4px;
    background: var(--surface-recessed);
    border-radius: 2px;
    overflow: hidden;
  }
  .pwd-strength__bar {
    display: block;
    width: 100%;
    height: 100%;
    transform-origin: left center;
    transition:
      transform var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }
  .pwd-strength--weak .pwd-strength__bar {
    background: var(--el-color-danger);
  }
  .pwd-strength--fair .pwd-strength__bar {
    background: var(--el-color-warning);
  }
  .pwd-strength--good .pwd-strength__bar {
    background: var(--el-color-primary);
  }
  .pwd-strength--strong .pwd-strength__bar {
    background: var(--el-color-success);
  }
  .pwd-strength__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
    min-width: 36px;
  }
  @media (prefers-reduced-motion: reduce) {
    .pwd-strength__bar {
      transition: none;
    }
  }
</style>
