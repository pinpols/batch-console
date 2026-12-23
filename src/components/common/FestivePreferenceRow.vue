<template>
  <!-- 移动端：保持紧凑两行结构供 MMyAccount.vue 复用 -->
  <div v-if="mobile" class="festive-pref-mobile">
    <div class="festive-pref-mobile__row">
      <div class="festive-pref-mobile__copy">
        <strong>{{ t('festival.preferenceTitle') }}</strong>
        <p>
          {{
            serverConfig.enabled
              ? t('festival.preferenceDescription')
              : t('festival.preferenceDisabledByAdmin')
          }}
        </p>
      </div>
      <el-switch
        :model-value="isSwitchOn"
        :disabled="!serverConfig.enabled"
        :aria-label="t('festival.preferenceTitle')"
        @change="onToggleLocal"
      />
    </div>

    <div class="festive-pref-mobile__row">
      <div class="festive-pref-mobile__copy">
        <strong>{{ t('festival.tintLabel') }}</strong>
        <p>{{ t('festival.tintDescription') }}</p>
      </div>
      <el-switch
        :model-value="isSwitchOn && tintEnabled"
        :disabled="!isSwitchOn"
        :aria-label="t('festival.tintLabel')"
        @change="onToggleTint"
      />
    </div>

    <div v-if="canPreview" class="festive-pref-mobile__row">
      <div class="festive-pref-mobile__copy">
        <label class="festive-pref-mobile__label" for="m-festive-preview-select">
          {{ t('festival.previewLabel') }}
        </label>
        <p>{{ t('festival.previewHint') }}</p>
      </div>
      <el-select
        id="m-festive-preview-select"
        :model-value="previewFestivalId ?? ''"
        clearable
        :placeholder="t('festival.previewPlaceholder')"
        class="festive-pref-mobile__select"
        @update:model-value="onPreviewChange"
      >
        <el-option :label="t('festival.previewNone')" value="" />
        <el-option
          v-for="id in FESTIVAL_IDS"
          :key="id"
          :label="t(`festival.names.${id}`)"
          :value="id"
        />
      </el-select>
    </div>
  </div>

  <!-- 桌面端：完整卡片体验——头部直放总开关，主体提供 13 节日可视化预览网格 + 彩蛋试放 -->
  <section v-else class="festive-card" aria-labelledby="me-festive-title">
    <header class="festive-card__header">
      <div class="festive-card__lead">
        <span class="festive-card__badge" aria-hidden="true">
          <Sparkles :size="16" />
        </span>
        <div class="festive-card__heading">
          <h2 id="me-festive-title">{{ t('festival.preferenceTitle') }}</h2>
          <p>
            {{
              serverConfig.enabled
                ? t('festival.preferenceDescription')
                : t('festival.preferenceDisabledByAdmin')
            }}
          </p>
        </div>
      </div>
      <div class="festive-card__toggle">
        <span class="festive-card__state" :class="{ 'is-on': isSwitchOn }">
          {{ isSwitchOn ? t('festival.switchOnLabel') : t('festival.switchOffLabel') }}
        </span>
        <el-switch
          :model-value="isSwitchOn"
          :disabled="!serverConfig.enabled"
          :aria-label="t('festival.preferenceTitle')"
          @change="onToggleLocal"
        />
      </div>
    </header>

    <div class="festive-tint-row">
      <div class="festive-tint-row__copy">
        <strong>{{ t('festival.tintLabel') }}</strong>
        <p>{{ t('festival.tintDescription') }}</p>
      </div>
      <div class="festive-card__toggle">
        <span class="festive-card__state" :class="{ 'is-on': isSwitchOn && tintEnabled }">
          {{
            isSwitchOn && tintEnabled ? t('festival.switchOnLabel') : t('festival.switchOffLabel')
          }}
        </span>
        <el-switch
          :model-value="isSwitchOn && tintEnabled"
          :disabled="!isSwitchOn"
          :aria-label="t('festival.tintLabel')"
          @change="onToggleTint"
        />
      </div>
    </div>

    <!-- 普通租户视角：展示当前节日状态卡与生效范围说明，保持与右侧「偏好与重置」视觉重心平衡 -->
    <div v-if="!canPreview" class="festive-status-panel">
      <div v-if="activeFestival" class="festive-status-panel__active">
        <span class="festive-status-panel__icon" aria-hidden="true">
          <FestiveIcon :festival-id="activeFestival.id" :size="18" />
        </span>
        <div class="festive-status-panel__copy">
          <div class="festive-status-panel__eyebrow">{{ t('festival.statusCurrentLabel') }}</div>
          <strong class="festive-status-panel__name">
            {{ t(`festival.names.${activeFestival.id}`) }}
          </strong>
          <p class="festive-status-panel__desc">{{ activeFestivalGreeting }}</p>
        </div>
      </div>
      <div v-else class="festive-status-panel__idle">
        <span class="festive-status-panel__icon is-idle" aria-hidden="true">
          <CalendarClock :size="17" />
        </span>
        <div class="festive-status-panel__copy">
          <strong class="festive-status-panel__name">{{ t('festival.statusNoneTitle') }}</strong>
          <p class="festive-status-panel__desc">{{ t('festival.statusNoneDesc') }}</p>
        </div>
      </div>
      <p class="festive-status-panel__foot">{{ t('festival.statusScopeHint') }}</p>
    </div>

    <div v-if="canPreview" class="festive-preview">
      <div class="festive-preview__bar">
        <div class="festive-preview__meta">
          <span class="festive-preview__title">{{ t('festival.previewLabel') }}</span>
          <span class="festive-preview__hint">{{ t('festival.previewHint') }}</span>
        </div>
      </div>

      <div class="festive-grid" role="radiogroup" :aria-label="t('festival.previewLabel')">
        <button
          type="button"
          role="radio"
          class="festive-chip"
          :class="{ 'is-selected': !previewFestivalId }"
          :aria-checked="!previewFestivalId"
          @click="setFestivePreview(null)"
        >
          <CalendarClock :size="14" class="festive-chip__icon" aria-hidden="true" />
          <span class="festive-chip__name">{{ t('festival.previewAutoShort') }}</span>
        </button>

        <button
          v-for="id in FESTIVAL_IDS"
          :key="id"
          type="button"
          role="radio"
          class="festive-chip"
          :class="[
            `festive-chip--${id}`,
            {
              'is-selected': previewFestivalId === id,
              'is-live': !previewFestivalId && activeFestival?.id === id,
            },
          ]"
          :aria-checked="previewFestivalId === id"
          @click="setFestivePreview(id)"
        >
          <FestiveIcon :festival-id="id" :size="14" class="festive-chip__icon" />
          <span class="festive-chip__name">{{ t(`festival.names.${id}`) }}</span>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CalendarClock, Sparkles } from '@lucide/vue'
  import FestiveIcon from '@/components/common/FestiveIcon.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { useAuthStore } from '@/stores/auth'
  import { FESTIVAL_IDS, isFestivalId } from '@/utils/chineseFestivals'
  import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'

  withDefaults(defineProps<{ mobile?: boolean }>(), { mobile: false })
  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()

  const {
    serverConfig,
    localEnabled,
    tintEnabled,
    previewFestivalId,
    activeFestival,
    loadPlatformFestiveConfig,
    setLocalFestiveEnabled,
    setFestiveTintEnabled,
    setFestivePreview,
  } = useFestivalAtmosphere({
    isAdmin: () => auth.hasPermission(AUTHORITY_ROLES.ADMIN),
  })

  const isSwitchOn = computed(() => serverConfig.value.enabled && localEnabled.value)
  // 13 节日效果预览仅对平台管理员开放，普通租户仅保留两个个人开关与当前节日状态卡
  const canPreview = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const activeFestivalGreeting = computed(() => {
    const fest = activeFestival.value
    if (!fest) return ''
    return fest.isDoubleHoliday
      ? t('festival.greetings.doubleHoliday')
      : t(`festival.greetings.${fest.id}`)
  })

  function onToggleLocal(val: string | number | boolean) {
    setLocalFestiveEnabled(Boolean(val))
  }

  function onToggleTint(val: string | number | boolean) {
    setFestiveTintEnabled(Boolean(val))
  }

  function onPreviewChange(val: string) {
    setFestivePreview(isFestivalId(val) ? val : null)
  }

  onMounted(() => {
    void loadPlatformFestiveConfig()
  })
</script>

<style scoped>
  /* 桌面端独立卡片：与 MyAccount 的 .me-card 视觉语言完全统一 */
  .festive-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 20px 22px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .festive-card__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 14px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .festive-card__lead {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-width: 0;
  }

  .festive-card__badge {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: inline-grid;
    place-items: center;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 11%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
  }

  .festive-card__heading {
    min-width: 0;
  }

  .festive-card__heading h2 {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .festive-card__heading p {
    margin: 3px 0 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-tertiary);
  }

  .festive-card__toggle {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding-top: 2px;
  }

  .festive-card__state {
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .festive-card__state.is-on {
    color: var(--color-primary-text);
  }

  .festive-tint-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 16px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--color-border-light);
  }

  /* 普通租户当前节日状态面板：与右侧 .me-pref-tile 视觉语言同源，避免左栏下半部大面积留白 */
  .festive-status-panel {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    flex: 1 1 auto;
    padding: 14px 16px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 52%, var(--color-bg-card));
  }

  .festive-status-panel__active,
  .festive-status-panel__idle {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .festive-status-panel__icon {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: inline-grid;
    place-items: center;
    color: var(--festive-primary-text, var(--color-primary-text));
    background: color-mix(
      in srgb,
      var(--festive-accent, var(--color-primary)) 12%,
      var(--color-bg-card)
    );
    border: 1px solid
      color-mix(in srgb, var(--festive-accent, var(--color-primary)) 26%, var(--color-border-light));
  }

  .festive-status-panel__icon.is-idle {
    color: var(--color-text-secondary);
    background: var(--color-bg-card);
    border-color: var(--color-border-light);
  }

  .festive-status-panel__copy {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .festive-status-panel__eyebrow {
    font-size: 11px;
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .festive-status-panel__name {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .festive-status-panel__desc {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.55;
    color: var(--color-text-secondary);
  }

  .festive-status-panel__foot {
    margin: 0;
    padding-top: 10px;
    border-top: 1px dashed var(--color-border-light);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .festive-tint-row__copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .festive-tint-row__copy strong {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .festive-tint-row__copy p {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  /* 节日可视化预览网格 */
  .festive-preview {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .festive-preview__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }

  .festive-preview__meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .festive-preview__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .festive-preview__hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .festive-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: 8px;
  }

  .festive-chip {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-height: 36px;
    padding: 6px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 52%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    cursor: pointer;
    text-align: left;
    transition:
      border-color 0.16s ease,
      background-color 0.16s ease,
      color 0.16s ease,
      transform 0.16s ease;
  }

  .festive-chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 6%, var(--color-bg-card));
    color: var(--color-text-primary);
  }

  .festive-chip:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .festive-chip.is-live {
    border-color: color-mix(
      in srgb,
      var(--festive-accent, var(--color-primary)) 40%,
      var(--color-border-light)
    );
    color: var(--festive-primary-text, var(--color-primary-text));
  }

  .festive-chip.is-selected {
    border-color: var(--festive-accent, var(--color-primary));
    background: color-mix(
      in srgb,
      var(--festive-accent, var(--color-primary)) 12%,
      var(--color-bg-card)
    );
    color: var(--festive-primary-text, var(--color-primary-text));
    font-weight: 600;
  }

  .festive-chip__icon {
    flex-shrink: 0;
    opacity: 0.88;
  }

  .festive-chip__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 移动端紧凑行样式 */
  .festive-pref-mobile {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-bottom: 12px;
  }

  .festive-pref-mobile__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
  }

  .festive-pref-mobile__copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .festive-pref-mobile__copy strong,
  .festive-pref-mobile__label {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .festive-pref-mobile__copy p {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .festive-pref-mobile__select {
    width: 160px;
  }
</style>
