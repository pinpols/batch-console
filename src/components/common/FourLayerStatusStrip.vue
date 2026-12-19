<template>
  <section class="four-layer-strip" :aria-label="t('fourLayer.stripAria')">
    <div
      v-for="dim in dimensions"
      :key="dim.key"
      class="four-layer-strip__item"
      :class="`four-layer-strip__item--${dim.tone}`"
    >
      <span class="four-layer-strip__label">{{ t(dim.labelKey) }}</span>
      <div class="four-layer-strip__value-row">
        <el-tag size="small" :type="tagType(dim.tone)" effect="light">
          {{ t(dim.statusTextKey) }}
        </el-tag>
        <el-tooltip v-if="dim.hintKey" :content="t(dim.hintKey)" placement="top" :trigger-keys="[]">
          <button type="button" class="four-layer-strip__hint-btn" :aria-label="t(dim.hintKey)">
            <Info :size="13" aria-hidden="true" />
          </button>
        </el-tooltip>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Info } from '@lucide/vue'
  import {
    buildFourLayerStatuses,
    type FourLayerStatusInput,
    type FourLayerTone,
  } from '@/utils/fourLayerStatus'

  const props = defineProps<{
    status: FourLayerStatusInput
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const dimensions = computed(() => buildFourLayerStatuses(props.status))

  function tagType(tone: FourLayerTone): 'success' | 'warning' | 'danger' | 'primary' | 'info' {
    if (tone === 'info') return 'primary'
    if (tone === 'muted') return 'info'
    return tone
  }
</script>

<style scoped>
  .four-layer-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 12px;
  }

  .four-layer-strip__item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    min-width: 0;
  }

  .four-layer-strip__item--warning {
    border-color: color-mix(in srgb, var(--color-warning) 42%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 5%, var(--color-bg-card));
  }

  .four-layer-strip__item--danger {
    border-color: color-mix(in srgb, var(--color-danger) 42%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 5%, var(--color-bg-card));
  }

  .four-layer-strip__label {
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.3;
  }

  .four-layer-strip__value-row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .four-layer-strip__hint-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }

  .four-layer-strip__hint-btn:hover {
    color: var(--color-text-primary);
    background: var(--el-fill-color-light);
  }

  .four-layer-strip__hint-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  @media (max-width: 900px) {
    .four-layer-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
