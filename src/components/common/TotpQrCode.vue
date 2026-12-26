<template>
  <div class="totp-qr-frame" role="img" :aria-label="label">
    <svg
      v-if="qrModel"
      class="totp-qr-frame__svg"
      :viewBox="`0 0 ${qrModel.viewBoxSize} ${qrModel.viewBoxSize}`"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      <path :d="qrModel.pathData" fill="currentColor" />
    </svg>
    <div v-else class="totp-qr-frame__fallback" role="note">
      {{ t('myAccount.totpQrFallback') }}
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { encodeQrSvg } from '@/utils/qrSvg'

  const props = defineProps<{
    uri: string
    label: string
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const qrModel = computed(() => {
    if (!props.uri) return null
    try {
      return encodeQrSvg(props.uri)
    } catch {
      return null
    }
  })
</script>

<style scoped>
  /* 二维码在深浅色主题下均固定白底黑码高对比，确保手机摄像头与系统密码管理器秒扫 */
  .totp-qr-frame {
    display: inline-grid;
    place-items: center;
    padding: 8px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: white;
    color: black;
    box-shadow: var(--shadow-sm);
  }

  .totp-qr-frame__svg {
    display: block;
    width: 156px;
    height: 156px;
  }

  .totp-qr-frame__fallback {
    width: 156px;
    min-height: 156px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 12px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }
</style>
