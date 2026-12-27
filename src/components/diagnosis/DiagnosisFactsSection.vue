<template>
  <section class="diag-harness__section" data-testid="diag-harness-facts">
    <div v-if="displayedFacts.length === 0" class="diag-harness__empty">
      {{ t('aiDiag.harness.factsEmpty') }}
    </div>
    <template v-else-if="mobile">
      <ul class="diag-harness__fact-grid diag-harness__fact-grid--mobile">
        <li
          v-for="fact in mobilePrimaryFacts"
          :key="fact.id"
          class="diag-harness__fact-card"
          :class="[
            `diag-harness__fact-card--${factTone(fact.availability)}`,
            {
              'diag-harness__fact-card--zero': isZeroFact(fact),
              'diag-harness__fact-card--active': isActiveFact(fact),
              'diag-harness__fact-card--wide': isWideMobileFact(fact),
            },
          ]"
          :data-availability="fact.availability"
        >
          <div class="diag-harness__fact-head">
            <span class="diag-harness__label">
              {{ factLabel(fact.code) || fact.code }}
            </span>
          </div>
          <div
            class="diag-harness__fact-value"
            :class="{
              'diag-harness__fact-value--muted': fact.availability !== 'KNOWN',
              'diag-harness__fact-value--code': isCodeFactValue(fact),
            }"
          >
            {{ formatMobileFactValue(fact) }}
          </div>
        </li>
      </ul>
      <details v-if="mobileZeroFacts.length > 0" class="diag-harness__zero-fold">
        <summary class="diag-harness__zero-fold-summary">
          {{ t('mobile.jobDetail.foldZeroFacts', { count: mobileZeroFacts.length }) }}
        </summary>
        <ul class="diag-harness__fact-grid diag-harness__fact-grid--mobile">
          <li
            v-for="fact in mobileZeroFacts"
            :key="fact.id"
            class="diag-harness__fact-card diag-harness__fact-card--zero"
            :data-availability="fact.availability"
          >
            <div class="diag-harness__fact-head">
              <span class="diag-harness__label">
                {{ factLabel(fact.code) || fact.code }}
              </span>
            </div>
            <div class="diag-harness__fact-value">{{ formatMobileFactValue(fact) }}</div>
          </li>
        </ul>
      </details>
    </template>
    <template v-else>
      <ul v-if="desktopPrimaryFacts.length > 0" class="diag-harness__fact-grid">
        <li
          v-for="fact in desktopPrimaryFacts"
          :key="fact.id"
          class="diag-harness__fact-card diag-harness__fact-card--success"
          :class="{ 'diag-harness__fact-card--active': isActiveFact(fact) }"
          :data-availability="fact.availability"
          :title="factTooltip(fact)"
        >
          <div class="diag-harness__fact-head">
            <div class="diag-harness__label-stack diag-harness__label-stack--compact">
              <span class="diag-harness__label">
                {{ factLabel(fact.code) || fact.code }}
              </span>
              <span v-if="factLabel(fact.code)" class="diag-harness__code-sub sr-only">
                {{ fact.id }} · {{ fact.code }}
              </span>
            </div>
          </div>
          <div class="diag-harness__fact-value">
            {{ formatFactValue(fact) }}
          </div>
        </li>
      </ul>
      <details v-if="desktopSecondaryFacts.length > 0" class="diag-harness__desktop-fold">
        <summary class="diag-harness__desktop-fold-summary">
          {{ t('mobile.jobDetail.foldZeroFacts', { count: desktopSecondaryFacts.length }) }}
        </summary>
        <ul class="diag-harness__unavail-grid">
          <li
            v-for="fact in desktopSecondaryFacts"
            :key="fact.id"
            class="diag-harness__unavail-item"
            :class="`diag-harness__fact-card--${factTone(fact.availability)}`"
            :data-availability="fact.availability"
            :title="factTooltip(fact)"
          >
            <div class="diag-harness__unavail-head">
              <span class="diag-harness__label">
                {{ factLabel(fact.code) || fact.code }}
              </span>
              <span v-if="factLabel(fact.code)" class="diag-harness__code-sub sr-only">
                {{ fact.id }} · {{ fact.code }}
              </span>
              <span
                v-if="fact.availability !== 'KNOWN'"
                class="diag-harness__pill"
                :class="`diag-harness__pill--${factTone(fact.availability)}`"
              >
                {{ availabilityLabel(fact.availability) }}
              </span>
            </div>
            <div class="diag-harness__fact-value diag-harness__unavail-value">
              {{ formatFactValue(fact) }}
            </div>
          </li>
        </ul>
      </details>
    </template>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { DiagnosisFactAvailability, DiagnosisHarnessFact } from '@/api/aiDiagnosisHarness'
  import { resolveDiagnosisFactLabel, resolveDiagnosisSourceLabel } from '@/utils/aiDiagnosisLabels'
  import { fmtDatetime } from '@/utils/datetime'

  const props = defineProps<{
    facts: DiagnosisHarnessFact[]
    mobile?: boolean
  }>()

  const { t, locale } = useI18n({ useScope: 'global' })

  const displayedFacts = computed(() => {
    const facts = props.facts ?? []
    if (!props.mobile) return facts
    const known = facts.filter((item) => item.availability === 'KNOWN')
    return known.length > 0 ? known : facts
  })

  function isLowSignalFact(fact: DiagnosisHarnessFact): boolean {
    if (fact.availability !== 'KNOWN') return true
    if (isZeroFact(fact)) return true
    const normalized = (fact.value ?? '').trim().toLowerCase()
    return normalized === 'false' || normalized === ''
  }

  const desktopPrimaryFacts = computed(() => {
    const primary = displayedFacts.value.filter((item) => !isLowSignalFact(item))
    return primary.length > 0
      ? primary
      : displayedFacts.value.filter((item) => item.availability === 'KNOWN')
  })

  const desktopSecondaryFacts = computed(() => {
    const primaryIds = new Set(desktopPrimaryFacts.value.map((item) => item.id))
    return displayedFacts.value.filter((item) => !primaryIds.has(item.id))
  })

  function factTooltip(fact: DiagnosisHarnessFact): string {
    return [
      `${fact.id} · ${fact.code}`,
      fact.source ? t('aiDiag.harness.factSource', { source: formatSource(fact.source) }) : '',
      fact.observedAt
        ? t('aiDiag.harness.factObservedAt', { time: formatTimestamp(fact.observedAt) })
        : '',
    ]
      .filter(Boolean)
      .join(' | ')
  }

  const mobilePrimaryFacts = computed(() => {
    const nonZero = displayedFacts.value.filter((item) => !isZeroFact(item))
    return nonZero.length > 0 ? nonZero : displayedFacts.value
  })

  const mobileZeroFacts = computed(() => {
    const nonZero = displayedFacts.value.filter((item) => !isZeroFact(item))
    if (nonZero.length === 0) return []
    return displayedFacts.value.filter((item) => isZeroFact(item))
  })

  function factLabel(code: string): string {
    return resolveDiagnosisFactLabel(code, String(locale.value))
  }

  function formatSource(source: string): string {
    return resolveDiagnosisSourceLabel(source, String(locale.value))
  }

  function factTone(
    availability: DiagnosisFactAvailability,
  ): 'success' | 'muted' | 'warning' | 'danger' {
    if (availability === 'KNOWN') return 'success'
    if (availability === 'NOT_COLLECTED' || availability === 'UNAUTHORIZED') return 'muted'
    if (availability === 'EXPIRED' || availability === 'STALE' || availability === 'CONFLICT') {
      return 'danger'
    }
    return 'warning'
  }

  function availabilityLabel(availability: DiagnosisFactAvailability): string {
    if (availability === 'KNOWN') return t('aiDiag.harness.availabilityKnown')
    if (availability === 'NOT_COLLECTED') return t('aiDiag.harness.availabilityNotCollected')
    if (availability === 'UNAUTHORIZED') return t('aiDiag.harness.availabilityUnauthorized')
    if (availability === 'TIMED_OUT') return t('aiDiag.harness.availabilityTimedOut')
    if (availability === 'CONFLICT') return t('aiDiag.harness.availabilityConflict')
    if (availability === 'MISSING') return t('aiDiag.harness.availabilityMissing')
    if (availability === 'UNKNOWN') return t('aiDiag.harness.availabilityUnknown')
    return t('aiDiag.harness.availabilityExpired')
  }

  function factNumericValue(fact: DiagnosisHarnessFact): number | null {
    if (fact.availability !== 'KNOWN' || fact.value === null || fact.value.trim() === '') {
      return null
    }
    const value = Number(fact.value)
    return Number.isFinite(value) ? value : null
  }

  function isZeroFact(fact: DiagnosisHarnessFact): boolean {
    return factNumericValue(fact) === 0
  }

  function isActiveFact(fact: DiagnosisHarnessFact): boolean {
    const value = factNumericValue(fact)
    return value !== null && value > 0
  }

  function isCodeFactValue(fact: DiagnosisHarnessFact): boolean {
    if (fact.availability !== 'KNOWN' || !fact.value) return false
    return /^[A-Z0-9_]{6,}$/.test(fact.value) && fact.value.includes('_')
  }

  function isWideMobileFact(fact: DiagnosisHarnessFact): boolean {
    const text = formatMobileFactValue(fact)
    return text.length > 10 || isCodeFactValue(fact)
  }

  function formatFactValue(fact: DiagnosisHarnessFact): string {
    if (fact.availability === 'NOT_COLLECTED') return t('aiDiag.harness.factValueNotCollected')
    if (fact.availability === 'UNAUTHORIZED') return t('aiDiag.harness.factValueUnauthorized')
    if (fact.availability === 'TIMED_OUT') return t('aiDiag.harness.factValueTimedOut')
    if (fact.availability === 'CONFLICT') return t('aiDiag.harness.factValueConflict')
    if (fact.availability === 'MISSING') return t('aiDiag.harness.factValueMissing')
    if (fact.availability === 'UNKNOWN') return t('aiDiag.harness.factValueUnknown')
    if (fact.availability === 'EXPIRED' || fact.availability === 'STALE') {
      return t('aiDiag.harness.factValueExpired')
    }
    if (fact.value === null || fact.value === '') return '—'
    return fact.value
  }

  function formatMobileFactValue(fact: DiagnosisHarnessFact): string {
    const base = formatFactValue(fact)
    if (fact.availability !== 'KNOWN') return base
    const normalized = base.trim().toUpperCase()
    if (normalized === 'TRUE') return t('common.yes')
    if (normalized === 'FALSE') return t('common.no')
    if (normalized === 'UNKNOWN') return t('aiDiag.harness.availabilityUnknown')
    if (normalized === 'FAILED') return t('enum.instanceStatus.FAILED')
    if (normalized === 'PARTIAL_FAILED') return t('enum.instanceStatus.PARTIAL_FAILED')
    if (normalized === 'RUNNING') return t('enum.instanceStatus.RUNNING')
    if (normalized === 'SUCCESS') return t('enum.instanceStatus.SUCCESS')
    if (normalized === 'CANCELLED') return t('enum.instanceStatus.CANCELLED')
    if (normalized === 'TERMINATED') return t('enum.instanceStatus.TERMINATED')
    return base
  }

  function formatTimestamp(iso: string): string {
    return fmtDatetime(iso)
  }
</script>

<style scoped src="./jobInstanceDiagnosisPanel.css"></style>
