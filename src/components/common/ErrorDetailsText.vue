<template>
  <CopyableText v-if="code || decodedMessage" :text="fullText" :copyable="false">
    <span v-if="code" class="mono">[{{ code }}]</span>{{ code && decodedMessage ? ' ' : ''
    }}<span v-if="decodedMessage">{{ decodedMessage }}</span>
  </CopyableText>
  <span v-else class="muted">—</span>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { decodeHtmlEntities } from '@/utils/structuredSummary'
  import CopyableText from './CopyableText.vue'

  const props = defineProps<{ code?: string | null; message?: string | null }>()
  const decodedMessage = computed(() => (props.message ? decodeHtmlEntities(props.message) : ''))
  const fullText = computed(() => {
    const code = props.code ? `[${props.code}]` : ''
    const separator = props.code && decodedMessage.value ? ' ' : ''
    return `${code}${separator}${decodedMessage.value}`
  })
</script>
