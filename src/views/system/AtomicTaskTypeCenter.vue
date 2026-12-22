<template>
  <PageContainer class="atc-page">
    <AtomicRuntimePanel />

    <section class="atc-panel" :class="{ 'atc-panel--in-hub': inHub }">
      <div class="atc-toolbar">
        <div class="atc-toolbar__left">
          <StatusSegment
            v-if="schemas.length > 0"
            role-mode="tablist"
            :model-value="activeType"
            :items="taskTypeSegmentItems"
            :aria-label="t('atomicTaskTypeCenter.introTitle')"
            @update:model-value="onSelectTaskType"
          />
          <h3 v-else class="atc__card-title">{{ t('atomicTaskTypeCenter.introTitle') }}</h3>
          <el-tooltip
            :content="t('atomicTaskTypeCenter.introBody')"
            placement="bottom-start"
            :show-after="120"
            :trigger-keys="[]"
          >
            <button
              type="button"
              class="atc__info-btn"
              :aria-label="t('atomicTaskTypeCenter.introBody')"
            >
              <Info :size="14" aria-hidden="true" />
            </button>
          </el-tooltip>
        </div>

        <div class="atc-toolbar__right">
          <code v-if="currentSchema" class="atc-toolbar__code">{{ currentSchema.taskType }}</code>
          <el-tag
            v-if="currentSchema && !currentSchema.enabledByDefault"
            size="small"
            type="warning"
            effect="plain"
          >
            {{ t('atomicTaskTypeCenter.tagDefaultDisabled') }}
          </el-tag>
          <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
            <el-button
              size="small"
              class="query-icon-btn"
              :icon="Refresh"
              :loading="loading"
              :aria-label="t('common.refresh')"
              @click="load"
            />
          </el-tooltip>
        </div>
      </div>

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
        <el-alert
          v-if="!currentSchema.enabledByDefault"
          type="warning"
          :closable="false"
          show-icon
          class="atc__pane-alert"
          :title="
            t('atomicTaskTypeCenter.warnDefaultDisabledTitle', { type: currentSchema.taskType })
          "
        >
          <template #default>
            {{ t('atomicTaskTypeCenter.warnDefaultDisabledBody') }}
          </template>
        </el-alert>

        <div class="atc__workbench">
          <div class="atc__col">
            <div class="atc__section-head">
              <h4 class="atc__section-title">
                <HelpLabel :tip="t('atomicTaskTypeCenter.atomicTermTip')">
                  {{ t('atomicTaskTypeCenter.sectionParameters') }}
                </HelpLabel>
              </h4>
            </div>
            <el-table
              :data="currentSchema.parameters"
              border
              stripe
              size="small"
              :empty-text="t('atomicTaskTypeCenter.parametersEmpty')"
              class="atc__table console-table detail-table"
            >
              <el-table-column
                prop="name"
                :label="t('atomicTaskTypeCenter.colParamName')"
                width="160"
              >
                <template #default="{ row }">
                  <CopyableText v-if="row.name" :text="String(row.name)" />
                  <span v-else class="cell-empty">—</span>
                </template>
              </el-table-column>
              <el-table-column
                prop="type"
                :label="t('atomicTaskTypeCenter.colParamType')"
                width="104"
                align="center"
              >
                <template #default="{ row }">
                  <el-tag size="small" effect="plain">{{ row.type }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column
                :label="t('atomicTaskTypeCenter.colParamRequired')"
                width="64"
                align="center"
              >
                <template #default="{ row }">
                  <el-tag v-if="row.required" size="small" type="danger" effect="plain">
                    {{ t('atomicTaskTypeCenter.requiredYes') }}
                  </el-tag>
                  <span v-else class="muted">{{ t('atomicTaskTypeCenter.requiredNo') }}</span>
                </template>
              </el-table-column>
              <el-table-column
                prop="description"
                :label="t('atomicTaskTypeCenter.colParamDescription')"
                min-width="150"
              >
                <template #default="{ row }">
                  <CopyableText
                    :text="
                      tOr(
                        `atomicTaskTypeCenter.paramDesc.${currentSchema.taskType}.${row.name}`,
                        row.description,
                      ) || ''
                    "
                    :copyable="false"
                  />
                </template>
              </el-table-column>
            </el-table>

            <div class="atc__section-head atc__section-head--spaced">
              <h4 class="atc__section-title">
                {{ t('atomicTaskTypeCenter.sectionSecurity') }}
              </h4>
            </div>
            <el-table
              :data="currentSchema.securityGates"
              border
              stripe
              size="small"
              :empty-text="t('atomicTaskTypeCenter.securityEmpty')"
              class="atc__table atc__table--fill console-table detail-table"
            >
              <el-table-column
                prop="field"
                :label="t('atomicTaskTypeCenter.colSecurityField')"
                width="176"
              >
                <template #default="{ row }">
                  <code>{{ row.field }}</code>
                </template>
              </el-table-column>
              <el-table-column
                prop="meaning"
                :label="t('atomicTaskTypeCenter.colSecurityMeaning')"
                min-width="160"
              >
                <template #default="{ row }">
                  <CopyableText
                    :text="
                      tOr(
                        `atomicTaskTypeCenter.gateMeaning.${currentSchema.taskType}.${row.field}`,
                        row.meaning,
                      ) || ''
                    "
                    :copyable="false"
                  />
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div class="atc__col">
            <div class="atc__section-head">
              <h4 class="atc__section-title">
                <HelpLabel :tip="t('atomicTaskTypeCenter.tryFormHintBody')">
                  {{ t('atomicTaskTypeCenter.sectionTryForm') }}
                </HelpLabel>
              </h4>
              <div class="atc__form-actions button-row--gap">
                <el-button
                  size="small"
                  plain
                  :icon="DocumentCopy"
                  :disabled="preparedDraft(currentSchema).invalidFields.length > 0"
                  @click="copyJson(currentSchema)"
                >
                  {{ t('atomicTaskTypeCenter.btnCopyJson') }}
                </el-button>
                <el-button size="small" @click="resetDraft(currentSchema.taskType)">
                  {{ t('common.reset') }}
                </el-button>
              </div>
            </div>
            <SensitiveFieldAlert
              :value="getDraftDebounced(currentSchema.taskType)"
              :exempt-paths="currentSchema.taskType === 'http' ? ['auth'] : []"
            />
            <el-form
              :model="getDraft(currentSchema.taskType)"
              label-position="top"
              size="small"
              class="atc__form"
            >
              <el-form-item v-for="p in currentSchema.parameters" :key="p.name" :label="p.name">
                <el-switch
                  v-if="p.type === 'boolean'"
                  :model-value="getDraftBoolean(currentSchema.taskType, p.name)"
                  @update:model-value="(value: unknown) => setCurrentDraftValue(p.name, value)"
                />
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
                  :type="
                    p.type === 'list' ||
                    p.type === 'map' ||
                    (currentSchema.taskType === 'sql' && p.name === 'sql') ||
                    (currentSchema.taskType === 'http' && p.name === 'body')
                      ? 'textarea'
                      : 'text'
                  "
                  :rows="2"
                  :placeholder="
                    p.type === 'list'
                      ? '[]'
                      : p.type === 'map'
                        ? '{}'
                        : p.required
                          ? t('common.required')
                          : t('common.optional')
                  "
                  @update:model-value="(value: unknown) => setCurrentDraftValue(p.name, value)"
                />
                <div v-if="p.description" class="atc__field-hint">
                  {{
                    tOr(
                      `atomicTaskTypeCenter.paramDesc.${currentSchema.taskType}.${p.name}`,
                      p.description,
                    )
                  }}
                </div>
              </el-form-item>
            </el-form>
            <el-alert
              v-if="preparedDraft(currentSchema).invalidFields.length > 0"
              type="warning"
              :closable="false"
              show-icon
              :title="
                t('atomicTaskTypeCenter.savedConfigInvalidParameterTypes', {
                  fields: preparedDraft(currentSchema).invalidFields.join(', '),
                })
              "
            />
            <JsonPreview v-else :data="preparedDraft(currentSchema).parameters" />

            <section v-if="canManageSavedConfigs" class="atc__saved-config">
              <div class="atc__section-head">
                <h4 class="atc__section-title">
                  {{ t('atomicTaskTypeCenter.sectionSavedConfigs') }}
                </h4>
              </div>
              <p class="atc__saved-config-hint">
                {{ t('atomicTaskTypeCenter.savedConfigHint') }}
              </p>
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
                    :disabled="!selectedSavedConfigId"
                    @click="applySavedConfig(currentSchema.taskType)"
                  >
                    {{ t('atomicTaskTypeCenter.savedConfigApply') }}
                  </el-button>
                </div>
                <div class="atc__saved-config-save-row">
                  <el-form label-position="top" size="small" class="atc__saved-config-form">
                    <el-form-item :label="t('atomicTaskTypeCenter.savedConfigName')">
                      <el-input
                        v-model="savedConfigName"
                        maxlength="128"
                        show-word-limit
                        :placeholder="t('atomicTaskTypeCenter.savedConfigNamePlaceholder')"
                      />
                    </el-form-item>
                  </el-form>
                  <el-button
                    size="small"
                    type="primary"
                    class="atc__saved-config-save-btn"
                    :loading="savedConfigSaving"
                    :disabled="!canSaveCurrentConfig"
                    @click="saveCurrentConfig(currentSchema.taskType)"
                  >
                    {{ t('atomicTaskTypeCenter.savedConfigSave') }}
                  </el-button>
                </div>
              </template>
            </section>
          </div>
        </div>
      </div>
    </section>
  </PageContainer>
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
  import { Info, RefreshCw as Refresh, Copy as DocumentCopy } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import SensitiveFieldAlert from '@/components/common/SensitiveFieldAlert.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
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
  const taskTypeSegmentItems = computed<StatusSegmentItem[]>(() =>
    schemas.value.map((item) => ({
      value: item.taskType,
      label: tOr(`atomicTaskTypeCenter.typeLabel.${item.taskType}`, item.displayName),
      tone: item.enabledByDefault ? 'neutral' : 'warning',
    })),
  )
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

  // Debounced snapshot for SensitiveFieldAlert(避免每字符触发递归扫描)。
  // 200ms 内多次改动只跑最后一次。snapshot 是 plain object,scan 端只 read,不会 触发 reactivity 反复重算。
  const draftSnapshots = reactive<Record<string, Record<string, unknown>>>({})
  const snapshotTimers: Record<string, ReturnType<typeof setTimeout>> = {}

  function getDraftDebounced(taskType: string): Record<string, unknown> {
    if (!draftSnapshots[taskType]) draftSnapshots[taskType] = {}
    // 触发对应 draft 的 reactivity 读取,使 effect 在 draft 改动时重跑(被 caller computed 包裹)
    const live = getDraft(taskType)
    if (snapshotTimers[taskType]) clearTimeout(snapshotTimers[taskType])
    snapshotTimers[taskType] = setTimeout(() => {
      // 浅拷贝 + JSON 序列化往返,确保 snapshot 是纯净对象(去 proxy)
      try {
        const serializedSnapshot = JSON.stringify(live)
        // json-parse-safe: 本地表单草稿 JSON.stringify 往返深拷贝，不含 64 位雪花 ID
        const plainSnapshot = JSON.parse(serializedSnapshot)
        draftSnapshots[taskType] = plainSnapshot
      } catch {
        draftSnapshots[taskType] = { ...live }
      }
    }, 200)
    return draftSnapshots[taskType]
  }

  onUnmounted(() => {
    for (const k of Object.keys(snapshotTimers)) clearTimeout(snapshotTimers[k])
  })

  function resetDraft(taskType: string) {
    drafts[taskType] = {}
  }

  const currentSchema = computed<AtomicTaskTypeSchema | null>(
    () =>
      schemas.value.find((item) => item.taskType === activeType.value) ?? schemas.value[0] ?? null,
  )

  function setCurrentDraftValue(paramName: string, value: unknown) {
    if (!currentSchema.value) return
    setDraftValue(currentSchema.value.taskType, paramName, value)
  }

  function preparedDraft(schema: AtomicTaskTypeSchema) {
    return prepareAtomicTaskConfig(schema, getDraft(schema.taskType))
  }

  async function copyJson(schema: AtomicTaskTypeSchema) {
    const prepared = preparedDraft(schema)
    if (prepared.invalidFields.length > 0) return
    const text = JSON.stringify(prepared.parameters, null, 2)
    const ok = await copyText(text)
    if (ok) ElMessage.success(t('atomicTaskTypeCenter.copySuccess'))
    else ElMessage.warning(t('atomicTaskTypeCenter.copyFailed'))
  }

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      const list = await listAtomicTaskTypeSchemas()
      schemas.value = list
      if (list.length > 0 && !activeType.value) {
        activeType.value = list[0].taskType
      }
      if (activeType.value) await loadSavedConfigs(activeType.value)
    } catch (err) {
      loadError.value = err
    } finally {
      loading.value = false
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
    if (taskType) void loadSavedConfigs(taskType)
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

<style scoped>
  .atc-page {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .atc-panel {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    padding: 12px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  /* 嵌入 PlatformSettingsHub 时去双重外卡片壳与顶空隙，使顶部操作条与其它页签筛选条严格同轴 */
  .atc-panel--in-hub {
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
  }

  .atc-toolbar {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: var(--query-pad-y, 5px) var(--query-pad-x, 10px);
    margin-bottom: 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    background: var(--surface-recessed);
  }

  .atc-toolbar__left,
  .atc-toolbar__right {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .atc-toolbar__code {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--color-text-secondary);
  }

  .atc__card-title {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .atc__info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .atc__info-btn:hover {
    color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .atc__info-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
  }

  .atc__error {
    margin: var(--space-sm, 10px) 0;
  }

  .atc__pane {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
  }

  /* 桌面端采用一屏双栏工作台：外层零滚动，左右两栏等高适配视口，内容较多时仅栏内平滑滚动 */
  .atc__workbench {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
    gap: 12px;
    align-items: stretch;
    min-height: 0;
  }

  .atc__col {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    min-height: 0;
  }

  /* 右栏内容按自然高度排布，超出时由 .atc__col 自身滚动；禁止 flex 收缩把 JSON 预览压扁。 */
  .atc__col > :deep(*) {
    flex-shrink: 0;
  }

  .atc__col :deep(.json-preview) {
    min-height: 120px;
  }

  .atc__col :deep(.json-preview-pre),
  .atc__col :deep(pre) {
    max-height: 148px;
    overflow-y: auto;
  }

  @media (min-width: 1241px) {
    .atc-page {
      height: calc(100dvh - var(--ui-header-h, 48px) - 108px);
      overflow: hidden;
    }

    .atc__col {
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      padding-right: 2px;
    }
  }

  .atc__table--fill {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
  }

  .atc__table--fill :deep(.el-table__inner-wrapper) {
    flex: 1 1 auto;
  }

  .atc__pane-alert {
    font-size: 12px;
    padding: 6px 10px;
  }

  .atc__section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 28px;
  }

  .atc__section-head--spaced {
    margin-top: 6px;
  }

  .atc__section-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
    margin: 0;
  }

  .atc__section-hint {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .atc__table {
    width: 100%;
  }

  .atc__form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 10px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content, 8px);
    padding: 8px 10px;
  }

  .atc__form :deep(.el-form-item) {
    margin-bottom: 0;
    min-width: 0;
  }

  .atc__form-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }


  .atc__saved-config {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
  }

  .atc__saved-config-hint {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .atc__saved-config-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .atc__saved-config-select {
    flex: 1 1 200px;
    min-width: 0;
  }

  .atc__saved-config-save-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }

  .atc__saved-config-form {
    flex: 1;
    min-width: 0;
  }

  .atc__saved-config-form :deep(.el-form-item) {
    margin-bottom: 0;
  }

  .atc__saved-config-save-btn {
    flex-shrink: 0;
  }

  .atc__field-hint {
    width: 100%;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    margin-top: 2px;
    line-height: 1.35;
  }

  .atc__num {
    width: 100%;
  }

  .muted {
    color: var(--color-text-tertiary);
  }

  @media (max-width: 1240px) {
    .atc__workbench {
      grid-template-columns: minmax(0, 1fr);
    }

    .atc__form {
      max-width: var(--form-readable-max-w);
    }
  }

  @media (max-width: 640px) {
    .atc__form {
      grid-template-columns: minmax(0, 1fr);
    }

    .atc__saved-config-save-row {
      flex-direction: column;
      align-items: stretch;
    }

    .atc__form :deep(.el-form-item),
    .atc__saved-config-form :deep(.el-form-item) {
      flex-direction: column;
      align-items: stretch;
    }

    .atc__form :deep(.el-form-item__label),
    .atc__saved-config-form :deep(.el-form-item__label) {
      width: 100% !important;
      justify-content: flex-start;
    }
  }
</style>
