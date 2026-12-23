<template>
  <span v-if="!label" class="cell-empty">—</span>
  <span v-else-if="isBoundaryNode" class="cell-empty">{{ label }}</span>
  <CopyableText v-else :text="label" @click.stop />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { formatWorkflowCurrentNodeLabel } from '@/constants/workflowDagVisual'

  const props = defineProps<{
    code?: string | null
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const normalizedCode = computed(() =>
    String(props.code ?? '')
      .trim()
      .toUpperCase(),
  )
  const isBoundaryNode = computed(
    () => normalizedCode.value === 'END' || normalizedCode.value === 'START',
  )
  const label = computed(() => formatWorkflowCurrentNodeLabel(props.code, t))
</script>
