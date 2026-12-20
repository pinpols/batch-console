<template>
  <DetailDrawer
    :visible="visible"
    :title="t('aiChat.auditDetailTitle')"
    size="min(44rem, 92vw)"
    @update:visible="(v) => emit('update:visible', v)"
  >
    <template v-if="audit">
      <div class="audit-detail__identity">
        <StatusTag :value="String(audit.promptDecision ?? '')" category="aiPromptDecision" />
        <StatusTag
          v-if="audit.promptCategory"
          :value="String(audit.promptCategory)"
          category="aiPromptCategory"
        />
        <span v-if="audit.modelName" class="audit-detail__model">
          <CopyableText :text="String(audit.modelName)" />
        </span>
      </div>

      <el-descriptions :column="1" border size="small" class="audit-detail__meta">
        <el-descriptions-item :label="t('aiChat.colTime')">
          <DatetimeText :value="audit.createdAt" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colOperator')">
          {{ audit.operatorId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colSession')">
          <CopyableText v-if="audit.sessionId" :text="audit.sessionId" />
          <span v-else class="audit-detail__empty">—</span>
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colRequestId')">
          <CopyableText v-if="audit.requestId" :text="audit.requestId" />
          <span v-else class="audit-detail__empty">—</span>
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colTrace')">
          <CopyableText v-if="audit.traceId" :text="audit.traceId" />
          <span v-else class="audit-detail__empty">—</span>
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.auditUsage')">
          <span class="audit-detail__usage">{{ usageText }}</span>
        </el-descriptions-item>
      </el-descriptions>

      <section v-if="showRefusalSection" class="audit-detail__section">
        <h3 class="audit-detail__section-title">{{ t('aiChat.colRejectReason') }}</h3>
        <div class="audit-detail__box audit-detail__box--warning">
          {{ audit.refusalReason || t('common.etaUnknown') }}
        </div>
      </section>

      <section class="audit-detail__section">
        <h3 class="audit-detail__section-title">{{ t('aiChat.colPromptPreview') }}</h3>
        <pre v-if="audit.promptPreview" class="audit-detail__pre">{{ audit.promptPreview }}</pre>
        <div v-else class="audit-detail__placeholder">
          {{ t('aiChat.auditPreviewDisabledHint') }}
        </div>
      </section>

      <section class="audit-detail__section">
        <h3 class="audit-detail__section-title">{{ t('aiChat.colAnswerPreview') }}</h3>
        <pre v-if="audit.responsePreview" class="audit-detail__pre">{{
          audit.responsePreview
        }}</pre>
        <div v-else class="audit-detail__placeholder">
          {{ t('aiChat.auditPreviewDisabledHint') }}
        </div>
      </section>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import type { AiAuditLogResponse } from '@/types/console-api'

  const props = defineProps<{
    visible: boolean
    audit: AiAuditLogResponse | null
    usageText: string
  }>()

  const emit = defineEmits<{ 'update:visible': [value: boolean] }>()
  const { t } = useI18n({ useScope: 'global' })

  const showRefusalSection = computed(() => {
    const item = props.audit
    if (!item) return false
    return Boolean(item.refusalReason) || item.promptDecision !== 'APPROVED'
  })
</script>

<style scoped>
  .audit-detail__identity {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
  }

  .audit-detail__model {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 2px 8px;
    border-radius: var(--radius-button);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .audit-detail__meta :deep(.el-descriptions__label) {
    width: 108px;
    color: var(--color-text-secondary);
    font-weight: 500;
  }

  .audit-detail__usage {
    font-variant-numeric: tabular-nums;
  }

  .audit-detail__empty {
    color: var(--color-text-tertiary);
  }

  .audit-detail__section {
    margin-top: 16px;
  }

  .audit-detail__section-title {
    margin: 0 0 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .audit-detail__box,
  .audit-detail__pre,
  .audit-detail__placeholder {
    margin: 0;
    padding: 10px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    font-size: 12.5px;
    line-height: 1.55;
  }

  .audit-detail__box--warning {
    border-color: color-mix(in srgb, var(--color-warning) 35%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 6%, var(--surface-recessed));
    color: var(--color-text-primary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .audit-detail__pre {
    max-height: 240px;
    overflow: auto;
    font-family: var(--font-mono);
    color: var(--color-text-primary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .audit-detail__placeholder {
    color: var(--color-text-tertiary);
    font-size: 12px;
  }
</style>
