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
      tone: '',
      titleKey: 'tenantPackageImportWizard.uploadCheckFixTitle',
      descKey: 'tenantPackageImportWizard.uploadCheckFixDesc',
    },
  ] as const
</script>
