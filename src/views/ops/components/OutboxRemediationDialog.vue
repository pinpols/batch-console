<template>
  <el-dialog
    v-model="visible"
    :title="t('opsDiagnostic.cardRemediation')"
    width="540px"
    align-center
  >
    <div class="diag-dialog-body diag-card--danger">
      <p class="diag-dialog-desc">{{ t('opsDiagnostic.descRemediation') }}</p>
      <div class="diag-card__hint">
        <el-icon><InfoFilled /></el-icon>
        <span>{{ t('opsDiagnostic.remediationPrereq') }}</span>
      </div>
      <div v-if="republishCandidateCount !== null" class="diag-card__hint">
        <span>{{
          t('opsDiagnostic.republishCandidateSummary', { count: republishCandidateCount })
        }}</span>
      </div>
      <footer class="diag-card__action diag-card__action--dual button-row--gap">
        <el-button type="primary" size="small" @click="emit('open-outbox')">
          {{ t('opsDiagnostic.btnGoOutbox') }} →
        </el-button>
        <el-button plain size="small" @click="emit('open-outbox-no-retry')">
          {{ t('opsDiagnostic.btnGoOutboxNoRetry') }} →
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
      </footer>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Info as InfoFilled, Trash2 as Delete } from '@lucide/vue'

  withDefaults(
    defineProps<{
      cleanupDisableReason: string
      republishCandidateCount?: number | null
      writesFrozen: boolean
      cleaning: boolean
    }>(),
    { republishCandidateCount: null },
  )

  const emit = defineEmits<{
    cleanup: []
    'open-outbox': []
    'open-outbox-no-retry': []
  }>()

  const visible = defineModel<boolean>({ required: true })
  const { t } = useI18n({ useScope: 'global' })
</script>
