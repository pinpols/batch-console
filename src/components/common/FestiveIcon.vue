<template>
  <!-- 13 个节日各自独立精绘矢量 SVG 图标，供顶栏徽标与偏好预览网格复用 -->
  <svg
    class="festive-icon"
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    aria-hidden="true"
  >
    <!-- 1. 元旦：双层星辉礼花 -->
    <template v-if="festivalId === 'newYear'">
      <path
        d="M12 2.5 14.2 9.2 21 11.5l-6.8 2.3L12 20.5l-2.2-6.7L3 11.5l6.8-2.3Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <circle cx="18.5" cy="5.5" r="1.4" fill="currentColor" />
    </template>
    <!-- 2. 春节：双层中式灯笼 + 穗子 -->
    <template v-else-if="festivalId === 'spring'">
      <path
        d="M9 4h6M9.5 18h5M12 18v3.5"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <rect
        x="5.5"
        y="6"
        width="13"
        height="11.5"
        rx="5.5"
        fill="currentColor"
        fill-opacity="0.2"
        stroke="currentColor"
        stroke-width="1.6"
      />
      <path
        d="M12 6v11.5M8.8 6.5c-1.2 3.2-1.2 7.3 0 10.5M15.2 6.5c1.2 3.2 1.2 7.3 0 10.5"
        stroke="currentColor"
        stroke-width="1.2"
      />
    </template>
    <!-- 3. 元宵节：发光孔明灯 -->
    <template v-else-if="festivalId === 'lantern'">
      <path
        d="M6.5 7.5Q12 3 17.5 7.5L15.4 18.5H8.6Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <circle cx="12" cy="15.5" r="2" fill="currentColor" />
      <path
        d="M9 21h6"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-opacity="0.65"
      />
    </template>
    <!-- 4. 清明节：素雅青柳枝 -->
    <template v-else-if="festivalId === 'qingming'">
      <path
        d="M12 3.5c-1 5.5-2.5 11.5-5 17"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <path
        d="M11 8.5c3.2-.5 5.5 1 6.5 3.5-3 .6-5.2-.6-6.5-3.5ZM9.5 13.5c-3-.6-5 .8-6 3.2 2.8.7 4.8-.5 6-3.2Z"
        fill="currentColor"
        fill-opacity="0.25"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linejoin="round"
      />
    </template>
    <!-- 5. 劳动节：暖阳与新叶 -->
    <template v-else-if="festivalId === 'laborDay'">
      <circle
        cx="15.5"
        cy="7.5"
        r="3"
        fill="currentColor"
        fill-opacity="0.24"
        stroke="currentColor"
        stroke-width="1.5"
      />
      <path
        d="M5 19.5c.8-6 4.8-9.8 10.5-10-.5 5.8-4.4 9.5-10.5 10Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path d="M5 19.5 11 13.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    </template>
    <!-- 6. 端午节：青翠粽子与系绳 -->
    <template v-else-if="festivalId === 'dragonBoat'">
      <path
        d="M12 4.5 19.8 17.5a1.5 1.5 0 0 1-1.3 2.2H5.5a1.5 1.5 0 0 1-1.3-2.2Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <path
        d="M8.5 11.5h7M12 8.5v10.5"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linecap="round"
      />
    </template>
    <!-- 7. 七夕节：鹊桥弧光与双星 -->
    <template v-else-if="festivalId === 'qixi'">
      <path
        d="M3.5 17.5Q12 10.5 20.5 17.5"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <path d="M7.5 6.5 8.5 9 11 10l-2.5 1-1 2.5-1-2.5L4 10l2.5-1Z" fill="currentColor" />
      <path d="M16.5 5 17.3 7.2 19.5 8l-2.2.8-.8 2.2-.8-2.2L13.5 8l2.2-.8Z" fill="currentColor" />
    </template>
    <!-- 8. 中秋节：弯月与桂花 -->
    <template v-else-if="festivalId === 'midAutumn'">
      <path
        d="M15.8 16.5A6.8 6.8 0 0 1 8 6.2a7.2 7.2 0 1 0 9.6 9.6c-.6.3-1.2.5-1.8.7Z"
        fill="currentColor"
        fill-opacity="0.24"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <circle cx="17" cy="7" r="1.4" fill="currentColor" />
      <circle cx="19.5" cy="9.5" r="1" fill="currentColor" fill-opacity="0.7" />
    </template>
    <!-- 9. 国庆节：礼花五角星 -->
    <template v-else-if="festivalId === 'nationalDay'">
      <path
        d="m12 3.2 2.4 5.4 5.8.6-4.4 3.9 1.3 5.7-5.1-3-5.1 3 1.3-5.7-4.4-3.9 5.8-.6Z"
        fill="currentColor"
        fill-opacity="0.24"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
    </template>
    <!-- 10. 重阳节：五裂秋枫叶 -->
    <template v-else-if="festivalId === 'doubleNinth'">
      <path
        d="M12 3.5 14.5 9l5-.6-3.5 4.2 2.2 4.6-4.8-1.4L12 19.5l-1.4-3.7-4.8 1.4 2.2-4.6-3.5-4.2 5 .6Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linejoin="round"
      />
      <path d="M12 19.5V22" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </template>
    <!-- 11. 万圣节：克制南瓜星月 -->
    <template v-else-if="festivalId === 'halloween'">
      <path
        d="M12 4.5c.6-1 1.6-1.5 2.5-1.5"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <ellipse
        cx="12"
        cy="13.5"
        rx="7.5"
        ry="6"
        fill="currentColor"
        fill-opacity="0.2"
        stroke="currentColor"
        stroke-width="1.6"
      />
      <ellipse cx="12" cy="13.5" rx="3.2" ry="6" stroke="currentColor" stroke-width="1.3" />
    </template>
    <!-- 12. 感恩节：丰收麦穗 -->
    <template v-else-if="festivalId === 'thanksgiving'">
      <path d="M12 21V5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      <path
        d="M12 14.5c-3.5-.5-5-2.5-5-5 3 .5 4.8 2 5 5Zm0 0c3.5-.5 5-2.5 5-5-3 .5-4.8 2-5 5ZM12 9.5c-2.8-.4-4-2-4-4.2 2.4.4 3.8 1.7 4 4.2Zm0 0c2.8-.4 4-2 4-4.2-2.4.4-3.8 1.7-4 4.2Z"
        fill="currentColor"
        fill-opacity="0.24"
        stroke="currentColor"
        stroke-width="1.3"
        stroke-linejoin="round"
      />
    </template>
    <!-- 13. 圣诞节：双层精致圣诞树 + 顶星 -->
    <template v-else>
      <path
        d="m12 4.5 5 6.5h-2.5l4 6.5h-13l4-6.5H7Z"
        fill="currentColor"
        fill-opacity="0.22"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linejoin="round"
      />
      <path
        d="M12 17.5v3.2M9.8 20.7h4.4"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <circle cx="12" cy="3" r="1.2" fill="currentColor" />
    </template>
  </svg>
</template>

<script setup lang="ts">
  import type { FestivalId } from '@/utils/chineseFestivals'

  withDefaults(
    defineProps<{
      festivalId: FestivalId
      size?: number
    }>(),
    { size: 15 },
  )
</script>

<style scoped>
  .festive-icon {
    flex-shrink: 0;
    display: block;
  }
</style>
