<template>
  <el-dialog
    v-model="visible"
    :append-to-body="true"
    :title="title"
    :width="dialogWidth"
    class="form-dialog"
    :close-on-click-modal="!saving"
    :close-on-press-escape="!saving"
    :show-close="!saving"
    :before-close="handleBeforeClose"
    @opened="onOpened"
    @closed="onClosed"
  >
    <p v-if="description" class="dialog-help">{{ description }}</p>

    <div class="form-dialog__body-guard" @input.capture="markDirty" @change.capture="markDirty">
      <slot />
    </div>

    <template v-if="!hideFooter" #footer>
      <slot name="footer">
        <div class="form-dialog__footer-extra">
          <slot name="footer-extra" />
        </div>
        <template v-if="readonly">
          <el-button @click="cancel">{{ t('common.close') }}</el-button>
        </template>
        <template v-else>
          <el-button :disabled="saving" @click="cancel">
            {{ cancelText || t('common.cancel') }}
          </el-button>
          <el-button
            type="primary"
            data-shortcut-submit
            :loading="saving"
            :disabled="submitDisabled"
            :native-type="submitForm ? 'submit' : 'button'"
            :form="submitForm || undefined"
            @click="!submitForm && submit()"
          >
            {{ submitText || t('common.save') }}
          </el-button>
        </template>
      </slot>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { ElMessageBox } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { focusFirstEditableOverlayInput } from '@/composables/useKeyboardShortcuts'

  /**
   * 居中短表单弹窗壳：与 FormDrawer 保持对称 API，承载短而独立、无需对照列表的表单操作。
   * 统一标题说明、宽度档位、底部按钮顺序及“保存中不可关闭、不可重复提交”约束。
   */
  type DialogSize = 'sm' | 'md' | 'lg' | 'xl'

  const SIZE_WIDTH: Record<DialogSize, string> = {
    sm: 'var(--dialog-w-sm)',
    md: 'var(--dialog-w-md)',
    lg: 'var(--dialog-w-lg)',
    xl: 'var(--dialog-w-xl)',
  }

  const visible = defineModel<boolean>('visible', { required: true })

  const props = withDefaults(
    defineProps<{
      title: string
      /** 标题下的一句说明，告诉用户这个表单会产生什么效果 */
      description?: string
      size?: DialogSize
      saving?: boolean
      readonly?: boolean
      hideFooter?: boolean
      submitText?: string
      cancelText?: string
      submitDisabled?: boolean
      /** 关联原生表单 id 时，主按钮走表单 submit（支持回车提交） */
      submitForm?: string
      /** 是否存在未保存修改（不传时自动侦测浮层内输入变化，传 false 可显式关闭拦截） */
      dirty?: boolean
      /** 页面需要在关闭前做额外判断时传入；返回 false 阻止关闭 */
      beforeClose?: () => boolean | Promise<boolean>
    }>(),
    {
      size: 'sm',
      description: undefined,
      submitText: undefined,
      cancelText: undefined,
      submitForm: undefined,
      dirty: undefined,
    },
  )

  const emit = defineEmits<{ submit: []; cancel: []; opened: []; closed: [] }>()
  const { t } = useI18n()

  const dialogWidth = computed(() => SIZE_WIDTH[props.size])
  const autoDirty = ref(false)
  let previouslyFocusedEl: HTMLElement | null = null
  const isDirty = computed(() => {
    if (props.readonly || props.saving) return false
    return props.dirty !== undefined ? props.dirty : autoDirty.value
  })

  function markDirty() {
    if (!props.readonly && !props.saving) autoDirty.value = true
  }

  async function confirmDiscardIfDirty(): Promise<boolean> {
    if (!isDirty.value) return true
    try {
      await ElMessageBox.confirm(
        t('common.unsavedChangesMessage'),
        t('common.unsavedChangesTitle'),
        {
          confirmButtonText: t('common.discardChanges'),
          cancelButtonText: t('common.cancel'),
          type: 'warning',
        },
      )
      autoDirty.value = false
      return true
    } catch {
      return false
    }
  }

  async function canClose(): Promise<boolean> {
    if (props.saving) return false
    if (!(await confirmDiscardIfDirty())) return false
    return props.beforeClose ? (await props.beforeClose()) !== false : true
  }

  async function handleBeforeClose(done: () => void) {
    if (await canClose()) done()
  }

  async function cancel() {
    if (!(await canClose())) return
    visible.value = false
    emit('cancel')
  }

  function submit() {
    if (props.saving || props.submitDisabled || props.readonly) return
    emit('submit')
  }

  function onOpened() {
    autoDirty.value = false
    const active = document.activeElement
    if (active instanceof HTMLElement && !active.closest('.el-dialog.form-dialog')) {
      previouslyFocusedEl = active
    }
    if (!props.readonly) {
      focusFirstEditableOverlayInput('.el-dialog.form-dialog')
    }
    emit('opened')
  }

  function onClosed() {
    autoDirty.value = false
    if (previouslyFocusedEl?.isConnected) {
      previouslyFocusedEl.focus()
    }
    previouslyFocusedEl = null
    emit('closed')
  }

  defineExpose({ submit })
</script>

<style scoped>
  .form-dialog__footer-extra {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-sm);
    min-width: 0;
  }

  .form-dialog__footer-extra:empty {
    display: none;
  }
</style>
