<template>
  <el-button
    :type="copied ? 'success' : type"
    :plain="plain"
    :size="size"
    :icon="copied ? Check : Copy"
    :disabled="disabled || !text"
    class="copy-btn"
    :class="{ 'is-copied': copied }"
    @click="handleCopy"
  >
    {{ copied ? t('common.copied') : label || t('common.copy') }}
  </el-button>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, Copy } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'

  const props = withDefaults(
    defineProps<{
      text: string
      label?: string
      type?: 'primary' | 'default' | 'info'
      plain?: boolean
      size?: 'small' | 'default'
      disabled?: boolean
    }>(),
    {
      label: '',
      type: 'primary',
      plain: true,
      size: 'small',
      disabled: false,
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const copied = ref(false)
  let resetTimer: ReturnType<typeof setTimeout> | null = null

  async function handleCopy() {
    if (!props.text) return
    await copyText(props.text)
    copied.value = true
    if (resetTimer !== null) clearTimeout(resetTimer)
    resetTimer = setTimeout(() => {
      copied.value = false
      resetTimer = null
    }, 1500)
  }

  onBeforeUnmount(() => {
    if (resetTimer !== null) clearTimeout(resetTimer)
  })
</script>
