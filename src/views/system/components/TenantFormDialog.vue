<template>
  <FormDrawer
    :visible="modelValue"
    :title="
      editing
        ? t('tenantFormDialog.titleEdit', { id: form.tenantId })
        : t('tenantFormDialog.titleCreate')
    "
    :before-close="onBeforeClose"
    @update:visible="onModelValueUpdate"
    @opened="onFormOpened"
    :saving="submitAction.loading.value"
    :submit-text="editing ? t('common.save') : t('tenantFormDialog.btnCreate')"
    :cancel-text="t('tenantConfigShared.cancel')"
    @submit="submit"
  >
    <el-form ref="formRef" :model="form" :rules="formRules" label-position="top">
      <FormSection :title="t('tenantFormDialog.sectionTenant')" :columns="2">
        <el-form-item :label="t('tenantFormDialog.fieldTenantId')" prop="tenantId">
          <!-- 编辑态走只读 input(主键不可改);创建态走 TenantIdInput 带实时校验 + 保留前缀提示 -->
          <el-input
            v-if="editing"
            v-model="form.tenantId"
            disabled
            :placeholder="t('tenantFormDialog.tenantIdPlaceholder')"
          />
          <TenantIdInput
            v-else
            v-model="form.tenantId"
            :placeholder="t('tenantFormDialog.tenantIdPlaceholder')"
          />
          <div v-if="editing" class="field-hint">
            {{ t('tenantFormDialog.tenantIdHintLocked') }}
          </div>
        </el-form-item>
        <el-form-item :label="t('tenantFormDialog.fieldTenantName')" prop="tenantName">
          <el-input
            v-model="form.tenantName"
            :placeholder="t('tenantFormDialog.tenantNamePlaceholder')"
            maxlength="256"
          />
        </el-form-item>
        <el-form-item
          class="form-block__full"
          :label="t('tenantFormDialog.fieldDescription')"
          prop="description"
        >
          <el-input
            v-model="form.description"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 4 }"
            :placeholder="t('tenantFormDialog.descriptionPlaceholder')"
            maxlength="512"
            show-word-limit
          />
        </el-form-item>
        <div class="form-block__full">
          <el-form-item :label="t('tenantFormDialog.fieldSharedWorkerFallback')">
            <el-switch v-model="form.allowSharedWorkerFallback" />
          </el-form-item>
          <div class="field-hint">
            {{ t('tenantFormDialog.sharedWorkerFallbackHint') }}
          </div>
        </div>
      </FormSection>

      <FormSection
        v-if="!editing"
        :title="t('tenantFormDialog.sectionAdmin')"
        :description="t('tenantFormDialog.adminAlert')"
        :columns="2"
      >
        <el-form-item :label="t('tenantFormDialog.fieldUsername')" prop="username">
          <el-input
            v-model="form.username"
            :placeholder="t('tenantFormDialog.usernamePlaceholder')"
            maxlength="128"
          />
        </el-form-item>
        <el-form-item :label="t('tenantFormDialog.fieldPassword')" prop="password">
          <StrongPasswordInput
            v-model="form.password"
            :placeholder="t('tenantFormDialog.passwordPlaceholder')"
          />
          <div class="field-hint">{{ t('tenantFormDialog.passwordHint') }}</div>
        </el-form-item>
      </FormSection>
    </el-form>
  </FormDrawer>
</template>

<script setup lang="ts">
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import StrongPasswordInput from '@/components/common/StrongPasswordInput.vue'
  import TenantIdInput from '@/components/common/TenantIdInput.vue'

  const { t } = useI18n({ useScope: 'global' })
  import type { FormRules } from 'element-plus'
  import { createTenant, updateTenant, type Tenant } from '@/api/tenants'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'

  const props = defineProps<{
    modelValue: boolean
    initial: Tenant | null
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', v: boolean): void
    /** payload 携带 tenantId 和 created 标记;父组件可据此决定是否展示"创建后引导卡片" */
    (e: 'saved', payload: { tenantId: string; created: boolean }): void
  }>()

  const editing = ref(false)
  const form = reactive({
    tenantId: '',
    tenantName: '',
    description: '',
    allowSharedWorkerFallback: true,
    username: '',
    password: '',
  })

  // 密码生成 / 复制 / 强度 已下沉到 StrongPasswordInput,这里不再重复
  const { formRef, validate } = useFormValidate()

  // 编辑态下 tenantId / username / password 不校验(灰显或不显示);
  // 新建态下要走完整规则
  const formRules = computed<FormRules>(() => {
    const tenantNameRequiredMessage = t('tenantFormDialog.ruleTenantName')
    const tenantNameRequiredRule = rules.required(tenantNameRequiredMessage)
    const tenantNameMaximumRule = rules.maxLength(256)
    const base: FormRules = {
      tenantName: [tenantNameRequiredRule, tenantNameMaximumRule],
    }
    if (!editing.value) {
      const tenantIdRequiredMessage = t('tenantFormDialog.ruleTenantId')
      const tenantIdRequiredRule = rules.required(tenantIdRequiredMessage)
      const tenantIdPattern = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/
      const tenantIdPatternMessage = t('tenantFormDialog.ruleTenantIdPattern')
      const tenantIdPatternRule = rules.pattern(tenantIdPattern, tenantIdPatternMessage)
      const usernameRequiredMessage = t('tenantFormDialog.ruleUsername')
      const usernameRequiredRule = rules.required(usernameRequiredMessage)
      const usernamePattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]+$/
      const usernamePatternMessage = t('tenantFormDialog.ruleUsernamePattern')
      const usernamePatternRule = rules.pattern(usernamePattern, usernamePatternMessage)
      const usernameMinimumRule = rules.minLength(2)
      const passwordRequiredMessage = t('tenantFormDialog.rulePassword')
      const passwordRequiredRule = rules.required(passwordRequiredMessage)
      const passwordMinimumRule = rules.minLength(12)
      Object.assign(base, {
        tenantId: [tenantIdRequiredRule, tenantIdPatternRule],
        username: [usernameRequiredRule, usernamePatternRule, usernameMinimumRule],
        // BE 实际接受 ≥8,FE 加严到 ≥12 与「批量新增」「BE BatchCreateTenantRequest」对齐,
        // 避免单租户用 8 位弱密码后批量场景又要求 12 的不一致体验
        password: [passwordRequiredRule, passwordMinimumRule],
      })
    }
    return base
  })

  // 脏数据保护:抽屉关闭前若有未保存修改弹 confirm
  const dirty = useDirtyForm(() => form, { enabled: () => props.modelValue })
  const { focusFirst } = useFormFocus(formRef)

  function onFormOpened() {
    formRef.value?.clearValidate()
    focusFirst()
  }

  watch(
    () => props.modelValue,
    (open) => {
      if (!open) return
      const row = props.initial
      editing.value = !!row
      form.tenantId = row?.tenantId ?? ''
      form.tenantName = row?.tenantName ?? ''
      form.description = row?.description ?? ''
      form.allowSharedWorkerFallback = row?.allowSharedWorkerFallback ?? true
      form.username = ''
      form.password = ''
      // 抽屉打开时对齐基线,后续编辑触发 isDirty
      dirty.markPristine()
    },
  )

  async function onModelValueUpdate(v: boolean) {
    if (v) {
      emit('update:modelValue', true)
      return
    }
    if (!(await dirty.confirmDiscard())) return
    emit('update:modelValue', false)
  }

  // 保存中的关闭拦截由 FormDrawer 统一处理
  function onBeforeClose() {
    return dirty.confirmDiscard()
  }

  // useAsyncAction:连点抗抖,完成后 300ms 内 :loading 仍 true,防止用户在 emit
  // 关闭弹窗的动画期间二次点击触发重复 create/update
  const submitAction = useAsyncAction(
    async () => {
      const tenantId = form.tenantId.trim()
      if (editing.value) {
        await updateTenant(tenantId, {
          tenantName: form.tenantName.trim(),
          description: form.description || undefined,
          allowSharedWorkerFallback: form.allowSharedWorkerFallback,
        })
        ElMessage.success(t('tenantFormDialog.toastUpdated'))
      } else {
        await createTenant({
          tenantId,
          tenantName: form.tenantName.trim(),
          description: form.description || undefined,
          allowSharedWorkerFallback: form.allowSharedWorkerFallback,
          username: form.username.trim(),
          password: form.password,
        })
        // 不再 toast"已创建"——父组件会展示带"去初始化 / 查看列表"的引导卡片
      }
      // 保存成功:基线对齐,后续直接关闭不再弹"放弃修改"
      dirty.markPristine()
      emit('saved', { tenantId, created: !editing.value })
      emit('update:modelValue', false)
    },
    { cooldownMs: 300 },
  )

  async function submit() {
    if (!(await validate())) return
    await submitAction.run()
  }
</script>
