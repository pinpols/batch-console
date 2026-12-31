<template>
  <div class="tool-panel">
    <el-form label-position="top" class="tool-form tool-form--grid">
      <el-form-item class="tool-form__wide">
        <template #label>
          <div class="tool-label-row">
            <span>{{ t('operationsToolkit.timezone.quickPaste') }}</span>
            <el-button link type="primary" :icon="Clock" @click="setToNow">
              {{ t('operationsToolkit.timezone.useNow') }}
            </el-button>
          </div>
        </template>
        <el-input
          v-model="quickPasteInput"
          clearable
          class="tool-mono-input"
          :placeholder="t('operationsToolkit.timezone.quickPastePlaceholder')"
          @input="onQuickPasteInput"
        />
        <div v-if="quickPasteInvalid" class="tool-form__error" role="alert">
          {{ t('operationsToolkit.timezone.quickPasteInvalid') }}
        </div>
      </el-form-item>

      <el-form-item :label="t('operationsToolkit.timezone.wallTime')">
        <el-date-picker
          v-model="wallTime"
          type="datetime"
          value-format="YYYY-MM-DD HH:mm:ss"
          :placeholder="t('operationsToolkit.timezone.wallTimePlaceholder')"
          @change="clearQuickPaste"
        />
      </el-form-item>

      <el-form-item :label="t('operationsToolkit.timezone.sourceTimezone')">
        <el-select v-model="sourceTimezone" filterable>
          <el-option v-for="item in timezoneOptions" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>

      <el-form-item
        class="tool-form__wide"
        :label="t('operationsToolkit.timezone.targetTimezones')"
      >
        <el-select v-model="targetTimezones" multiple filterable :multiple-limit="6">
          <el-option v-for="item in timezoneOptions" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
    </el-form>

    <el-alert
      v-if="!conversion"
      type="warning"
      :closable="false"
      :title="t('operationsToolkit.timezone.invalid')"
      show-icon
    />
    <template v-else>
      <div class="tool-result-bar tool-result-bar--split">
        <div class="tool-result-kv">
          <span class="tool-result-kv__label">{{ t('operationsToolkit.timezone.instant') }}</span>
          <CopyableText :text="conversion.instant" />
        </div>
        <div class="tool-result-kv">
          <span class="tool-result-kv__label">{{
            t('operationsToolkit.timezone.unixSeconds')
          }}</span>
          <CopyableText :text="String(conversion.unixSeconds)" />
        </div>
      </div>
      <el-table :data="conversion.rows" size="small" class="console-table toolkit-tz-table" border>
        <el-table-column :label="t('operationsToolkit.timezone.colTimezone')" min-width="190">
          <template #default="{ row }">
            <div class="tz-name-cell">
              <span class="tz-name-cell__text">{{ row.timezone }}</span>
              <el-tag
                v-if="row.offsetVariesThisYear"
                size="small"
                type="warning"
                effect="plain"
                class="tz-name-cell__dst"
              >
                {{ t('operationsToolkit.timezone.dstBadge') }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column :label="t('operationsToolkit.timezone.colWallTime')" min-width="190">
          <template #default="{ row }">
            <CopyableText :text="row.wallTime" class="tz-wall-copy" />
          </template>
        </el-table-column>
        <el-table-column
          prop="offset"
          :label="t('operationsToolkit.timezone.colOffset')"
          width="96"
          align="right"
        >
          <template #default="{ row }">
            <span class="tz-offset-val">{{ row.offset }}</span>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Clock } from '@lucide/vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { DISPLAY_TIMEZONE_OPTIONS, displayTimezone } from '@/constants/timezone'
  import { apiInstantToWallTime, fmtDatetime } from '@/utils/datetime'
  import {
    convertWallTime,
    listSupportedTimezones,
    parseInstantInput,
  } from '@/utils/operationsToolkit'

  const DEFAULT_TARGET_CANDIDATES = [
    'Asia/Shanghai',
    'UTC',
    'America/New_York',
    'Europe/London',
  ] as const

  const { t } = useI18n({ useScope: 'global' })
  const timezoneOptions = listSupportedTimezones(DISPLAY_TIMEZONE_OPTIONS)
  const sourceTimezone = ref(displayTimezone.value)
  const wallTime = ref(fmtDatetime(new Date(), sourceTimezone.value))
  const quickPasteInput = ref('')
  const quickPasteInvalid = ref(false)
  const uniqueTargets = Array.from(
    new Set<string>([displayTimezone.value, ...DEFAULT_TARGET_CANDIDATES]),
  )
  const targetTimezones = ref<string[]>(uniqueTargets.slice(0, 4))

  const conversion = computed(() =>
    convertWallTime(wallTime.value, sourceTimezone.value, targetTimezones.value),
  )

  function onQuickPasteInput(value: string) {
    const trimmed = value.trim()
    if (!trimmed) {
      quickPasteInvalid.value = false
      return
    }
    const instant = parseInstantInput(trimmed)
    if (!instant) {
      quickPasteInvalid.value = true
      return
    }
    quickPasteInvalid.value = false
    wallTime.value = apiInstantToWallTime(instant, sourceTimezone.value)
  }

  function clearQuickPaste() {
    quickPasteInput.value = ''
    quickPasteInvalid.value = false
  }

  function setToNow() {
    clearQuickPaste()
    wallTime.value = fmtDatetime(new Date(), sourceTimezone.value)
  }
</script>

<style scoped src="./operations-toolkit.css"></style>
