<template>
  <component :is="inHub ? 'div' : PageContainer" class="atc-page">
    <AtomicRuntimePanel
      :schemas="schemas"
      :active-type="activeType"
      @select="onSelectTaskType"
      @refresh="load"
    />

    <section class="atc-panel" :class="{ 'atc-panel--in-hub': inHub }">
      <div v-if="loadError" class="atc__error">
        <el-alert
          type="error"
          show-icon
          :closable="false"
          :title="t('atomicTaskTypeCenter.loadError')"
        >
          <template #default>
            <el-button type="primary" link @click="load">{{ t('common.retry') }}</el-button>
          </template>
        </el-alert>
      </div>

      <el-skeleton v-else-if="loading && schemas.length === 0" :rows="5" animated />

      <EmptyState
        v-else-if="!loading && schemas.length === 0"
        :description="t('atomicTaskTypeCenter.empty')"
        :image-size="80"
      />

      <div v-else-if="currentSchema" :key="currentSchema.taskType" class="atc__pane">
        <div class="atc__workbench">
          <!-- 左栏：参数规格与试配输入一体化工作区（告别左侧重表 + 右侧重复表单的双倍表达） -->
          <section class="atc-card atc-card--primary">
            <header class="atc-card__head">
              <div class="atc-card__title-group">
                <h4 class="atc__section-title">
                  <HelpLabel :tip="t('atomicTaskTypeCenter.atomicTermTip')">
                    {{ t('atomicTaskTypeCenter.sectionParameters') }}
                  </HelpLabel>
                </h4>
                <span class="atc-card__count">{{ currentSchema.parameters.length }}</span>
                <el-tooltip
                  v-if="!currentSchema.enabledByDefault"
                  :content="`${t('atomicTaskTypeCenter.warnDefaultDisabledTitle', { type: currentSchema.taskType })} · ${t('atomicTaskTypeCenter.warnDefaultDisabledBody')}`"
                  placement="top"
                  :show-after="120"
                  :trigger-keys="[]"
                >
                  <el-tag
                    size="small"
                    type="warning"
                    effect="plain"
                    tabindex="0"
                    class="atc-toolbar__disabled-tag"
                  >
                    <TriangleAlert :size="12" aria-hidden="true" />
                    <span>{{ t('atomicTaskTypeCenter.tagDefaultDisabled') }}</span>
                  </el-tag>
                </el-tooltip>
              </div>
              <div class="atc__form-actions">
                <el-popover
                  trigger="click"
                  placement="bottom-end"
                  :width="440"
                  :teleported="true"
                  popper-class="atc-json-popover"
                >
                  <template #reference>
                    <el-button
                      size="small"
                      plain
                      :disabled="preparedDraft(currentSchema).invalidFields.length > 0"
                    >
                      <Braces :size="13" class="atc-btn-icon" aria-hidden="true" />
                      <span>{{ t('atomicTaskTypeCenter.btnPreviewJson') }}</span>
                      <span v-if="draftFieldCount(currentSchema) > 0" class="atc-btn-badge">
                        {{ draftFieldCount(currentSchema) }}
                      </span>
                    </el-button>
                  </template>
                  <div class="atc-json-popover__body">
                    <div class="atc-json-popover__head">
                      <span class="atc-json-popover__title">
                        {{ t('atomicTaskTypeCenter.tryFormHintTitle') }}
                      </span>
                      <span class="atc-json-popover__hint">
                        {{ t('atomicTaskTypeCenter.sectionTryForm') }}
                      </span>
                    </div>
                    <JsonPreview
                      v-if="preparedDraft(currentSchema).invalidFields.length === 0"
                      :data="preparedDraft(currentSchema).parameters"
                    />
                  </div>
                </el-popover>

                <el-tooltip
                  :content="t('atomicTaskTypeCenter.btnCopyJson')"
                  placement="top"
                  :show-after="120"
                  :trigger-keys="[]"
                >
                  <el-button
                    size="small"
                    plain
                    :disabled="preparedDraft(currentSchema).invalidFields.length > 0"
                    :aria-label="t('atomicTaskTypeCenter.btnCopyJson')"
                    @click="copyDraftJson(currentSchema)"
                  >
                    <Copy :size="13" aria-hidden="true" />
                  </el-button>
                </el-tooltip>

                <el-button
                  size="small"
                  :disabled="isDraftEmpty(currentSchema.taskType)"
                  @click="resetDraft(currentSchema.taskType)"
                >
                  {{ t('common.reset') }}
                </el-button>
              </div>
            </header>

            <div class="atc-card__body">
              <SensitiveFieldAlert
                :value="draftSnapshots[currentSchema.taskType] ?? {}"
                :exempt-paths="currentSchema.taskType === 'http' ? ['auth'] : []"
              />
              <el-alert
                v-if="preparedDraft(currentSchema).invalidFields.length > 0"
                type="warning"
                :closable="false"
                show-icon
                class="atc__inline-alert"
                :title="
                  t('atomicTaskTypeCenter.savedConfigInvalidParameterTypes', {
                    fields: preparedDraft(currentSchema).invalidFields.join(', '),
                  })
                "
              />

              <EmptyState
                v-if="currentSchema.parameters.length === 0"
                :description="t('atomicTaskTypeCenter.parametersEmpty')"
                :image-size="60"
              />

              <el-form
                v-else
                :model="getDraft(currentSchema.taskType)"
                size="small"
                class="atc__form atc-spec-list"
              >
                <el-form-item
                  v-for="p in orderedDraftParameters(currentSchema)"
                  :key="p.name"
                  :label="p.name"
                  class="atc-spec-row"
                  :class="{
                    'atc-spec-row--multiline': isTextareaParam(currentSchema.taskType, p),
                  }"
                >
                  <template #label>
                    <div class="atc-spec__meta">
                      <div class="atc-spec__meta-head">
                        <CopyableText :text="String(p.name)" class="atc-spec__name" />
                        <span class="atc-spec__type">{{ p.type }}</span>
                        <span
                          class="atc-spec__req"
                          :class="p.required ? 'is-required' : 'is-optional'"
                        >
                          {{
                            p.required
                              ? t('atomicTaskTypeCenter.requiredYes')
                              : t('atomicTaskTypeCenter.requiredNo')
                          }}
                        </span>
                      </div>
                      <p v-if="paramDescription(currentSchema.taskType, p)" class="atc-spec__desc">
                        {{ paramDescription(currentSchema.taskType, p) }}
                      </p>
                    </div>
                  </template>

                  <div class="atc-spec__control">
                    <div
                      v-if="p.type === 'boolean'"
                      class="atc-bool-segment"
                      role="radiogroup"
                      :aria-label="p.name"
                    >
                      <button
                        type="button"
                        role="radio"
                        class="atc-bool-segment__btn"
                        :class="{
                          'is-active':
                            getDraftBoolean(currentSchema.taskType, p.name) === undefined,
                        }"
                        :aria-checked="
                          getDraftBoolean(currentSchema.taskType, p.name) === undefined
                        "
                        @click="clearDraftField(currentSchema.taskType, p.name)"
                      >
                        {{ t('atomicTaskTypeCenter.boolDefault') }}
                      </button>
                      <button
                        type="button"
                        role="radio"
                        class="atc-bool-segment__btn is-true"
                        :class="{
                          'is-active': getDraftBoolean(currentSchema.taskType, p.name) === true,
                        }"
                        :aria-checked="getDraftBoolean(currentSchema.taskType, p.name) === true"
                        @click="setCurrentDraftValue(p.name, true)"
                      >
                        {{ t('atomicTaskTypeCenter.boolTrue') }}
                      </button>
                      <button
                        type="button"
                        role="radio"
                        class="atc-bool-segment__btn is-false"
                        :class="{
                          'is-active': getDraftBoolean(currentSchema.taskType, p.name) === false,
                        }"
                        :aria-checked="getDraftBoolean(currentSchema.taskType, p.name) === false"
                        @click="setCurrentDraftValue(p.name, false)"
                      >
                        {{ t('atomicTaskTypeCenter.boolFalse') }}
                      </button>
                    </div>
                    <el-input-number
                      v-else-if="p.type === 'integer' || p.type === 'number'"
                      :model-value="getDraftNumber(currentSchema.taskType, p.name)"
                      controls-position="right"
                      class="atc__num"
                      @update:model-value="(value: unknown) => setCurrentDraftValue(p.name, value)"
                    />
                    <el-input
                      v-else
                      :model-value="getDraftText(currentSchema.taskType, p.name)"
                      :type="isTextareaParam(currentSchema.taskType, p) ? 'textarea' : 'text'"
                      :autosize="
                        isTextareaParam(currentSchema.taskType, p)
                          ? {
                              minRows: currentSchema.taskType === 'sql' && p.name === 'sql' ? 2 : 1,
                              maxRows: 4,
                            }
                          : false
                      "
                      :placeholder="paramPlaceholder(currentSchema.taskType, p)"
                      @update:model-value="(value: unknown) => setCurrentDraftValue(p.name, value)"
                    />
                  </div>
                </el-form-item>
              </el-form>
            </div>
          </section>

          <!-- 右栏：租户已保存配置 + 安全策略清单 + 智能按需展开的 JSON 预览 -->
          <div class="atc__rail">
            <section
              v-if="canManageSavedConfigs"
              class="atc-card atc-card--compact atc__saved-config"
            >
              <header class="atc-card__head">
                <div class="atc-card__title-group">
                  <h4 class="atc__section-title">
                    <HelpLabel :tip="t('atomicTaskTypeCenter.savedConfigHint')">
                      {{ t('atomicTaskTypeCenter.sectionSavedConfigs') }}
                    </HelpLabel>
                  </h4>
                  <span v-if="savedConfigs.length > 0" class="atc-card__count">
                    {{ savedConfigs.length }}
                  </span>
                </div>
              </header>
              <div class="atc-card__body atc-card__body--padded atc__saved-config-body">
                <el-alert
                  v-if="!tenant.tenantId"
                  type="info"
                  :closable="false"
                  :title="t('atomicTaskTypeCenter.savedConfigTenantRequired')"
                />
                <template v-else>
                  <el-alert
                    v-if="savedConfigLoadError"
                    type="error"
                    show-icon
                    :closable="false"
                    :title="t('atomicTaskTypeCenter.savedConfigLoadError')"
                  >
                    <template #default>
                      <el-button type="primary" link @click="loadSavedConfigs()">
                        {{ t('common.retry') }}
                      </el-button>
                    </template>
                  </el-alert>
                  <div class="atc__saved-config-row">
                    <el-select
                      v-model="selectedSavedConfigId"
                      size="small"
                      :loading="savedConfigLoading"
                      :placeholder="t('atomicTaskTypeCenter.savedConfigSelectPlaceholder')"
                      :aria-label="t('atomicTaskTypeCenter.savedConfigSelectPlaceholder')"
                      clearable
                      class="atc__saved-config-select"
                    >
                      <el-option
                        v-for="item in savedConfigs"
                        :key="String(item.id)"
                        :label="item.name"
                        :value="String(item.id)"
                      />
                    </el-select>
                    <el-button
                      size="small"
                      plain
                      class="atc__saved-config-action-btn"
                      :disabled="!selectedSavedConfigId"
                      @click="applySavedConfig(currentSchema.taskType)"
                    >
                      {{ t('atomicTaskTypeCenter.savedConfigApply') }}
                    </el-button>
                  </div>
                  <div class="atc__saved-config-save-row">
                    <el-input
                      v-model="savedConfigName"
                      size="small"
                      class="atc__saved-config-form"
                      maxlength="128"
                      show-word-limit
                      :aria-label="t('atomicTaskTypeCenter.savedConfigName')"
                      :placeholder="t('atomicTaskTypeCenter.savedConfigNamePlaceholder')"
                    />
                    <el-button
                      size="small"
                      type="primary"
                      class="atc__saved-config-action-btn"
                      :loading="savedConfigSaving"
                      :disabled="!canSaveCurrentConfig"
                      @click="saveCurrentConfig(currentSchema.taskType)"
                    >
                      {{ t('atomicTaskTypeCenter.savedConfigSave') }}
                    </el-button>
                  </div>
                </template>
              </div>
            </section>

            <section class="atc-card atc-card--gates">
              <header class="atc-card__head">
                <div class="atc-card__title-group">
                  <ShieldCheck :size="14" class="atc-card__head-icon" aria-hidden="true" />
                  <h4 class="atc__section-title">
                    {{ t('atomicTaskTypeCenter.sectionSecurity') }}
                  </h4>
                  <span class="atc-card__count">{{ currentSchema.securityGates.length }}</span>
                </div>
              </header>
              <div class="atc-card__body">
                <p v-if="currentSchema.securityGates.length === 0" class="atc-gate-empty">
                  {{ t('atomicTaskTypeCenter.securityEmpty') }}
                </p>
                <dl v-else class="atc-gate-list">
                  <div
                    v-for="gate in currentSchema.securityGates"
                    :key="gate.field"
                    class="atc-gate-item"
                  >
                    <dt class="atc-gate-item__field">
                      <CopyableText :text="String(gate.field)" class="atc-gate-item__code" />
                    </dt>
                    <dd class="atc-gate-item__meaning">
                      {{
                        tOr(
                          `atomicTaskTypeCenter.gateMeaning.${currentSchema.taskType}.${gate.field}`,
                          gate.meaning,
                        )
                      }}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  </component>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import CopyableText from '@/components/common/CopyableText.vue'
  import AtomicRuntimePanel from './components/AtomicRuntimePanel.vue'
  import { ref, reactive, computed, inject, watch, onUnmounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { copyText } from '@/utils/clipboard'
  import { parseJsonSafe } from '@/utils/safeJson'
  import { ElMessage } from 'element-plus'
  import { Braces, Copy, ShieldCheck, TriangleAlert } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import SensitiveFieldAlert from '@/components/common/SensitiveFieldAlert.vue'
  import { listAtomicTaskTypeSchemas, type AtomicTaskTypeSchema } from '@/api/atomicTaskTypes'
  import { atomicTaskConfigsApi, type AtomicTaskConfig } from '@/api/atomicTaskConfigs'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { detectSensitiveKeys } from '@/utils/sensitiveKeys'
  import { prepareAtomicTaskConfig } from './atomicTaskConfigDraft'

  const { t, te } = useI18n({ useScope: 'global' })
  const inHub = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null) != null
  const auth = useAuthStore()
  const tenant = useTenantStore()

  // 后端 schema 字段为中文字面量;若 FE 存在对应 i18n 覆盖 key 则用之,否则回退原始 BE 值。
  function tOr(key: string, fallback: string): string {
    return te(key) ? t(key) : fallback
  }

  const schemas = ref<AtomicTaskTypeSchema[]>([])
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const activeType = ref<string>('')

  function isTextareaParam(taskType: string, param: { name: string; type: string }): boolean {
    return (
      param.type === 'list' ||
      param.type === 'map' ||
      (taskType === 'sql' && param.name === 'sql') ||
      (taskType === 'http' && param.name === 'body')
    )
  }

  function isLargeBodyParam(taskType: string, param: { name: string; type: string }): boolean {
    return (
      (taskType === 'sql' && param.name === 'sql') || (taskType === 'http' && param.name === 'body')
    )
  }

  // 必填参数优先置顶，其次按后端声明顺序，避免用户在长参数列表中遗漏必填项
  function orderedDraftParameters(schema: AtomicTaskTypeSchema) {
    const required = schema.parameters.filter((p) => p.required)
    const optionalRegular = schema.parameters.filter(
      (p) => !p.required && !isLargeBodyParam(schema.taskType, p),
    )
    const optionalLarge = schema.parameters.filter(
      (p) => !p.required && isLargeBodyParam(schema.taskType, p),
    )
    return [...required, ...optionalRegular, ...optionalLarge]
  }

  function paramDescription(
    taskType: string,
    param: { name: string; description: string },
  ): string {
    return tOr(`atomicTaskTypeCenter.paramDesc.${taskType}.${param.name}`, param.description) || ''
  }

  function paramPlaceholder(
    taskType: string,
    param: { name: string; type: string; required: boolean; description: string },
  ): string {
    if (param.type === 'list') return '[]'
    if (param.type === 'map') return '{}'
    const desc = paramDescription(taskType, param)
    if (desc) return desc
    return param.required ? t('common.required') : t('common.optional')
  }

  function onSelectTaskType(next: string) {
    activeType.value = next
  }

  const savedConfigs = ref<AtomicTaskConfig[]>([])
  const savedConfigLoading = ref(false)
  const savedConfigLoadError = ref(false)
  const savedConfigSaving = ref(false)
  const savedConfigName = ref('')
  const selectedSavedConfigId = ref('')
  let savedConfigRequestId = 0
  // 每个 taskType 维护一份独立 draft;切 tab 不丢
  const drafts = reactive<Record<string, Record<string, unknown>>>({})
  const canManageSavedConfigs = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const { writesFrozen } = useWriteAvailability()
  const currentSensitivePaths = computed(() => {
    const taskType = activeType.value
    return detectSensitiveKeys(getDraft(taskType), {
      exemptPaths: taskType === 'http' ? ['auth'] : [],
    })
  })
  const canSaveCurrentConfig = computed(
    () =>
      canManageSavedConfigs.value &&
      !writesFrozen.value &&
      Boolean(tenant.tenantId.trim()) &&
      Boolean(savedConfigName.value.trim()) &&
      currentSensitivePaths.value.length === 0 &&
      !savedConfigSaving.value,
  )

  function getDraft(taskType: string) {
    if (!drafts[taskType]) drafts[taskType] = {}
    return drafts[taskType]
  }

  function getDraftBoolean(taskType: string, name: string): boolean | undefined {
    const value = getDraft(taskType)[name]
    return typeof value === 'boolean' ? value : undefined
  }

  function getDraftNumber(taskType: string, name: string): number | null | undefined {
    const value = getDraft(taskType)[name]
    return typeof value === 'number' || value === null ? value : undefined
  }

  function getDraftText(taskType: string, name: string): string | undefined {
    const value = getDraft(taskType)[name]
    if (typeof value === 'string') return value
    if (Array.isArray(value) || (value !== null && typeof value === 'object')) {
      return JSON.stringify(value)
    }
    return undefined
  }

  function setDraftValue(taskType: string, name: string, value: unknown) {
    const isDraftScalarValue =
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null
    if (isDraftScalarValue) {
      getDraft(taskType)[name] = value
    }
  }

  // Debounced snapshot for SensitiveFieldAlert（通过响应式 watch 防抖更新，禁止在模板渲染期写状态）。
  const draftSnapshots = reactive<Record<string, Record<string, unknown>>>({})
  const snapshotTimers: Record<string, ReturnType<typeof setTimeout>> = {}

  function scheduleDraftSnapshot(taskType: string) {
    if (!taskType) return
    if (snapshotTimers[taskType]) clearTimeout(snapshotTimers[taskType])
    snapshotTimers[taskType] = setTimeout(() => {
      delete snapshotTimers[taskType]
      const live = drafts[taskType] ?? {}
      try {
        const serializedSnapshot = JSON.stringify(live)
        // json-parse-safe: 本地表单草稿 JSON.stringify 往返深拷贝，不含 64 位雪花 ID
        const plainSnapshot = JSON.parse(serializedSnapshot)
        draftSnapshots[taskType] = plainSnapshot
      } catch {
        draftSnapshots[taskType] = { ...live }
      }
    }, 200)
  }

  onUnmounted(() => {
    for (const k of Object.keys(snapshotTimers)) clearTimeout(snapshotTimers[k])
  })

  function resetDraft(taskType: string) {
    drafts[taskType] = {}
  }

  function isDraftEmpty(taskType: string): boolean {
    const draft = drafts[taskType]
    if (!draft) return true
    return Object.values(draft).every((v) => v === undefined || v === null || v === '')
  }

  function clearDraftField(taskType: string, name: string) {
    delete getDraft(taskType)[name]
  }

  const currentSchema = computed<AtomicTaskTypeSchema | null>(
    () =>
      schemas.value.find((item) => item.taskType === activeType.value) ?? schemas.value[0] ?? null,
  )

  watch(
    () => {
      const taskType = currentSchema.value?.taskType
      return taskType ? drafts[taskType] : undefined
    },
    () => {
      const taskType = currentSchema.value?.taskType
      if (taskType) scheduleDraftSnapshot(taskType)
    },
    { deep: true },
  )

  function setCurrentDraftValue(paramName: string, value: unknown) {
    if (!currentSchema.value) return
    setDraftValue(currentSchema.value.taskType, paramName, value)
  }

  function preparedDraft(schema: AtomicTaskTypeSchema) {
    return prepareAtomicTaskConfig(schema, getDraft(schema.taskType))
  }

  function draftFieldCount(schema: AtomicTaskTypeSchema): number {
    return Object.keys(preparedDraft(schema).parameters).length
  }

  async function copyDraftJson(schema: AtomicTaskTypeSchema) {
    const prepared = preparedDraft(schema)
    if (prepared.invalidFields.length > 0) return
    try {
      const ok = await copyText(JSON.stringify(prepared.parameters, null, 2))
      if (ok) {
        ElMessage.success(t('atomicTaskTypeCenter.copySuccess'))
      } else {
        ElMessage.error(t('atomicTaskTypeCenter.copyFailed'))
      }
    } catch {
      ElMessage.error(t('atomicTaskTypeCenter.copyFailed'))
    }
  }

  let schemaLoadSeq = 0
  async function load() {
    const seq = ++schemaLoadSeq
    loading.value = true
    loadError.value = null
    try {
      const list = await listAtomicTaskTypeSchemas()
      if (seq !== schemaLoadSeq) return
      schemas.value = list
      const prevActive = activeType.value
      let nextActive = prevActive
      if (list.length === 0) {
        nextActive = ''
      } else if (!prevActive || !list.some((item) => item.taskType === prevActive)) {
        nextActive = list[0].taskType
      }
      activeType.value = nextActive
      // activeType 发生变化时会由 watch(activeType) 触发 loadSavedConfigs，避免首屏双发
      if (nextActive && nextActive === prevActive) {
        await loadSavedConfigs(nextActive)
      }
    } catch (err) {
      if (seq === schemaLoadSeq) loadError.value = err
    } finally {
      if (seq === schemaLoadSeq) loading.value = false
    }
  }

  async function loadSavedConfigs(taskType = activeType.value, tenantId = tenant.tenantId) {
    const requestId = ++savedConfigRequestId
    selectedSavedConfigId.value = ''
    savedConfigs.value = []
    savedConfigLoadError.value = false
    if (!tenantId || !taskType || !canManageSavedConfigs.value) {
      savedConfigLoading.value = false
      return
    }
    savedConfigLoading.value = true
    try {
      const result = await atomicTaskConfigsApi.list(tenantId, taskType)
      if (
        requestId !== savedConfigRequestId ||
        tenant.tenantId !== tenantId ||
        activeType.value !== taskType
      ) {
        return
      }
      savedConfigs.value = result ?? []
    } catch {
      if (
        requestId === savedConfigRequestId &&
        tenant.tenantId === tenantId &&
        activeType.value === taskType
      ) {
        savedConfigLoadError.value = true
      }
    } finally {
      if (requestId === savedConfigRequestId) savedConfigLoading.value = false
    }
  }

  function applySavedConfig(taskType: string) {
    const selected = savedConfigs.value.find(
      (item) => String(item.id) === selectedSavedConfigId.value,
    )
    if (!selected || selected.taskType !== taskType || selected.tenantId !== tenant.tenantId) return
    try {
      const parsed: unknown = parseJsonSafe(selected.parameters)
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('invalid parameters')
      }
      const sensitivePaths = detectSensitiveKeys(parsed, {
        exemptPaths: taskType === 'http' ? ['auth'] : [],
      })
      if (sensitivePaths.length > 0) {
        ElMessage.error(t('atomicTaskTypeCenter.savedConfigContainsSensitiveFields'))
        return
      }
      const schema = schemas.value.find((item) => item.taskType === taskType)
      if (!schema) throw new Error('unknown task type')
      const prepared = prepareAtomicTaskConfig(schema, parsed as Record<string, unknown>)
      if (prepared.invalidFields.length > 0) throw new Error('invalid parameters')
      if (prepared.inlineCredentialFields.length > 0) {
        ElMessage.error(t('atomicTaskTypeCenter.savedConfigContainsSensitiveFields'))
        return
      }
      drafts[taskType] = prepared.parameters
      ElMessage.success(t('atomicTaskTypeCenter.savedConfigApplied'))
    } catch {
      ElMessage.error(t('atomicTaskTypeCenter.savedConfigInvalid'))
    }
  }

  async function saveCurrentConfig(taskType: string) {
    const tenantId = tenant.tenantId.trim()
    const name = savedConfigName.value.trim()
    if (!tenantId || !name || !canSaveCurrentConfig.value) return
    const schema = schemas.value.find((item) => item.taskType === taskType)
    if (!schema) return
    const prepared = prepareAtomicTaskConfig(schema, getDraft(taskType))
    if (prepared.invalidFields.length > 0) {
      ElMessage.error(
        t('atomicTaskTypeCenter.savedConfigInvalidParameterTypes', {
          fields: prepared.invalidFields.join(', '),
        }),
      )
      return
    }
    if (prepared.inlineCredentialFields.length > 0) {
      ElMessage.error(t('atomicTaskTypeCenter.savedConfigContainsSensitiveFields'))
      return
    }
    const parameters = prepared.parameters
    if (
      detectSensitiveKeys(parameters, {
        exemptPaths: taskType === 'http' ? ['auth'] : [],
      }).length > 0
    ) {
      ElMessage.error(t('atomicTaskTypeCenter.savedConfigContainsSensitiveFields'))
      return
    }
    savedConfigSaving.value = true
    try {
      await atomicTaskConfigsApi.create({ tenantId, taskType, name, parameters })
      if (tenant.tenantId !== tenantId || activeType.value !== taskType) return
      savedConfigName.value = ''
      ElMessage.success(t('atomicTaskTypeCenter.savedConfigCreated'))
      await loadSavedConfigs(taskType, tenantId)
    } catch {
      if (tenant.tenantId === tenantId && activeType.value === taskType) {
        ElMessage.error(t('atomicTaskTypeCenter.savedConfigCreateError'))
      }
    } finally {
      savedConfigSaving.value = false
    }
  }

  watch(activeType, (taskType) => {
    void loadSavedConfigs(taskType)
  })
  watch(
    () => tenant.tenantId,
    (tenantId) => {
      if (tenantId) return
      savedConfigRequestId += 1
      savedConfigs.value = []
      selectedSavedConfigId.value = ''
      savedConfigLoadError.value = false
      savedConfigLoading.value = false
    },
  )
  useTenantReload(() => loadSavedConfigs())

  void load()
</script>

<style scoped src="./AtomicTaskTypeCenter.css"></style>
