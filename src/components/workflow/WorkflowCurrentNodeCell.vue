<template>
  <span v-if="!normalizedCode" class="cell-empty">—</span>
  <span v-else-if="normalizedCode === 'END'" class="cell-empty">{{ t('runs.nodeEnded') }}</span>
  <span v-else-if="normalizedCode === 'START'" class="cell-empty">{{ t('runs.nodeStarted') }}</span>
  <CopyableText v-else :text="rawCode" @click.stop />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'

  const props = defineProps<{
    code?: string | null
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const rawCode = computed(() => String(props.code ?? '').trim())
  const normalizedCode = computed(() => rawCode.value.toUpperCase())
</script>
