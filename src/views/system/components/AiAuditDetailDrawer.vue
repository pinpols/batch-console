<template>
  <DetailDrawer
    :visible="visible"
    :title="t('aiChat.auditDetailTitle')"
    size="min(44rem, 92vw)"
    @update:visible="(v) => emit('update:visible', v)"
  >
    <template v-if="audit">
      <div class="audit-detail__identity">
        <StatusTag :value="String(audit.promptDecision ?? '')" category="approval" />
        <span>{{ audit.promptCategory || '—' }}</span>
        <span>{{ audit.modelName || '—' }}</span>
      </div>
      <el-descriptions :column="1" border size="small">
        <el-descriptions-item :label="t('aiChat.colTime')">
          <DatetimeText :value="audit.createdAt" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colOperator')">
          {{ audit.operatorId || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colSession')">
          <CopyableText :text="audit.sessionId || '—'" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colRequestId')">
          <CopyableText :text="audit.requestId || '—'" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.colTrace')">
          <CopyableText :text="audit.traceId || '—'" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('aiChat.auditUsage')">
          {{ usageText }}
        </el-descriptions-item>
      </el-descriptions>
      <section class="audit-detail__section">
        <h3>{{ t('aiChat.colRejectReason') }}</h3>
        <p>{{ audit.refusalReason || t('common.etaUnknown') }}</p>
      </section>
      <section class="audit-detail__section">
        <h3>{{ t('aiChat.colPromptPreview') }}</h3>
        <pre>{{ audit.promptPreview || '—' }}</pre>
      </section>
      <section class="audit-detail__section">
        <h3>{{ t('aiChat.colAnswerPreview') }}</h3>
        <pre>{{ audit.responsePreview || '—' }}</pre>
      </section>
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import type { AiAuditLogResponse } from '@/types/console-api'

  defineProps<{
    visible: boolean
    audit: AiAuditLogResponse | null
    usageText: string
  }>()

  const emit = defineEmits<{ 'update:visible': [value: boolean] }>()
  const { t } = useI18n({ useScope: 'global' })
</script>
