<template>
  <template v-if="canUseAi">
    <button
      v-if="variant === 'mobile-pill'"
      type="button"
      class="m-inline-pill ai-troubleshoot-mobile-pill"
      :aria-label="resolvedAriaLabel"
      v-bind="$attrs"
      @click.stop="triggerAi"
    >
      <Sparkles :size="12" aria-hidden="true" />
      <span>{{ resolvedLabel }}</span>
    </button>
    <button
      v-else-if="variant === 'mobile-btn'"
      type="button"
      class="m-btn"
      :aria-label="resolvedAriaLabel"
      v-bind="$attrs"
      @click.stop="triggerAi"
    >
      <Sparkles :size="15" aria-hidden="true" />
      {{ resolvedLabel }}
    </button>
    <el-tooltip
      v-else-if="variant === 'icon'"
      :content="resolvedLabel"
      placement="top"
      :show-after="150"
      :trigger-keys="[]"
    >
      <el-button
        :size="size"
        plain
        type="primary"
        class="ai-troubleshoot-icon-btn"
        :icon="Sparkles"
        :aria-label="resolvedAriaLabel"
        v-bind="$attrs"
        @click.stop="triggerAi"
      >
        <span class="sr-only">{{ resolvedLabel }}</span>
      </el-button>
    </el-tooltip>
    <el-button
      v-else-if="variant === 'link'"
      :size="size"
      link
      type="primary"
      :icon="Sparkles"
      :aria-label="resolvedAriaLabel"
      v-bind="$attrs"
      @click.stop="triggerAi"
    >
      {{ resolvedLabel }}
    </el-button>
    <el-button
      v-else
      :size="size"
      plain
      type="primary"
      :icon="Sparkles"
      :aria-label="resolvedAriaLabel"
      v-bind="$attrs"
      @click.stop="triggerAi"
    >
      {{ resolvedLabel }}
    </el-button>
  </template>
</template>

<script setup lang="ts">
  defineOptions({ name: 'AiTroubleshootButton', inheritAttrs: false })
  import { computed } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Sparkles } from '@lucide/vue'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useAiAssistantStore, type AiReferenceObjectType } from '@/stores/aiAssistant'

  const props = withDefaults(
    defineProps<{
      objectType?: AiReferenceObjectType
      objectId?: string | number
      pageType?: string
      label: string
      prompt?: string
      targetRoute?: string
      variant?: 'button' | 'icon' | 'link' | 'mobile-pill' | 'mobile-btn'
      size?: 'small' | 'default'
      buttonLabel?: string
    }>(),
    {
      variant: 'button',
      size: 'default',
    },
  )

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const hasPinia = Boolean(getActivePinia())
  const auth = hasPinia ? useAuthStore() : null
  const tenant = hasPinia ? useTenantStore() : null
  const aiAssistantStore = useAiAssistantStore()

  const canUseAi = computed(() => {
    if (!auth || !tenant) return false
    const hasCap =
      typeof auth.hasCapability === 'function' ? auth.hasCapability('AI_ASSISTANT_USE') : false
    return Boolean(auth.isLoggedIn && hasCap && tenant.tenantId && aiAssistantStore.available)
  })

  const resolvedLabel = computed(() => props.buttonLabel || t('aiPanel.askAiAction'))
  const resolvedAriaLabel = computed(() => `${resolvedLabel.value} ${props.label}`)

  function triggerAi() {
    aiAssistantStore.openWithReference({
      pageType: props.pageType,
      objectType: props.objectType,
      objectId: props.objectId != null ? String(props.objectId) : undefined,
      label: props.label,
      prompt: props.prompt,
      targetRoute: props.targetRoute,
      sourcePath: route?.fullPath,
    })
  }
</script>

<style scoped>
  .ai-troubleshoot-mobile-pill {
    color: var(--color-primary-text);
  }

  .ai-troubleshoot-icon-btn {
    width: 26px;
    height: 26px;
    padding: 0;
    justify-content: center;
  }

  .ai-troubleshoot-icon-btn :deep(> span) {
    margin-left: 0 !important;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
