<template>
  <el-dialog
    v-model="open"
    class="shortcuts-modal"
    width="min(1080px, 94vw)"
    top="5vh"
    append-to-body
    :close-on-click-modal="true"
  >
    <template #header>
      <div class="shortcuts-modal__head">
        <span class="shortcuts-modal__icon" aria-hidden="true">
          <Keyboard :size="16" />
        </span>
        <div class="shortcuts-modal__head-text">
          <h2 class="shortcuts-modal__title">{{ t('shortcuts.title') }}</h2>
          <p class="shortcuts-modal__subtitle">{{ t('shortcuts.subtitle') }}</p>
        </div>
      </div>
    </template>

    <div class="shortcuts-modal__grid">
      <section
        v-for="group in groups"
        :key="group.key"
        class="shortcuts-group"
        :class="[`shortcuts-group--${group.key}`, { 'is-active-scope': group.active }]"
      >
        <header class="shortcuts-group__head">
          <h3 class="shortcuts-group__title">{{ group.title }}</h3>
          <span v-if="group.active" class="shortcuts-group__badge">
            {{ t('shortcuts.currentScope') }}
          </span>
        </header>
        <ul class="shortcuts-group__list">
          <li v-for="item in group.items" :key="item.label" class="shortcuts-row">
            <span class="shortcuts-row__label">
              <span>{{ item.label }}</span>
              <span v-if="item.toggle" class="shortcuts-row__toggle">
                {{ t('shortcuts.toggleHint') }}
              </span>
            </span>
            <span class="shortcuts-row__keys" aria-hidden="true">
              <kbd v-for="(token, idx) in item.tokens" :key="idx" class="shortcuts-kbd">
                {{ token }}
              </kbd>
            </span>
          </li>
        </ul>
      </section>
    </div>

    <template #footer>
      <div class="shortcuts-modal__foot">
        <span class="shortcuts-modal__tip">{{ t('shortcuts.footerTip') }}</span>
        <span class="shortcuts-modal__foot-keys">
          <kbd class="shortcuts-kbd">?</kbd>
          <span>{{ t('shortcuts.toggleModal') }}</span>
        </span>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Keyboard } from '@lucide/vue'
  import { formatShortcutTokens } from '@/composables/useKeyboardShortcuts'
  import { useAppStore } from '@/stores/app'
  import { holdPeekEnabled, singleCharShortcutsEnabled } from '@/composables/keyboardPreferences'
  import {
    KEYBOARD_ACTION_DEFINITIONS,
    defaultKeyboardActionContext,
    isKeyboardActionAvailable,
    type KeyboardActionDefinition,
    type KeyboardActionGroup,
  } from '@/constants/keyboardActions'

  const open = defineModel<boolean>({ default: false })
  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const app = useAppStore()

  interface ShortcutRow {
    label: string
    tokens: string[]
    toggle?: boolean
  }

  interface ShortcutGroup {
    key: KeyboardActionGroup
    title: string
    active: boolean
    items: ShortcutRow[]
  }

  const isDesignerPage = computed(() => route.name === 'workflow-designer')
  const isAiChatPage = computed(() => route.name === 'ai-chat' || route.path === '/system/ai-chat')

  const context = computed(() =>
    defaultKeyboardActionContext({
      isDesignerPage: isDesignerPage.value,
      isAiChatPage: isAiChatPage.value,
      focusMode: app.focusMode,
      paletteOpen: false,
      shortcutModalOpen: false,
      hasBlockingOverlay: false,
      singleCharShortcutsEnabled: singleCharShortcutsEnabled.value,
      holdPeekEnabled: holdPeekEnabled.value,
    }),
  )

  function actionTokens(action: KeyboardActionDefinition): string[] {
    if (action.id === 'holdPeek') {
      return [t('shortcuts.holdPrefix'), ...formatShortcutTokens('alt')]
    }
    if (action.id === 'goChord') {
      return ['G', 'H·J·R·W·A·S']
    }
    if (action.id === 'switchTab') {
      return [...formatShortcutTokens('alt'), '1–9']
    }
    if (action.combos.length === 1) {
      return formatShortcutTokens(action.combos[0])
    }
    const tokens: string[] = []
    action.combos.forEach((combo, index) => {
      if (index > 0) tokens.push('/')
      tokens.push(...formatShortcutTokens(combo))
    })
    return tokens
  }

  const groups = computed<ShortcutGroup[]>(() => {
    const groupMeta: Array<{ key: KeyboardActionGroup; titleKey: string; active: boolean }> = [
      { key: 'global', titleKey: 'shortcuts.groupGlobal', active: true },
      {
        key: 'pages',
        titleKey: 'shortcuts.groupPages',
        active: !isDesignerPage.value && !isAiChatPage.value,
      },
      { key: 'designer', titleKey: 'shortcuts.groupDesigner', active: isDesignerPage.value },
      { key: 'ai', titleKey: 'shortcuts.groupAi', active: isAiChatPage.value },
    ]
    return groupMeta
      .map((group) => ({
        key: group.key,
        title: t(group.titleKey),
        active: group.active,
        items: KEYBOARD_ACTION_DEFINITIONS.filter(
          (action) =>
            action.group === group.key && isKeyboardActionAvailable(action, context.value),
        ).map((action) => ({
          label: t(action.labelKey),
          tokens: actionTokens(action),
          toggle: action.toggle,
        })),
      }))
      .filter((group) => group.items.length > 0)
  })
</script>

<style scoped>
  .shortcuts-modal__head {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .shortcuts-modal__icon {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--radius-button);
    background: color-mix(in srgb, var(--color-primary) 12%, var(--surface-recessed));
    color: var(--color-primary-text);
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    flex-shrink: 0;
  }

  .shortcuts-modal__head-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .shortcuts-modal__title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
  }

  .shortcuts-modal__subtitle {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .shortcuts-modal__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    align-items: stretch;
  }

  .shortcuts-group--global,
  .shortcuts-group--pages {
    grid-row: span 2;
  }

  @media (max-width: 960px) {
    .shortcuts-modal__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .shortcuts-group--global,
    .shortcuts-group--pages {
      grid-row: auto;
    }
  }

  @media (max-width: 680px) {
    .shortcuts-modal__grid {
      grid-template-columns: 1fr;
    }
  }

  .shortcuts-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 45%, var(--color-bg-card));
  }

  .shortcuts-group.is-active-scope {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 4%, var(--color-bg-card));
  }

  .shortcuts-group__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .shortcuts-group__title {
    margin: 0;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
    letter-spacing: 0.02em;
  }

  .shortcuts-group__badge {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 7px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
    color: var(--color-primary-text);
  }

  .shortcuts-group__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .shortcuts-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 22px;
  }

  .shortcuts-row__label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .shortcuts-row__toggle {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .shortcuts-row__keys {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
  }

  .shortcuts-kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 4px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    box-shadow: 0 1px 0 var(--color-border-light);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1;
  }

  .shortcuts-modal__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .shortcuts-modal__foot-keys {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
</style>
