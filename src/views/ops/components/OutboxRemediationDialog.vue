<template>
  <el-dialog
    v-model="visible"
    :title="t('opsDiagnostic.cardRemediation')"
    width="500px"
    align-center
  >
    <div class="diag-dialog-body diag-card--danger">
      <p class="diag-dialog-desc">{{ t('opsDiagnostic.descRemediation') }}</p>
      <div class="diag-card__hint">
        <el-icon><InfoFilled /></el-icon>
        <span>{{ t('opsDiagnostic.remediationPrereq') }}</span>
      </div>
      <footer class="diag-card__action diag-card__action--dual button-row--gap">
        <el-button type="primary" size="small" @click="emit('open-outbox')">
          {{ t('opsDiagnostic.btnGoOutbox') }} →
        </el-button>
        <el-tooltip
          :content="cleanupDisableReason || t('opsDiagnostic.cleanupTip')"
          placement="top"
          :trigger-keys="[]"
        >
          <span class="diag-card__btn-wrap">
            <el-button
              type="warning"
              plain
              size="small"
              :icon="Delete"
              :loading="cleaning"
              :disabled="!!cleanupDisableReason || writesFrozen"
              v-track-click="t('opsDiagnostic.trackCleanup')"
              @click="emit('cleanup')"
            >
              {{ t('opsDiagnostic.btnCleanup') }}
            </el-button>
          </span>
        </el-tooltip>
        <el-tooltip
          :content="republishDisableReason || t('opsDiagnostic.republishTip')"
          placement="top"
          :trigger-keys="[]"
        >
          <span class="diag-card__btn-wrap">
            <el-button
              type="primary"
              plain
              size="small"
              :icon="Promotion"
              :loading="republishing"
              :disabled="!!republishDisableReason || writesFrozen"
              v-track-click="t('opsDiagnostic.trackRepublish')"
              @click="emit('republish')"
            >
              {{ t('opsDiagnostic.btnRepublish') }}
            </el-button>
          </span>
        </el-tooltip>
      </footer>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Info as InfoFilled, Send as Promotion, Trash2 as Delete } from '@lucide/vue'

  defineProps<{
    cleanupDisableReason: string
    republishDisableReason: string
    writesFrozen: boolean
    cleaning: boolean
    republishing: boolean
  }>()

  const emit = defineEmits<{
    cleanup: []
    republish: []
    'open-outbox': []
  }>()

  const visible = defineModel<boolean>({ required: true })
  const { t } = useI18n({ useScope: 'global' })
</script>
