<template>
  <el-drawer
    :append-to-body="true"
    v-model="visible"
    :title="title"
    :size="resolvedSize"
    :destroy-on-close="destroyOnClose"
    v-bind="$attrs"
    @closed="emit('closed')"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <slot v-if="$slots.default" />
    <template v-else-if="metaRows && metaRows.length">
      <div class="detail-drawer__meta">
        <div v-for="item in metaRows" :key="item.label" class="detail-drawer__meta-row">
          <span class="detail-drawer__label">{{ item.label }}</span>
          <CopyableText :text="item.value" />
        </div>
      </div>
    </template>
    <JsonPreview v-if="raw !== undefined" class="detail-drawer__raw" :data="raw" />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { resolveFluidDrawerSize } from '@/utils/fluidOverlaySize'
  import CopyableText from './CopyableText.vue'
  import JsonPreview from './JsonPreview.vue'

  defineOptions({ inheritAttrs: false })

  const visible = defineModel<boolean>('visible', { required: true })

  const props = withDefaults(
    defineProps<{
      title: string
      size?: string | number
      destroyOnClose?: boolean
      /** 顶部 label/value 元信息行;默认 slot 优先 */
      metaRows?: Array<{ label: string; value: string }>
      /** 底部原始 JSON 区(传则展示);与默认 slot 可共存 */
      raw?: unknown
    }>(),
    { size: '720px', destroyOnClose: false },
  )

  const resolvedSize = computed(() => resolveFluidDrawerSize(props.size))

  const emit = defineEmits<{ closed: [] }>()
</script>

<style scoped>
  .detail-drawer__meta {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    margin-bottom: var(--overlay-form-gap);
  }

  .detail-drawer__meta-row {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-sm) var(--overlay-pad-x);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
  }

  .detail-drawer__label {
    flex: 0 0 auto;
    min-width: 4rem;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .detail-drawer__raw {
    margin-top: var(--overlay-form-gap);
  }
</style>
