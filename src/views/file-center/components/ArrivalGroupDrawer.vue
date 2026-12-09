<template>
  <DetailDrawer
    v-model:visible="visible"
    :title="t('fileList.arrivalGroupsAction')"
    size="min(1080px, 92vw)"
    destroy-on-close
  >
    <ArrivalGroupList v-if="visible" embedded @changed="emit('changed')" />
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
  import ArrivalGroupList from '../ArrivalGroupList.vue'

  const visible = defineModel<boolean>('visible', { required: true })
  const emit = defineEmits<{ changed: [] }>()
  const { t } = useI18n({ useScope: 'global' })

  // 路由切换时自动收起到达组治理抽屉，避免切页后抽屉残留覆盖目标视图
  useDrawerAutoClose(visible)
</script>
