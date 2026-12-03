<template>
  <!-- ElConfigProvider 把 :locale 透传给所有 Element Plus 声明式组件
       (Pagination / DatePicker / Dialog 等内置文案);imperative API
       (ElMessageBox / ElMessage)由 main.ts use(ElementPlus, { locale }) 提供。 -->
  <!-- message duration 2200ms = 设计 #states Toast 规范 -->
  <ElConfigProvider
    :locale="elementLocale"
    :message="messageConfig"
  >
    <RouteProgressBar />
    <RouterView />
  </ElConfigProvider>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElConfigProvider } from 'element-plus'
  import RouteProgressBar from '@/components/common/RouteProgressBar.vue'
  import { useResponsive } from '@/composables/useResponsive'
  import { resolveElementPlusLocale } from '@/locales/elementPlus'
  import type { Locale } from '@/constants/locale'

  const { locale } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const elementLocale = computed(() => resolveElementPlusLocale(locale.value as Locale))
  // 移动端底部有固定 TabBar，Toast 统一浮在顶部安全区下方，避免遮挡底部导航
  const messageConfig = computed(() =>
    isMobile.value
      ? { duration: 2400, placement: 'top' as const, offset: 14 }
      : { duration: 2200, placement: 'bottom' as const, offset: 36 },
  )
</script>
