<template>
  <div class="run-payload-grid">
    <!-- 运行参数 -->
    <section class="payload-card">
      <div class="payload-card__head">
        <h3 class="payload-card__title">{{ t('jobInstanceDetail.paramsSnapshot') }}</h3>
        <button
          v-if="hasRawParams"
          type="button"
          class="payload-card__raw-toggle"
          @click="showRawParams = !showRawParams"
        >
          {{ showRawParams ? t('monitor.payloadHideRaw') : t('monitor.payloadViewRaw') }}
        </button>
      </div>

      <div v-if="showRawParams && hasRawParams" class="payload-card__raw">
        <JsonPreview :data="params" />
      </div>
      <div v-else-if="paramFields.length > 0" class="payload-kv-list">
        <div
          v-for="item in paramFields"
          :key="item.key"
          class="payload-kv"
          :class="{ 'payload-kv--block': item.multiline }"
        >
          <span class="payload-kv__label">{{ fieldLabel(item) }}</span>
          <pre v-if="item.multiline" class="payload-kv__code">{{ item.value }}</pre>
          <div v-else-if="item.copyValue" class="payload-kv__copy-wrap">
            <span class="payload-kv__compact-badge">{{ item.value }}</span>
            <button
              type="button"
              class="payload-kv__copy-btn"
              @click="copyPayloadValue(item.copyValue)"
            >
              <Copy :size="12" aria-hidden="true" />
              <span>{{ t('common.copy') }}</span>
            </button>
          </div>
          <span
            v-else
            class="payload-kv__val"
            :class="[item.mono ? 'payload-kv__val--mono' : '', item.tone ? `is-${item.tone}` : '']"
          >
            {{ item.value }}
          </span>
        </div>
      </div>
      <div v-else class="payload-empty">{{ t('monitor.payloadParamsEmpty') }}</div>
    </section>

    <!-- 执行结果 -->
    <section class="payload-card">
      <div class="payload-card__head">
        <h3 class="payload-card__title">{{ t('jobInstanceDetail.resultSummary') }}</h3>
        <button
          v-if="hasRawResult"
          type="button"
          class="payload-card__raw-toggle"
          @click="showRawResult = !showRawResult"
        >
          {{ showRawResult ? t('monitor.payloadHideRaw') : t('monitor.payloadViewRaw') }}
        </button>
      </div>

      <div v-if="showRawResult && hasRawResult" class="payload-card__raw">
        <JsonPreview :data="result" />
      </div>
      <div v-else-if="resultFields.length > 0" class="payload-kv-list">
        <div
          v-for="item in resultFields"
          :key="item.key"
          class="payload-kv"
          :class="{ 'payload-kv--block': item.multiline }"
        >
          <span class="payload-kv__label">{{ fieldLabel(item) }}</span>
          <pre v-if="item.multiline" class="payload-kv__code">{{ item.value }}</pre>
          <div v-else-if="item.copyValue" class="payload-kv__copy-wrap">
            <span class="payload-kv__compact-badge">{{ item.value }}</span>
            <button
              type="button"
              class="payload-kv__copy-btn"
              @click="copyPayloadValue(item.copyValue)"
            >
              <Copy :size="12" aria-hidden="true" />
              <span>{{ t('common.copy') }}</span>
            </button>
          </div>
          <span
            v-else
            class="payload-kv__val"
            :class="[item.mono ? 'payload-kv__val--mono' : '', item.tone ? `is-${item.tone}` : '']"
          >
            {{ item.value }}
          </span>
        </div>
      </div>
      <div v-else class="payload-empty">{{ t('monitor.payloadResultEmpty') }}</div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Copy } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { copyText } from '@/utils/clipboard'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import {
    extractHumanReadableFields,
    parseStructuredObject,
    type ReadableFieldItem,
  } from '@/utils/humanReadablePayload'

  const props = defineProps<{
    params: unknown
    result: unknown
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()

  const showRawParams = ref(false)
  const showRawResult = ref(false)

  const formatOpts = computed(() => ({
    yesLabel: t('common.yes'),
    noLabel: t('common.no'),
    countLabel: (count: number) => t('monitor.payloadItemCount', { count }),
    resolveEnum: resolveEnumLabel,
  }))

  const hasRawParams = computed(() => Boolean(parseStructuredObject(props.params)))
  const hasRawResult = computed(() => Boolean(parseStructuredObject(props.result)))

  const paramFields = computed(() => extractHumanReadableFields(props.params, formatOpts.value))
  const resultFields = computed(() => extractHumanReadableFields(props.result, formatOpts.value))

  function fieldLabel(item: ReadableFieldItem): string {
    if (item.labelKey && te(item.labelKey)) return t(item.labelKey)
    return item.rawKey
  }

  async function copyPayloadValue(text: string) {
    const ok = await copyText(text)
    if (ok) ElMessage.success(t('common.copied'))
  }
</script>

<style scoped>
  .payload-card {
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--color-bg-card);
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .payload-card + .payload-card {
    border-left: 1px solid var(--color-border-light);
  }

  .payload-card__head {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: var(--table-header-py, 7px) 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--table-header-bg);
  }

  .payload-card__title {
    margin: 0;
    font-size: var(--table-header-font-size, 12px);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .payload-card__raw {
    flex: 1 1 0%;
    min-height: 0;
    overflow-y: auto;
    padding: 10px 14px;
  }

  .payload-card__raw-toggle {
    padding: 0 4px;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .payload-card__raw-toggle:hover {
    color: var(--color-primary-text);
  }

  .payload-card__raw-toggle:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 2px;
  }

  .payload-kv-list {
    flex: 1 1 0%;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 2px 14px 10px;
  }

  .payload-kv {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--color-border-lighter);
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }

  .payload-kv:last-child {
    border-bottom: 0;
  }

  .payload-kv--block {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
  }

  .payload-kv__label {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
    white-space: nowrap;
  }

  .payload-kv__val {
    color: var(--color-text-primary);
    font-weight: 500;
    text-align: right;
    min-width: 0;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }

  .payload-kv__val--mono {
    font-family: var(--font-mono);
  }

  .payload-kv__val.is-success {
    color: var(--color-success-text);
  }

  .payload-kv__val.is-danger {
    color: var(--color-danger-text);
  }

  .payload-kv__copy-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    min-width: 0;
  }

  .payload-kv__compact-badge {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .payload-kv__copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .payload-kv__copy-btn:hover {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 30%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
  }

  .payload-kv__copy-btn:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 1px;
  }

  .payload-kv__code {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 180px;
    overflow-y: auto;
  }

  .payload-empty {
    flex: 1 1 0%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px 14px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  @media (max-width: 1080px) {
    .payload-card + .payload-card {
      border-left: 0;
      border-top: 1px solid var(--color-border-light);
    }
  }
</style>
