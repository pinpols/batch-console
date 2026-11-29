<template>
  <el-select v-model="model" v-bind="$attrs">
    <el-option
      v-for="opt in resolvedOptions"
      :key="opt.value"
      :label="formatLabel(opt)"
      :value="opt.value"
    />
  </el-select>
</template>

<script setup lang="ts">
  /**
   * 元数据下拉(后端 enum 字典 + i18n)。封闭枚举只显示译文；带点号的稳定标识才附带编码。
   *
   * 用法 1:外部传 options(沿用旧 API)
   *   <MetaSelect v-model="x" :options="myOpts" enum-key="severity" />
   *
   * 用法 2:enum-key only(组件自取 /meta/enums,共享 vue-query 缓存)
   *   <MetaSelect v-model="form.jobType" enum-key="jobType" />
   *
   * 行为:
   *  - 传 `enumKey` 时 label 优先走 i18n `enum.<enumKey>.<value>`,缺失回退 BE label
   *  - 显式 `options` 优先;不传时根据 `enumKey` 自取后端字典(用 useConsoleMetaEnumsQuery
   *    全局缓存,多个 MetaSelect 共享同一份 /meta/enums 响应)
   *  - 其他 el-select 属性透传到底层 <el-select>
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { MetaOption } from '@/api/meta'
  import { formatMetaOptionLabel } from '@/utils/formatMetaOptionLabel'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'

  defineOptions({ inheritAttrs: true })

  const props = withDefaults(
    defineProps<{
      options?: readonly MetaOption[]
      enumKey?: string
      excludeValues?: readonly string[]
    }>(),
    { options: () => [], excludeValues: () => [] },
  )

  const model = defineModel<string | number | boolean | null | undefined>()

  const { t, te } = useI18n({ useScope: 'global' })

  // 只有当外部没传 options 且声明了 enumKey 时,才订阅 /meta/enums 全局查询。
  // vue-query 内部 dedupe + 2min staleTime,多个 MetaSelect 共享同一份响应,
  // 不会因为多页/多控件渲染就多次 HTTP。
  const shouldAutoFetch = computed(() => !!props.enumKey && props.options.length === 0)
  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const resolvedOptions = computed<readonly MetaOption[]>(() => {
    let options = props.options
    if (options.length === 0 && shouldAutoFetch.value) {
      const groups = metaEnums.value as Record<string, MetaOption[]> | undefined
      options = groups?.[props.enumKey as string] ?? []
    }
    if (props.excludeValues.length === 0) return options
    const excluded = new Set(props.excludeValues)
    return options.filter((option) => !excluded.has(option.value))
  })

  function formatLabel(opt: MetaOption): string {
    if (props.enumKey && opt.value) {
      const key = `enum.${props.enumKey}.${opt.value}`
      if (te(key)) return formatMetaOptionLabel({ value: String(opt.value), label: t(key) })
    }
    return formatMetaOptionLabel(opt)
  }
</script>
