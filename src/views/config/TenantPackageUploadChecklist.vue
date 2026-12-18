<template>
  <div class="upload-zone__checklist">
    <div class="upload-zone__checklist-title">
      {{ t('tenantPackageImportWizard.uploadChecklistTitle') }}
    </div>
    <div class="upload-zone__checklist-items">
      <div v-for="item in uploadChecklist" :key="item.titleKey" class="upload-zone__check-item">
        <span class="upload-zone__check-icon" :class="item.tone" aria-hidden="true">
          <component :is="item.icon" :size="14" />
        </span>
        <div class="upload-zone__check-copy">
          <strong>{{ t(item.titleKey) }}</strong>
          <span>{{ t(item.descKey) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { FileCheck2, ShieldCheck, Wrench } from '@lucide/vue'

  const { t } = useI18n({ useScope: 'global' })
  const uploadChecklist = [
    {
      icon: ShieldCheck,
      tone: 'is-success',
      titleKey: 'tenantPackageImportWizard.uploadCheckIncrementalTitle',
      descKey: 'tenantPackageImportWizard.uploadCheckIncrementalDesc',
    },
    {
      icon: FileCheck2,
      tone: 'is-info',
      titleKey: 'tenantPackageImportWizard.uploadCheckPreviewTitle',
      descKey: 'tenantPackageImportWizard.uploadCheckPreviewDesc',
    },
    {
      icon: Wrench,
      tone: 'is-warning',
      titleKey: 'tenantPackageImportWizard.uploadCheckFixTitle',
      descKey: 'tenantPackageImportWizard.uploadCheckFixDesc',
    },
  ] as const
</script>

<style scoped>
  .upload-zone__checklist {
    margin-top: 8px;
    padding: 7px 10px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .upload-zone__checklist-title {
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--color-text-secondary);
    line-height: 1.25;
  }

  .upload-zone__checklist-items {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .upload-zone__check-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
    padding: 6px 9px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 85%, transparent);
    background: color-mix(in srgb, var(--color-bg-card) 72%, transparent);
  }

  .upload-zone__check-icon {
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    display: inline-grid;
    place-items: center;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    color: var(--color-text-secondary);
  }

  .upload-zone__check-icon.is-success {
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-success) 24%, transparent);
    color: var(--color-success-text);
  }

  .upload-zone__check-icon.is-info {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
    color: var(--color-primary-text);
  }

  .upload-zone__check-icon.is-warning {
    background: color-mix(in srgb, var(--color-warning) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-warning) 26%, transparent);
    color: var(--color-warning-text);
  }

  .upload-zone__check-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .upload-zone__check-copy strong {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
  }

  .upload-zone__check-copy span {
    font-size: 11.5px;
    line-height: 1.38;
    color: var(--color-text-secondary);
  }

  @media (max-width: 960px) {
    .upload-zone__checklist-items {
      grid-template-columns: 1fr;
      gap: 10px;
    }
  }
</style>
