<template>
  <!-- 左侧品牌英雄区（60% 视口）：主题光晕 + 专属大型矢量意境底纹 -->
  <div v-if="festival && placement === 'hero'" class="login-festive-hero" aria-hidden="true">
    <div class="login-festive-hero__wash" />
    <div class="login-festive-hero__orb login-festive-hero__orb--tr" />
    <div class="login-festive-hero__orb login-festive-hero__orb--bl" />

    <!-- 右上角大型精致节日意境矢量插画（克制低饱和底纹，不遮挡标题与架构图） -->
    <svg class="login-festive-hero__art" viewBox="0 0 360 360" fill="none">
      <!-- 1. 圣诞节：松枝雪环与晶莹星阵 -->
      <template v-if="festival.id === 'christmas'">
        <circle
          cx="248"
          cy="112"
          r="94"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-dasharray="4 6"
          stroke-opacity="0.34"
        />
        <circle
          cx="248"
          cy="112"
          r="64"
          stroke="var(--festive-accent)"
          stroke-width="1"
          stroke-opacity="0.24"
        />
        <g stroke="var(--festive-accent)" stroke-linecap="round" stroke-opacity="0.46">
          <path d="M248 56v112M199.5 84l97 56M296.5 84l-97 56" stroke-width="1.8" />
          <path
            d="M238 68l10 10 10-10M238 156l10-10 10 10M208 99l13-3-3-13M288 125l-13 3 3 13M288 99l-13-3 3-13M208 125l13 3-3 13"
            stroke-width="1.4"
          />
        </g>
        <path
          d="M140 62l5 14 14 5-14 5-5 14-5-14-14-5 14-5Z"
          fill="var(--festive-accent)"
          fill-opacity="0.22"
        />
        <circle cx="308" cy="212" r="5" fill="var(--festive-accent)" fill-opacity="0.24" />
        <circle cx="176" cy="186" r="3.5" fill="var(--festive-accent)" fill-opacity="0.26" />
      </template>

      <!-- 2. 春节 / 国庆：中式悬灯、祥云弧光与圆窗意象 -->
      <template v-else-if="festival.id === 'spring' || festival.id === 'nationalDay'">
        <circle
          cx="246"
          cy="118"
          r="98"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-opacity="0.24"
        />
        <circle
          cx="246"
          cy="118"
          r="76"
          stroke="var(--festive-accent)"
          stroke-width="1"
          stroke-dasharray="3 5"
          stroke-opacity="0.32"
        />
        <!-- 悬垂灯笼 -->
        <line
          x1="246"
          y1="0"
          x2="246"
          y2="64"
          stroke="var(--festive-accent)"
          stroke-width="1.6"
          stroke-opacity="0.45"
        />
        <rect
          x="212"
          y="64"
          width="68"
          height="78"
          rx="32"
          fill="var(--festive-accent)"
          fill-opacity="0.14"
          stroke="var(--festive-accent)"
          stroke-width="1.6"
          stroke-opacity="0.48"
        />
        <path
          d="M246 64v78M228 67c-10 22-10 50 0 72M264 67c10 22 10 50 0 72"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-opacity="0.36"
        />
        <rect
          x="230"
          y="58"
          width="32"
          height="7"
          rx="3"
          fill="var(--festive-accent)"
          fill-opacity="0.42"
        />
        <rect
          x="232"
          y="141"
          width="28"
          height="6"
          rx="3"
          fill="var(--festive-accent)"
          fill-opacity="0.42"
        />
        <path
          d="M246 147v38M240 147v28M252 147v28"
          stroke="var(--festive-accent)"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-opacity="0.42"
        />
        <!-- 远景祥云弧 -->
        <path
          d="M128 196c22-16 46-16 68 0s46 16 74 0 46-16 72 0"
          stroke="var(--festive-accent)"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-opacity="0.28"
        />
      </template>

      <!-- 3. 元宵节 / 中秋节：圆月流云与灯火光环 -->
      <template v-else-if="festival.id === 'lantern' || festival.id === 'midAutumn'">
        <circle cx="248" cy="114" r="64" fill="var(--festive-accent)" fill-opacity="0.14" />
        <circle
          cx="248"
          cy="114"
          r="86"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-dasharray="5 7"
          stroke-opacity="0.34"
        />
        <path
          d="M142 150c28-14 54-14 82 0s56 14 96-4"
          stroke="var(--festive-accent)"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-opacity="0.36"
        />
        <path
          d="M168 176c24-10 48-10 72 0s46 10 80-4"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-opacity="0.24"
        />
        <path
          d="M168 68l4 11 11 4-11 4-4 11-4-11-11-4 11-4Z"
          fill="var(--festive-accent)"
          fill-opacity="0.32"
        />
        <circle cx="318" cy="72" r="4" fill="var(--festive-accent)" fill-opacity="0.3" />
      </template>

      <!-- 4. 七夕节 / 万圣节：星轨光弧与双星 -->
      <template v-else-if="festival.id === 'qixi' || festival.id === 'halloween'">
        <path
          d="M96 196Q226 52 356 168"
          stroke="var(--festive-accent)"
          stroke-width="1.6"
          stroke-dasharray="4 6"
          stroke-opacity="0.4"
        />
        <path
          d="M118 220Q234 92 354 196"
          stroke="var(--festive-accent)"
          stroke-width="1.1"
          stroke-opacity="0.24"
        />
        <path
          d="M214 70l6 18 18 6-18 6-6 18-6-18-18-6 18-6Z"
          fill="var(--festive-accent)"
          fill-opacity="0.3"
        />
        <path
          d="M294 116l4 11 11 4-11 4-4 11-4-11-11-4 11-4Z"
          fill="var(--festive-accent)"
          fill-opacity="0.34"
        />
        <circle cx="164" cy="128" r="4" fill="var(--festive-accent)" fill-opacity="0.28" />
        <circle cx="262" cy="184" r="3" fill="var(--festive-accent)" fill-opacity="0.26" />
      </template>

      <!-- 5. 端午 / 清明 / 劳动节：远山竹影与新叶水纹 -->
      <template
        v-else-if="
          festival.id === 'dragonBoat' || festival.id === 'qingming' || festival.id === 'laborDay'
        "
      >
        <path
          d="M112 204c42-48 84-48 124 0s82 48 124-12"
          stroke="var(--festive-accent)"
          stroke-width="1.5"
          stroke-opacity="0.32"
        />
        <path
          d="M138 228c38-36 74-36 112 0s70 36 110-10"
          stroke="var(--festive-accent)"
          stroke-width="1.1"
          stroke-opacity="0.22"
        />
        <path
          d="M236 172c6-48 28-88 68-114-6 48-28 88-68 114Z"
          fill="var(--festive-accent)"
          fill-opacity="0.16"
          stroke="var(--festive-accent)"
          stroke-width="1.4"
          stroke-opacity="0.4"
        />
        <path
          d="M236 172c-22-30-46-48-78-54 16 28 42 46 78 54Z"
          fill="var(--festive-accent)"
          fill-opacity="0.12"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-opacity="0.32"
        />
      </template>

      <!-- 6. 元旦 / 重阳 / 感恩节：暖阳同心光环与放射礼花星芒 -->
      <template v-else>
        <circle
          cx="252"
          cy="112"
          r="92"
          stroke="var(--festive-accent)"
          stroke-width="1.2"
          stroke-dasharray="4 6"
          stroke-opacity="0.32"
        />
        <circle cx="252" cy="112" r="56" fill="var(--festive-accent)" fill-opacity="0.12" />
        <path
          d="M252 44l7 42 42 7-42 7-7 42-7-42-42-7 42-7Z"
          fill="var(--festive-accent)"
          fill-opacity="0.22"
        />
        <path
          d="M158 76l4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"
          fill="var(--festive-accent)"
          fill-opacity="0.28"
        />
      </template>
    </svg>
  </div>

  <!-- 右侧登录表单区（40% 视口）：极简 2px 顶部主题光带 + 柔和角落光晕，干净高级不挡控件 -->
  <div v-else-if="festival" class="login-festive-card" aria-hidden="true">
    <div class="login-festive-card__line" />
    <div class="login-festive-card__glow login-festive-card__glow--top" />
    <div class="login-festive-card__glow login-festive-card__glow--bottom" />
  </div>
</template>

<script setup lang="ts">
  import type { ActiveFestival } from '@/utils/chineseFestivals'

  withDefaults(
    defineProps<{
      festival: ActiveFestival | null
      placement?: 'hero' | 'card'
    }>(),
    { placement: 'card' },
  )
</script>

<style scoped>
  /* 左侧品牌英雄区节日氛围层 */
  .login-festive-hero {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 0;
  }

  .login-festive-hero__wash {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 68% 54% at 88% 8%, var(--festive-ambient-top), transparent 72%),
      radial-gradient(ellipse 60% 48% at 10% 96%, var(--festive-ambient-secondary), transparent 72%);
  }

  .login-festive-hero__orb {
    position: absolute;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--festive-accent-soft, transparent) 0%,
      transparent 72%
    );
  }

  .login-festive-hero__orb--tr {
    top: -110px;
    right: -90px;
    width: 420px;
    height: 420px;
  }

  .login-festive-hero__orb--bl {
    bottom: -140px;
    left: -100px;
    width: 360px;
    height: 360px;
    opacity: 0.72;
  }

  .login-festive-hero__art {
    position: absolute;
    top: 0;
    right: 0;
    width: clamp(240px, 28vw, 380px);
    height: clamp(240px, 28vw, 380px);
    opacity: 0.92;
  }

  /* 右侧登录表单区极简节日光带 */
  .login-festive-card {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    border-radius: inherit;
    z-index: 0;
  }

  .login-festive-card__line {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      var(--festive-accent-soft) 18%,
      var(--festive-accent) 52%,
      var(--festive-accent-soft) 84%,
      transparent 100%
    );
    opacity: 0.78;
  }

  .login-festive-card__glow {
    position: absolute;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--festive-accent-soft, transparent) 0%,
      transparent 72%
    );
  }

  .login-festive-card__glow--top {
    top: -100px;
    right: -80px;
    width: 260px;
    height: 260px;
    opacity: 0.65;
  }

  .login-festive-card__glow--bottom {
    bottom: -110px;
    left: -80px;
    width: 240px;
    height: 240px;
    opacity: 0.55;
  }
</style>
