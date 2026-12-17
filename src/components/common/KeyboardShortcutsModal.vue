<template>
  <el-dialog
    v-model="open"
    class="shortcuts-modal"
    width="min(760px, 92vw)"
    top="8vh"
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
        :class="{ 'is-active-scope': group.active }"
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

  const open = defineModel<boolean>({ default: false })
  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()

  interface ShortcutRow {
    label: string
    tokens: string[]
    toggle?: boolean
  }

  interface ShortcutGroup {
    key: string
    title: string
    active: boolean
    items: ShortcutRow[]
  }

  const isDesignerPage = computed(() => route.name === 'workflow-designer')
  const isAiChatPage = computed(() => route.name === 'ai-chat' || route.path === '/system/ai-chat')

  const groups = computed<ShortcutGroup[]>(() => [
    {
      key: 'global',
      title: t('shortcuts.groupGlobal'),
      active: true,
      items: [
        {
          label: t('shortcuts.commandPalette'),
          tokens: formatShortcutTokens('mod+k'),
          toggle: true,
        },
        {
          label: t('shortcuts.aiAssistant'),
          tokens: formatShortcutTokens('mod+i'),
          toggle: true,
        },
        {
          label: t('shortcuts.toggleSidebar'),
          tokens: formatShortcutTokens('mod+b'),
          toggle: true,
        },
        {
          label: t('shortcuts.notificationCenter'),
          tokens: formatShortcutTokens('alt+n'),
          toggle: true,
        },
        {
          label: t('shortcuts.openCheatSheet'),
          tokens: ['?'],
          toggle: true,
        },
        {
          label: t('shortcuts.closeOverlay'),
          tokens: formatShortcutTokens('escape'),
        },
      ],
    },
    {
      key: 'pages',
      title: t('shortcuts.groupPages'),
      active: !isDesignerPage.value && !isAiChatPage.value,
      items: [
        {
          label: t('shortcuts.focusSearch'),
          tokens: ['/'],
        },
        {
          label: t('shortcuts.refreshPage'),
          tokens: ['R'],
        },
        {
          label: t('shortcuts.createPrimary'),
          tokens: ['C'],
        },
        {
          label: t('shortcuts.submitForm'),
          tokens: formatShortcutTokens('mod+enter'),
        },
      ],
    },
    {
      key: 'designer',
      title: t('shortcuts.groupDesigner'),
      active: isDesignerPage.value,
      items: [
        {
          label: t('shortcuts.designerQuickAdd'),
          tokens: formatShortcutTokens('mod+/'),
          toggle: true,
        },
        {
          label: t('shortcuts.designerSave'),
          tokens: formatShortcutTokens('mod+s'),
        },
        {
          label: t('shortcuts.designerUndoRedo'),
          tokens: [...formatShortcutTokens('mod+z'), '/', ...formatShortcutTokens('mod+shift+z')],
        },
        {
          label: t('shortcuts.designerSelectDuplicate'),
          tokens: [...formatShortcutTokens('mod+a'), '/', ...formatShortcutTokens('mod+d')],
        },
        {
          label: t('shortcuts.designerFocusMode'),
          tokens: ['F'],
          toggle: true,
        },
        {
          label: t('shortcuts.designerAutoLayout'),
          tokens: ['L'],
        },
        {
          label: t('shortcuts.designerFitView'),
          tokens: formatShortcutTokens('mod+0'),
        },
      ],
    },
    {
      key: 'ai',
      title: t('shortcuts.groupAi'),
      active: isAiChatPage.value,
      items: [
        {
          label: t('shortcuts.aiNewSession'),
          tokens: formatShortcutTokens('mod+shift+o'),
        },
        {
          label: t('shortcuts.aiToggleHistory'),
          tokens: formatShortcutTokens('mod+shift+s'),
          toggle: true,
        },
        {
          label: t('shortcuts.aiStopStream'),
          tokens: formatShortcutTokens('escape'),
        },
        {
          label: t('shortcuts.aiSendNewline'),
          tokens: [...formatShortcutTokens('enter'), '/', ...formatShortcutTokens('shift+enter')],
        },
      ],
    },
  ])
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  @media (max-width: 720px) {
    .shortcuts-modal__grid {
      grid-template-columns: 1fr;
    }
  }

  .shortcuts-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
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
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    letter-spacing: 0.02em;
  }

  .shortcuts-group__badge {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 11px;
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
    gap: 7px;
  }

  .shortcuts-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 24px;
  }

  .shortcuts-row__label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--color-text-primary);
    min-width: 0;
  }

  .shortcuts-row__toggle {
    font-size: 11px;
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .shortcuts-row__keys {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .shortcuts-kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 22px;
    height: 22px;
    padding: 0 6px;
    border-radius: 5px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    box-shadow: 0 1px 0 var(--color-border-light);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 11px;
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
