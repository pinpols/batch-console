<template>
  <!-- ElConfigProvider 把 :locale 透传给所有 Element Plus 声明式组件
       (Pagination / DatePicker / Dialog 等内置文案);imperative API
       (ElMessageBox / ElMessage)由 main.ts use(ElementPlus, { locale }) 提供。 -->
  <!-- message duration 2200ms = 设计 #states Toast 规范 -->
  <ElConfigProvider :locale="elementLocale" :message="messageConfig">
    <RouteProgressBar />
    <RouterView />
  </ElConfigProvider>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElConfigProvider } from 'element-plus'
  import RouteProgressBar from '@/components/common/RouteProgressBar.vue'
  import { usePersonalizationSync } from '@/composables/usePersonalizationSync'
  import { useResponsive } from '@/composables/useResponsive'
  import { resolveElementPlusLocale } from '@/locales/elementPlus'
  import type { Locale } from '@/constants/locale'

  usePersonalizationSync()
  const { locale } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const elementLocale = computed(() => resolveElementPlusLocale(locale.value as Locale))
  // 桌面端放顶部居中并限制最多同时 3 条，避免遮挡底部吸底分页条及右下角提交区；
  // 移动端放顶部安全区下方并限制最多 2 条，避免遮挡底部 TabBar。
  const messageConfig = computed(() =>
    isMobile.value
      ? { duration: 2400, placement: 'top' as const, offset: 14, max: 2 }
      : { duration: 2600, placement: 'top' as const, offset: 16, max: 3 },
  )
</script>
