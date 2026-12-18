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
    @opened="emit('opened')"
    @closed="emit('closed')"
  >
    <p v-if="description" class="dialog-help">{{ description }}</p>

    <slot />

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
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'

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
      /** 页面需要在关闭前做额外判断时传入；返回 false 阻止关闭 */
      beforeClose?: () => boolean | Promise<boolean>
    }>(),
    {
      size: 'sm',
      description: undefined,
      submitText: undefined,
      cancelText: undefined,
      submitForm: undefined,
    },
  )

  const emit = defineEmits<{ submit: []; cancel: []; opened: []; closed: [] }>()
  const { t } = useI18n()

  const dialogWidth = computed(() => SIZE_WIDTH[props.size])

  async function canClose(): Promise<boolean> {
    if (props.saving) return false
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
