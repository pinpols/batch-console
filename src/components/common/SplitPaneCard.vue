<template>
  <component
    :is="as"
    class="split-pane-card"
    :class="[asideClass, { 'is-highlighted': highlighted }]"
    :aria-label="ariaLabel ?? title"
  >
    <header v-if="title || $slots.title || $slots.actions" class="split-pane-card__head">
      <div class="split-pane-card__title-group">
        <slot name="title">
          <h3 class="split-pane-card__title">{{ title }}</h3>
        </slot>
        <span v-if="count !== undefined" class="split-pane-card__count">{{ count }}</span>
        <slot name="title-extra" />
      </div>
      <div v-if="$slots.actions" class="split-pane-card__actions">
        <slot name="actions" />
      </div>
    </header>

    <slot name="subhead" />

    <div class="split-pane-card__body" :class="{ 'split-pane-card__body--padded': padded }">
      <slot />
    </div>
  </component>
</template>

<script setup lang="ts">
  import { computed } from 'vue'

  const props = withDefaults(
    defineProps<{
      as?: 'aside' | 'section' | 'div'
      title?: string
      count?: number
      aside?: 'sm' | 'md'
      highlighted?: boolean
      padded?: boolean
      ariaLabel?: string
    }>(),
    {
      as: 'section',
      title: undefined,
      count: undefined,
      aside: undefined,
      highlighted: false,
      padded: false,
      ariaLabel: undefined,
    },
  )

  const asideClass = computed(() =>
    props.aside ? ['split-pane-layout__aside', `split-pane-layout__aside--${props.aside}`] : '',
  )
</script>
