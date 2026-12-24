<template>
  <div
    v-if="shouldRender"
    class="festive-overlay"
    :class="{ 'is-visible': visible }"
    aria-hidden="true"
  >
    <canvas ref="canvasRef" class="festive-overlay__canvas" />
  </div>
</template>

<script setup lang="ts">
  /**
   * 全局节日特效层：原生高帧率 2D Canvas 矢量粒子渲染 + `canvas-confetti` 自动入场礼花。
   *
   * 相比第三方粒子库 OffscreenCanvas 封装，原生 2D Canvas 零 Worker 竞态，
   * 切换节日或明暗主题时 16ms 内瞬时替换全部 13 套精绘 SVG 贴图与物理轨迹。
   */
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useAppStore } from '@/stores/app'
  import { useResponsive } from '@/composables/useResponsive'
  import { FESTIVAL_REGISTRY, type FestivalId } from '@/utils/chineseFestivals'
  import {
    buildFestivalSprites,
    getFestivalConfettiColors,
    getFestivalMotionPreset,
    type FestivalMotionPreset,
  } from '@/utils/festiveParticlePresets'
  import type { FestiveBurstEvent } from '@/composables/useFestivalAtmosphere'

  interface ParticleItem {
    x: number
    y: number
    size: number
    vy: number
    vx: number
    opacity: number
    phase: number
    twinkleSpeed: number
    angle: number
    spin: number
    spriteIdx: number
  }

  const props = defineProps<{
    festivalId: FestivalId | null
    burst: FestiveBurstEvent | null
  }>()

  const app = useAppStore()
  const { isMobile } = useResponsive()
  const canvasRef = ref<HTMLCanvasElement | null>(null)
  const visible = ref(false)
  const reducedMotion = ref(false)
  const shouldRender = computed(() => Boolean(props.festivalId) && !reducedMotion.value)

  let rafId = 0
  let confettiTimer: ReturnType<typeof setTimeout> | null = null
  let renderSeq = 0
  let width = 0
  let height = 0
  let dpr = 1
  let particles: ParticleItem[] = []
  let loadedSprites: HTMLImageElement[] = []
  let activePreset: FestivalMotionPreset | null = null
  let pointerX = -9999
  let pointerY = -9999
  let isPageHidden = false
  let motionMedia: MediaQueryList | null = null

  function rand(min: number, max: number): number {
    return min + Math.random() * (max - min)
  }

  function loadSpriteImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = src
    })
  }

  function resizeCanvas() {
    const canvas = canvasRef.value
    if (!canvas || typeof window === 'undefined') return
    width = window.innerWidth
    height = window.innerHeight
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
  }

  function createParticle(
    preset: FestivalMotionPreset,
    spriteCount: number,
    isDark: boolean,
    initialSpread: boolean,
  ): ParticleItem {
    const size = rand(preset.sizeMin, preset.sizeMax)
    const speed = rand(preset.speedMin, preset.speedMax)
    const opMin = isDark ? preset.opacityMinDark : preset.opacityMinLight
    const opMax = isDark ? preset.opacityMaxDark : preset.opacityMaxLight
    const y = initialSpread ? rand(0, height) : preset.mode === 'rise' ? height + size : -size
    return {
      x: rand(0, width),
      y,
      size,
      vy: preset.mode === 'rise' ? -speed : speed,
      vx: preset.mode === 'rain' ? -speed * 0.28 : rand(-0.22, 0.22),
      opacity: rand(opMin, opMax),
      phase: rand(0, Math.PI * 2),
      twinkleSpeed: rand(0.018, 0.042),
      angle:
        preset.mode === 'rain' || preset.mode === 'rise' ? rand(-0.12, 0.12) : rand(0, Math.PI * 2),
      spin: rand(-preset.rotateSpeed, preset.rotateSpeed),
      spriteIdx: Math.floor(Math.random() * Math.max(1, spriteCount)),
    }
  }

  function clearConfettiTimer() {
    if (confettiTimer !== null) {
      clearTimeout(confettiTimer)
      confettiTimer = null
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function tick() {
    rafId = requestAnimationFrame(tick)
    if (isPageHidden || !activePreset || loadedSprites.length === 0) return
    const canvas = canvasRef.value
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const preset = activePreset
    const isDark = app.theme === 'dark'

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]
      if (!p) continue
      p.phase += p.twinkleSpeed
      p.x += p.vx + Math.sin(p.phase) * preset.swayAmplitude
      p.y += p.vy
      p.angle += p.spin

      // 桌面端鼠标轻划柔和避让，不影响任何点击交互
      if (!isMobile.value && preset.mode !== 'rain' && pointerX > -500) {
        const dx = p.x - pointerX
        const dy = p.y - pointerY
        const distSq = dx * dx + dy * dy
        if (distSq < 6400 && distSq > 1) {
          const dist = Math.sqrt(distSq)
          const push = ((80 - dist) / 80) * 1.4
          p.x += (dx / dist) * push
          p.y += (dy / dist) * push
        }
      }

      const outY = preset.mode === 'rise' ? p.y < -p.size * 1.5 : p.y > height + p.size * 1.5
      if (outY || p.x < -p.size * 2 || p.x > width + p.size * 2) {
        particles[i] = createParticle(preset, loadedSprites.length, isDark, false)
        continue
      }

      const sprite = loadedSprites[p.spriteIdx % loadedSprites.length]
      if (!sprite) continue
      const alpha =
        preset.mode === 'twinkle' ? p.opacity * (0.55 + 0.45 * Math.sin(p.phase * 1.6)) : p.opacity

      ctx.save()
      ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha))
      ctx.translate(p.x, p.y)
      ctx.rotate(p.angle)
      ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size)
      ctx.restore()
    }
  }

  async function rebuildParticles() {
    const seq = ++renderSeq
    stopLoop()
    const festivalId = props.festivalId
    if (!shouldRender.value || !festivalId) {
      visible.value = false
      particles = []
      loadedSprites = []
      activePreset = null
      return
    }

    await nextTick()
    if (seq !== renderSeq || !canvasRef.value) return

    const isDark = app.theme === 'dark'
    const preset = getFestivalMotionPreset(festivalId)
    const assets = buildFestivalSprites(festivalId, isDark)
    const decoded = (await Promise.all(assets.map((a) => loadSpriteImage(a.src)))).filter(
      (img): img is HTMLImageElement => img !== null,
    )
    if (seq !== renderSeq || !canvasRef.value || decoded.length === 0) return

    resizeCanvas()
    loadedSprites = decoded
    activePreset = preset
    const count = isMobile.value ? preset.countMobile : preset.countDesktop
    particles = Array.from({ length: count }, () =>
      createParticle(preset, decoded.length, isDark, true),
    )
    visible.value = true
    rafId = requestAnimationFrame(tick)
  }

  async function fireConfettiBurst(ev: FestiveBurstEvent) {
    if (reducedMotion.value || typeof window === 'undefined') return
    const spec = FESTIVAL_REGISTRY[ev.festivalId]
    if (!spec.allowBurst) return
    try {
      const { default: confetti } = await import('canvas-confetti')
      const origin = {
        x: Math.max(0.05, Math.min(0.95, ev.x / window.innerWidth)),
        y: Math.max(0.02, Math.min(0.98, ev.y / window.innerHeight)),
      }
      const colors = getFestivalConfettiColors(ev.festivalId, app.theme === 'dark')
      const fromBottom = origin.y >= 0.72
      if (fromBottom) {
        // 入场/预览自动礼花：业界 School Pride + Realistic 多层景深范式（底部双角斜抛 + 远中近三层速度/大小/微风层次）
        const farLayer = {
          particleCount: 28,
          spread: 72,
          startVelocity: 64,
          gravity: 0.82,
          decay: 0.92,
          ticks: 230,
          scalar: 0.92,
          zIndex: 3200,
          colors,
          disableForReducedMotion: true,
        }
        const heroLayer = {
          particleCount: 24,
          spread: 52,
          startVelocity: 50,
          gravity: 0.92,
          decay: 0.9,
          ticks: 215,
          scalar: 1.28,
          zIndex: 3200,
          colors,
          disableForReducedMotion: true,
        }
        void confetti({ ...farLayer, angle: 60, drift: 0.3, origin: { x: 0.06, y: 0.98 } })
        void confetti({ ...farLayer, angle: 120, drift: -0.3, origin: { x: 0.94, y: 0.98 } })
        void confetti({ ...heroLayer, angle: 64, drift: 0.15, origin: { x: 0.1, y: 0.98 } })
        void confetti({ ...heroLayer, angle: 116, drift: -0.15, origin: { x: 0.9, y: 0.98 } })
      } else {
        // 顶栏徽标按钮点击：保留在按钮当前位置轻快绽放
        void confetti({
          particleCount: 44,
          spread: 88,
          angle: 270,
          startVelocity: 34,
          gravity: 0.78,
          decay: 0.91,
          ticks: 185,
          scalar: 1.15,
          zIndex: 3200,
          origin,
          colors,
          disableForReducedMotion: true,
        })
      }
      clearConfettiTimer()
      confettiTimer = setTimeout(() => {
        confettiTimer = null
        if (reducedMotion.value || props.festivalId !== ev.festivalId) return
        if (fromBottom) {
          // 近景慢飘层：低衰减高漂浮感，拉满全屏尾韵
          void confetti({
            particleCount: 34,
            spread: 96,
            angle: 90,
            startVelocity: 54,
            gravity: 0.78,
            decay: 0.89,
            ticks: 240,
            scalar: 1.18,
            zIndex: 3200,
            origin: { x: 0.5, y: 0.98 },
            colors,
            disableForReducedMotion: true,
          })
          return
        }
        void confetti({
          particleCount: 26,
          spread: 112,
          angle: 270,
          startVelocity: 24,
          gravity: 0.62,
          decay: 0.92,
          ticks: 155,
          scalar: 0.88,
          zIndex: 3200,
          origin,
          colors,
          disableForReducedMotion: true,
        })
      }, 180)
    } catch {
      // 静默忽略彩蛋异常
    }
  }

  function onReducedMotionChange(event: MediaQueryListEvent) {
    reducedMotion.value = event.matches
    if (event.matches) clearConfettiTimer()
  }

  function onPointerMove(event: PointerEvent) {
    pointerX = event.clientX
    pointerY = event.clientY
  }

  function onPointerLeave() {
    pointerX = -9999
    pointerY = -9999
  }

  function onVisibilityChange() {
    isPageHidden = document.hidden
  }

  watch(
    () => [shouldRender.value, props.festivalId, app.theme, isMobile.value] as const,
    () => {
      void rebuildParticles()
    },
    { flush: 'post' },
  )

  watch(
    () => props.burst,
    (ev) => {
      if (ev) void fireConfettiBurst(ev)
    },
  )

  onMounted(() => {
    if (typeof window !== 'undefined') {
      if (typeof window.matchMedia === 'function') {
        motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)')
        reducedMotion.value = motionMedia.matches
        motionMedia.addEventListener('change', onReducedMotionChange)
      }
      window.addEventListener('resize', resizeCanvas, { passive: true })
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('pointerleave', onPointerLeave, { passive: true })
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    void rebuildParticles()
  })

  onBeforeUnmount(() => {
    ++renderSeq
    clearConfettiTimer()
    stopLoop()
    motionMedia?.removeEventListener('change', onReducedMotionChange)
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', resizeCanvas)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  })
</script>

<style scoped>
  .festive-overlay {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: 900;
    pointer-events: none;
    user-select: none;
    opacity: 0;
    transition: opacity 0.28s ease-out;
  }

  .festive-overlay.is-visible {
    opacity: 1;
  }

  .festive-overlay__canvas {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
