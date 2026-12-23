<template>
  <div
    class="showcase-page"
    data-testid="showcase-page"
    :data-theme="theme"
    :data-locale="locale"
    :data-density="density"
    :data-data-version="dataVersion"
  >
    <header class="showcase-header">
      <div>
        <h1 class="showcase-title">组件展示与调试</h1>
        <p class="showcase-subtitle">
          FE-UX04 · 真实控件、状态矩阵与业务组合样例（仅开发入口 /showcase.html）
        </p>
        <div class="showcase-meta">
          <span>数据版本：{{ dataVersion }}</span>
          <span>入口：npm run dev → /showcase.html</span>
          <span>URL 参数：?theme=dark&amp;locale=en-US&amp;density=compact</span>
          <span>生产包隔离：未被 index.html / 路由引用</span>
        </div>
      </div>
      <div class="showcase-toolbar" role="toolbar" aria-label="展示环境切换">
        <div class="showcase-switch-group">
          <span>主题</span>
          <button
            type="button"
            data-testid="showcase-theme-light"
            :aria-pressed="theme === 'light'"
            @click="setTheme('light')"
          >
            浅色
          </button>
          <button
            type="button"
            data-testid="showcase-theme-dark"
            :aria-pressed="theme === 'dark'"
            @click="setTheme('dark')"
          >
            深色
          </button>
        </div>
        <div class="showcase-switch-group">
          <span>语言</span>
          <button
            type="button"
            data-testid="showcase-locale-zh"
            :aria-pressed="locale === 'zh-CN'"
            @click="setLocale('zh-CN')"
          >
            中文
          </button>
          <button
            type="button"
            data-testid="showcase-locale-en"
            :aria-pressed="locale === 'en-US'"
            @click="setLocale('en-US')"
          >
            EN
          </button>
        </div>
        <div class="showcase-switch-group">
          <span>密度</span>
          <button
            type="button"
            data-testid="showcase-density-comfortable"
            :aria-pressed="density === 'comfortable'"
            @click="setDensity('comfortable')"
          >
            舒适
          </button>
          <button
            type="button"
            data-testid="showcase-density-compact"
            :aria-pressed="density === 'compact'"
            @click="setDensity('compact')"
          >
            紧凑
          </button>
        </div>
        <div class="showcase-switch-group">
          <span>主色</span>
          <button
            v-for="item in accentOptions"
            :key="item.value"
            type="button"
            :data-testid="`showcase-accent-${item.value}`"
            :aria-pressed="accent === item.value"
            @click="setAccent(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </header>

    <ShowcaseInventory />
    <ShowcaseControls @track="recordEvent" />
    <ShowcaseStates @track="recordEvent" />
    <ShowcaseBusiness @track="recordEvent" />

    <section class="showcase-section" id="handoff" data-testid="showcase-handoff">
      <h2>移交与测量</h2>
      <div class="showcase-table-wrap">
        <table class="showcase-table" data-testid="showcase-handoff-table">
          <thead>
            <tr>
              <th>接收方</th>
              <th>事项</th>
              <th>约定</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in handoffRows" :key="`${row.owner}:${row.item}`">
              <td>{{ row.owner }}</td>
              <td>{{ row.item }}</td>
              <td>{{ row.detail }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>场景标识（与 ⑥ 对齐）</h3>
      <div class="showcase-table-wrap">
        <table class="showcase-table" data-testid="showcase-scenarios">
          <thead>
            <tr>
              <th>场景 ID</th>
              <th>标题</th>
              <th>状态覆盖</th>
              <th>固定数据来源</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="scenario in scenarios" :key="scenario.id">
              <td class="showcase-code">{{ scenario.id }}</td>
              <td>{{ scenario.title }}</td>
              <td>{{ scenario.stateCoverage }}</td>
              <td>{{ scenario.source }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>样式计算值探针</h3>
      <div class="showcase-table-wrap">
        <table class="showcase-table" data-testid="computed-style-probe">
          <thead>
            <tr>
              <th>探针</th>
              <th>属性</th>
              <th>计算值</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="probe in probeRows" :key="probe.key">
              <tr v-for="item in probe.values" :key="`${probe.key}:${item.property}`">
                <td>{{ probe.label }}</td>
                <td class="showcase-code">{{ item.property }}</td>
                <td class="showcase-code" :data-probe-value="`${probe.key}:${item.property}`">
                  {{ item.value }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <h3>事件计数</h3>
      <div class="showcase-count-grid" data-testid="event-counters">
        <template v-if="eventRows.length">
          <div
            v-for="item in eventRows"
            :key="item.name"
            class="showcase-count"
            :data-event="item.name"
          >
            <span>{{ item.name }}</span>
            <strong>{{ item.count }}</strong>
          </div>
        </template>
        <span v-else class="showcase-muted">暂无交互事件</span>
      </div>
      <div class="showcase-row showcase-probe">
        <el-button size="small" data-testid="reset-events" @click="resetEvents">
          清空计数
        </el-button>
        <span class="showcase-muted">事件仅在当前页面内存累计，不写入存储、不上报。</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { setI18nLocale, type Locale } from '@/locales'
  import { useAppStore } from '@/stores/app'
  import {
    applyThemeAccentToDocument,
    applyThemeToDocument,
    THEME_ACCENTS,
    type ThemeAccent,
    type ThemeMode,
  } from '@/constants/theme'
  import {
    applyContentDensityToDocument,
    type ContentDensityMode,
  } from '@/constants/contentDensity'
  import ShowcaseInventory from './ShowcaseInventory.vue'
  import ShowcaseControls from './ShowcaseControls.vue'
  import ShowcaseStates from './ShowcaseStates.vue'
  import ShowcaseBusiness from './ShowcaseBusiness.vue'
  import {
    SHOWCASE_DATA_VERSION,
    SHOWCASE_HANDOFF_TABLE,
    SHOWCASE_PROBES,
    SHOWCASE_SCENARIOS,
  } from './showcaseData'

  function readUrlState(): {
    theme: ThemeMode
    locale: Locale
    density: ContentDensityMode
    accent: ThemeAccent
  } {
    if (typeof window === 'undefined') {
      return { theme: 'light', locale: 'zh-CN', density: 'comfortable', accent: 'blue' }
    }
    const params = new URLSearchParams(window.location.search)
    const rawAccent = params.get('accent')
    const matchedAccent = THEME_ACCENTS.find((item) => item === rawAccent)
    return {
      theme: params.get('theme') === 'dark' ? 'dark' : 'light',
      locale: params.get('locale') === 'en-US' ? 'en-US' : 'zh-CN',
      density: params.get('density') === 'compact' ? 'compact' : 'comfortable',
      accent: matchedAccent ?? 'blue',
    }
  }

  const accentOptions: { value: ThemeAccent; label: string }[] = [
    { value: 'blue', label: '星岚蓝' },
    { value: 'teal', label: '深海青' },
    { value: 'violet', label: '暮光紫' },
    { value: 'berry', label: '玫瑰莓' },
  ]

  const initialState = readUrlState()
  const theme = ref<ThemeMode>(initialState.theme)
  const density = ref<ContentDensityMode>(initialState.density)
  const accent = ref<ThemeAccent>(initialState.accent)
  const { locale } = useI18n({ useScope: 'global' })
  // 同步生产 app store，避免打开危险确认等复用组件时按系统/历史偏好回写主题或密度。
  const appStore = useAppStore()
  appStore.setTheme(initialState.theme)
  appStore.setContentDensity(initialState.density)
  appStore.setThemeAccent(initialState.accent)
  applyThemeToDocument(initialState.theme)
  applyThemeAccentToDocument(initialState.accent)
  applyContentDensityToDocument(initialState.density)
  setI18nLocale(initialState.locale)

  const dataVersion = SHOWCASE_DATA_VERSION
  const scenarios = SHOWCASE_SCENARIOS
  const handoffRows = SHOWCASE_HANDOFF_TABLE

  const eventCounts = reactive<Record<string, number>>({})
  const eventRows = computed(() => {
    const names = Object.keys(eventCounts)
    names.sort()
    return names.map((name) => ({ name, count: eventCounts[name] ?? 0 }))
  })

  function recordEvent(name: string) {
    eventCounts[name] = (eventCounts[name] ?? 0) + 1
  }

  function resetEvents() {
    const names = Object.keys(eventCounts)
    for (const name of names) delete eventCounts[name]
  }

  function setTheme(next: ThemeMode) {
    theme.value = next
    appStore.setTheme(next)
    applyThemeToDocument(next)
    recordEvent(`control:theme:${next}`)
  }
  function setAccent(next: ThemeAccent) {
    accent.value = next
    appStore.setThemeAccent(next)
    applyThemeAccentToDocument(next)
    recordEvent(`control:accent:${next}`)
  }
  function setLocale(next: Locale) {
    setI18nLocale(next)
    recordEvent(`control:locale:${next}`)
  }
  function setDensity(next: ContentDensityMode) {
    density.value = next
    appStore.setContentDensity(next)
    applyContentDensityToDocument(next)
    recordEvent(`control:density:${next}`)
  }

  interface ProbeValue {
    property: string
    value: string
  }
  interface ProbeRow {
    key: string
    label: string
    values: ProbeValue[]
  }
  const probeRows = ref<ProbeRow[]>([])
  let measureFrame: number | undefined

  function measureProbes() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return
    probeRows.value = SHOWCASE_PROBES.map((probe) => {
      const el = document.querySelector<HTMLElement>(probe.selector)
      const style = el ? window.getComputedStyle(el) : null
      const values = probe.properties.map((property) => ({
        property,
        value: style ? style.getPropertyValue(property).trim() || '—' : 'missing',
      }))
      return { key: probe.key, label: probe.label, values }
    })
  }

  function scheduleMeasure() {
    if (typeof requestAnimationFrame === 'undefined') {
      void nextTick(measureProbes)
      return
    }
    if (measureFrame !== undefined) cancelAnimationFrame(measureFrame)
    measureFrame = requestAnimationFrame(() => {
      measureFrame = undefined
      measureProbes()
    })
  }

  watch([theme, locale, density], async () => {
    await nextTick()
    scheduleMeasure()
  })

  onMounted(() => {
    scheduleMeasure()
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(scheduleMeasure)
    }
  })
  onBeforeUnmount(() => {
    if (measureFrame !== undefined) cancelAnimationFrame(measureFrame)
  })
</script>
