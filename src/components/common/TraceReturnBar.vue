<template>
  <div
    v-if="fromTrace || fromPath"
    class="trace-return-bar"
    role="region"
    :aria-label="
      fromTrace ? t('traceDiagnostic.returnContextLabel') : t('traceDiagnostic.returnToSource')
    "
  >
    <el-button size="small" type="primary" plain class="trace-return-bar__back" @click="goBack">
      <el-icon class="trace-return-bar__icon"><ArrowLeft /></el-icon>
      {{
        fromTrace
          ? t('traceDiagnostic.returnBack')
          : fromLabel || t('traceDiagnostic.returnToSource')
      }}
    </el-button>

    <div v-if="fromTrace" class="trace-return-bar__meta">
      <span class="trace-return-bar__label">{{ t('traceDiagnostic.returnContextLabel') }}</span>
      <span class="trace-return-bar__trace">
        <CopyableText :text="fromTrace" />
      </span>
      <span class="trace-return-bar__hint">{{ t('traceDiagnostic.returnFilteredHint') }}</span>
    </div>
    <div v-else class="trace-return-bar__meta">
      <span class="trace-return-bar__hint">{{ t('traceDiagnostic.returnFromHint') }}</span>
    </div>

    <el-button
      size="small"
      text
      class="trace-return-bar__dismiss"
      :aria-label="t('traceDiagnostic.returnDismiss')"
      @click="dismiss"
    >
      <el-icon><X /></el-icon>
    </el-button>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ArrowLeft, X } from '@lucide/vue'
  import CopyableText from '@/components/common/CopyableText.vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()

  function readQueryString(raw: unknown): string {
    if (Array.isArray(raw)) return String(raw[0] ?? '').trim()
    return typeof raw === 'string' ? raw.trim() : ''
  }

  const fromTrace = computed(() => readQueryString(route.query.fromTrace))
  const fromPath = computed(() => {
    const raw = readQueryString(route.query.fromPath)
    // 仅允许站内绝对路径，避免外部重定向
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('://')) return ''
    return raw
  })
  const fromLabel = computed(() => readQueryString(route.query.fromLabel))

  function goBack() {
    if (fromTrace.value) {
      void router.push({ path: '/observability/trace', query: { traceId: fromTrace.value } })
      return
    }
    if (fromPath.value) void router.push(fromPath.value)
  }

  function dismiss() {
    void router.replace({
      query: {
        ...route.query,
        fromTrace: undefined,
        fromPath: undefined,
        fromLabel: undefined,
      },
    })
  }
</script>

<style scoped>
  .trace-return-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 8px 12px;
    margin-bottom: 12px;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
  }

  .trace-return-bar__back {
    flex-shrink: 0;
    font-weight: 600;
  }

  .trace-return-bar__icon {
    margin-right: 4px;
  }

  .trace-return-bar__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 240px;
    min-width: 0;
    flex-wrap: wrap;
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  .trace-return-bar__label {
    font-weight: 500;
    color: var(--color-text-primary);
    white-space: nowrap;
  }

  .trace-return-bar__trace {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 1px 8px;
    border-radius: 6px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 12px;
    color: var(--color-text-primary);
  }

  .trace-return-bar__hint {
    color: var(--color-text-tertiary);
    font-size: 12px;
  }

  .trace-return-bar__dismiss {
    margin-left: auto;
    flex-shrink: 0;
    padding: 4px;
    color: var(--color-text-tertiary);
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .trace-return-bar__dismiss:hover {
    color: var(--color-text-primary);
  }
</style>
