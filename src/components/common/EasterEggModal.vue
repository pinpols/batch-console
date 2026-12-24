<template>
  <Teleport to="body">
    <canvas
      v-if="burstActive"
      ref="confettiCanvasRef"
      class="easter-egg-confetti"
      aria-hidden="true"
    />
  </Teleport>

  <el-dialog
    v-model="konamiModalOpen"
    width="480px"
    align-center
    append-to-body
    class="easter-egg-dialog"
    :aria-label="t('easterEgg.modalTitle')"
  >
    <template #header>
      <div class="easter-egg__head">
        <div class="easter-egg__mark-wrap">
          <BatchMark :size="34" />
        </div>
        <div class="easter-egg__head-text">
          <div class="easter-egg__title-row">
            <span class="easter-egg__title">{{ t('easterEgg.modalTitle') }}</span>
            <span class="easter-egg__progress-pill">
              {{
                t('easterEgg.discoveredProgress', {
                  found: discoveredEasterEggs.length,
                  total: ALL_BADGES.length,
                })
              }}
            </span>
          </div>
          <div class="easter-egg__subtitle">{{ t('easterEgg.modalSubtitle') }}</div>
        </div>
      </div>
    </template>

    <!-- 默认模式：批处理守护者纪念卡 -->
    <div v-if="mode === 'card'" class="easter-egg__body">
      <div class="easter-egg__fortune">
        <div class="easter-egg__fortune-head">
          <span class="easter-egg__fortune-label">
            <Sparkles :size="13" aria-hidden="true" />
            <span>{{ t('easterEgg.fortuneLabel') }}</span>
            <span v-if="currentTenantLabel" class="easter-egg__tenant-chip">
              {{ currentTenantLabel }}
            </span>
          </span>
          <button type="button" class="easter-egg__mini-link" @click="rollFortune">
            <RefreshCw :size="12" aria-hidden="true" />
            <span>{{ t('easterEgg.btnNextFortune') }}</span>
          </button>
        </div>
        <p class="easter-egg__fortune-text">{{ currentFortune.text }}</p>
      </div>

      <!-- 4 枚会话彩蛋收集徽章 -->
      <div class="easter-egg__badges">
        <div
          v-for="badge in ALL_BADGES"
          :key="badge.key"
          class="easter-egg__badge"
          :class="{ 'is-unlocked': discoveredEasterEggs.includes(badge.key) }"
        >
          <CheckCircle2
            v-if="discoveredEasterEggs.includes(badge.key)"
            :size="13"
            class="easter-egg__badge-icon"
            aria-hidden="true"
          />
          <Award v-else :size="13" class="easter-egg__badge-icon" aria-hidden="true" />
          <span>{{ t(badge.labelKey) }}</span>
        </div>
      </div>

      <div class="easter-egg__quick-actions">
        <button type="button" class="easter-egg__action-card" @click="launchFireworks">
          <PartyPopper :size="16" class="easter-egg__action-icon" aria-hidden="true" />
          <span>{{ t('easterEgg.btnFireworks') }}</span>
        </button>
        <button type="button" class="easter-egg__action-card is-highlight" @click="openMiniGame">
          <Zap :size="16" class="easter-egg__action-icon" aria-hidden="true" />
          <span>{{ t('easterEgg.btnPlayMiniGame') }}</span>
        </button>
      </div>

      <p v-if="ambientHint" class="easter-egg__ambient">{{ ambientHint }}</p>
    </div>

    <!-- 隐藏彩蛋小游戏：10 秒全绿抢修挑战 -->
    <div v-else class="easter-egg__body">
      <div class="easter-egg__game-hud">
        <div class="easter-egg__hud-item">
          <span class="easter-egg__hud-label">{{ t('easterEgg.gameScore') }}</span>
          <span class="easter-egg__hud-val">{{ gameScore }}</span>
        </div>
        <div class="easter-egg__hud-item">
          <span class="easter-egg__hud-label">{{ t('easterEgg.gameCombo') }}</span>
          <span class="easter-egg__hud-val is-primary">x{{ Math.max(1, gameCombo) }}</span>
        </div>
        <div class="easter-egg__hud-item">
          <span class="easter-egg__hud-label">{{ t('easterEgg.gameTimeLeft') }}</span>
          <span
            class="easter-egg__hud-val"
            :class="{ 'is-danger': gameRunning && gameSecondsLeft <= 3 }"
          >
            {{ gameSecondsLeft.toFixed(1) }}s
          </span>
        </div>
        <div class="easter-egg__hud-item">
          <span class="easter-egg__hud-label">{{ t('easterEgg.gameBest') }}</span>
          <span class="easter-egg__hud-val">{{ gameBestScore }}</span>
        </div>
      </div>

      <div class="easter-egg__timer-track" aria-hidden="true">
        <div class="easter-egg__timer-fill" :style="{ width: `${timerPercent}%` }" />
      </div>

      <div class="easter-egg__grid">
        <button
          v-for="(node, idx) in gameNodes"
          :key="node.code"
          type="button"
          class="easter-egg__node"
          :class="{
            'is-failed': node.status === 'FAILED',
            'is-rescued': node.flashOk,
          }"
          :disabled="!gameRunning"
          @click="rescueNode(idx)"
        >
          <span class="easter-egg__node-code">{{ node.code }}</span>
          <span class="easter-egg__node-state">
            {{
              node.status === 'FAILED' ? t('easterEgg.gameNodeFailed') : t('easterEgg.gameNodeOk')
            }}
          </span>
        </button>
      </div>

      <div v-if="gameFinished" class="easter-egg__result">
        <Trophy :size="16" class="easter-egg__result-icon" aria-hidden="true" />
        <span class="easter-egg__result-rank">{{ gameRankLabel }}</span>
        <span class="easter-egg__result-desc">
          {{ t('easterEgg.gameResultTitle', { score: gameScore }) }}
        </span>
      </div>
      <p v-else-if="!gameRunning" class="easter-egg__game-intro">
        {{ t('easterEgg.gameIntro') }}
      </p>
    </div>

    <template #footer>
      <div class="easter-egg__footer">
        <template v-if="mode === 'card'">
          <span class="easter-egg__hint-code">↑↑↓↓←→←→BA · ⌘K bigsurprise</span>
          <el-button type="primary" @click="konamiModalOpen = false">
            {{ t('easterEgg.btnBackToOps') }}
          </el-button>
        </template>
        <template v-else>
          <el-button text @click="backToCard">{{ t('easterEgg.btnBackToCard') }}</el-button>
          <el-button type="primary" @click="startMiniGame">
            {{ gameFinished ? t('easterEgg.btnPlayAgain') : t('easterEgg.btnStartGame') }}
          </el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Award, CheckCircle2, PartyPopper, RefreshCw, Sparkles, Trophy, Zap } from '@lucide/vue'
  import BatchMark from '@/components/common/BatchMark.vue'
  import { useTenantStore } from '@/stores/tenant'
  import {
    discoveredEasterEggs,
    easterEggFireworkNonce,
    konamiModalOpen,
    markEasterEggDiscovered,
    pickOpsFortune,
    resolveAmbientCareHint,
    triggerCelebrationBurst,
    type EasterEggDiscoveryKey,
  } from '@/composables/useEasterEggs'

  interface ConfettiParticle {
    x: number
    y: number
    vx: number
    vy: number
    size: number
    color: string
    rotation: number
    vr: number
    alpha: number
  }

  interface RescueNodeItem {
    code: string
    status: 'OK' | 'FAILED'
    flashOk: boolean
  }

  const ALL_BADGES: ReadonlyArray<{ key: EasterEggDiscoveryKey; labelKey: string }> = [
    { key: 'logo', labelKey: 'easterEgg.badgeLogo' },
    { key: 'konami', labelKey: 'easterEgg.badgeKonami' },
    { key: 'command', labelKey: 'easterEgg.badgeCommand' },
    { key: 'game', labelKey: 'easterEgg.badgeGame' },
  ]

  const GAME_DURATION_MS = 10000
  const NODE_CODES = [
    'IN-01',
    'CHK-02',
    'MAP-03',
    'AGG-04',
    'DAG-05',
    'STL-06',
    'AUD-07',
    'EXP-08',
    'EOD-09',
  ] as const

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const mode = ref<'card' | 'game'>('card')
  const currentFortune = ref(pickOpsFortune(t))
  const ambientHint = computed(() => resolveAmbientCareHint(t))
  const currentTenantLabel = computed(() => tenant.tenantId || '')

  // ── 瞬态 Canvas 礼花粒子庆典（尊重 prefers-reduced-motion） ──
  const confettiCanvasRef = ref<HTMLCanvasElement | null>(null)
  const burstActive = ref(false)
  let confettiRaf = 0
  let particles: ConfettiParticle[] = []

  function prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
  }

  function resolveThemePalette(): string[] {
    if (typeof window === 'undefined') return []
    const styles = getComputedStyle(document.documentElement)
    const keys = ['--color-primary', '--color-success', '--color-warning', '--color-danger']
    return keys.map((k) => styles.getPropertyValue(k).trim()).filter((v) => v.length > 0)
  }

  function spawnWave(
    width: number,
    height: number,
    originX: number,
    originY: number,
    palette: string[],
  ) {
    for (let i = 0; i < 42; i++) {
      const angle = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.25
      const speed = 3.2 + Math.random() * 5.8
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.4,
        size: 4 + Math.random() * 4.5,
        color: palette[i % palette.length] || 'currentColor',
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.24,
        alpha: 1,
      })
    }
    void width
    void height
  }

  function stopConfetti() {
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf)
      confettiRaf = 0
    }
    particles = []
    burstActive.value = false
  }

  async function playConfettiBurst() {
    if (prefersReducedMotion()) return
    burstActive.value = true
    await nextTick()
    const canvas = confettiCanvasRef.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const palette = resolveThemePalette()
    if (palette.length === 0) {
      stopConfetti()
      return
    }
    spawnWave(width, height, width * 0.32, height * 0.38, palette)
    spawnWave(width, height, width * 0.68, height * 0.34, palette)

    if (confettiRaf) cancelAnimationFrame(confettiRaf)
    const step = () => {
      ctx.clearRect(0, 0, width, height)
      const next: ConfettiParticle[] = []
      for (const p of particles) {
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.14
        p.vx *= 0.985
        p.rotation += p.vr
        p.alpha -= 0.013
        if (p.alpha > 0.02 && p.y < height + 24) {
          ctx.save()
          ctx.globalAlpha = Math.max(0, p.alpha)
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
          ctx.restore()
          next.push(p)
        }
      }
      particles = next
      if (particles.length > 0) {
        confettiRaf = requestAnimationFrame(step)
      } else {
        stopConfetti()
      }
    }
    confettiRaf = requestAnimationFrame(step)
  }

  function launchFireworks() {
    triggerCelebrationBurst()
  }

  function rollFortune() {
    currentFortune.value = pickOpsFortune(t, currentFortune.value.index)
  }

  // ── 10 秒全绿抢修迷你游戏 ──
  const gameNodes = ref<RescueNodeItem[]>(createInitialNodes())
  const gameRunning = ref(false)
  const gameFinished = ref(false)
  const gameScore = ref(0)
  const gameCombo = ref(0)
  const gameBestScore = ref(0)
  const gameSecondsLeft = ref(GAME_DURATION_MS / 1000)

  let gameTickTimer: ReturnType<typeof setInterval> | null = null
  let gameSpawnTimer: ReturnType<typeof setInterval> | null = null
  let gameDeadline = 0

  function createInitialNodes(): RescueNodeItem[] {
    return NODE_CODES.map((code) => ({ code, status: 'OK', flashOk: false }))
  }

  const timerPercent = computed(() =>
    Math.max(0, Math.min(100, (gameSecondsLeft.value / (GAME_DURATION_MS / 1000)) * 100)),
  )

  const gameRankLabel = computed(() => {
    if (gameScore.value >= 16) return t('easterEgg.gameRankLegend')
    if (gameScore.value >= 10) return t('easterEgg.gameRankMaster')
    return t('easterEgg.gameRankSteady')
  })

  function clearGameTimers() {
    if (gameTickTimer) {
      clearInterval(gameTickTimer)
      gameTickTimer = null
    }
    if (gameSpawnTimer) {
      clearInterval(gameSpawnTimer)
      gameSpawnTimer = null
    }
  }

  function triggerRandomFailure() {
    const healthyIndexes = gameNodes.value
      .map((n, i) => (n.status === 'OK' ? i : -1))
      .filter((i) => i >= 0)
    if (healthyIndexes.length === 0) return
    const pick = healthyIndexes[Math.floor(Math.random() * healthyIndexes.length)]
    gameNodes.value[pick] = { ...gameNodes.value[pick], status: 'FAILED', flashOk: false }
  }

  function finishMiniGame() {
    clearGameTimers()
    gameRunning.value = false
    gameFinished.value = true
    gameSecondsLeft.value = 0
    gameNodes.value = createInitialNodes()
    if (gameScore.value > gameBestScore.value) {
      gameBestScore.value = gameScore.value
    }
    if (gameScore.value > 0) {
      markEasterEggDiscovered('game')
      triggerCelebrationBurst()
    }
  }

  function startMiniGame() {
    clearGameTimers()
    gameNodes.value = createInitialNodes()
    gameScore.value = 0
    gameCombo.value = 0
    gameFinished.value = false
    gameRunning.value = true
    gameDeadline = Date.now() + GAME_DURATION_MS
    gameSecondsLeft.value = GAME_DURATION_MS / 1000

    triggerRandomFailure()
    triggerRandomFailure()

    gameSpawnTimer = setInterval(() => {
      if (!gameRunning.value) return
      const activeFailed = gameNodes.value.filter((n) => n.status === 'FAILED').length
      if (activeFailed < 4) {
        triggerRandomFailure()
      }
    }, 520)

    gameTickTimer = setInterval(() => {
      const remain = Math.max(0, gameDeadline - Date.now())
      gameSecondsLeft.value = remain / 1000
      if (remain <= 0) {
        finishMiniGame()
      }
    }, 100)
  }

  function rescueNode(index: number) {
    if (!gameRunning.value) return
    const target = gameNodes.value[index]
    if (!target) return
    if (target.status !== 'FAILED') {
      gameCombo.value = 0
      return
    }
    gameCombo.value += 1
    gameScore.value += 1
    gameNodes.value[index] = { ...target, status: 'OK', flashOk: true }
    setTimeout(() => {
      const current = gameNodes.value[index]
      if (current && current.status === 'OK') {
        gameNodes.value[index] = { ...current, flashOk: false }
      }
    }, 260)
    triggerRandomFailure()
  }

  function openMiniGame() {
    mode.value = 'game'
    clearGameTimers()
    gameRunning.value = false
    gameFinished.value = false
    gameSecondsLeft.value = GAME_DURATION_MS / 1000
    gameNodes.value = createInitialNodes()
  }

  function backToCard() {
    clearGameTimers()
    gameRunning.value = false
    mode.value = 'card'
  }

  watch(konamiModalOpen, (opened) => {
    if (opened) {
      mode.value = 'card'
      rollFortune()
    } else {
      clearGameTimers()
      gameRunning.value = false
    }
  })

  watch(easterEggFireworkNonce, (nonce) => {
    if (nonce > 0) {
      void playConfettiBurst()
    }
  })

  onUnmounted(() => {
    clearGameTimers()
    stopConfetti()
  })
</script>

<style scoped>
  .easter-egg-confetti {
    position: fixed;
    inset: 0;
    z-index: 3000;
    pointer-events: none;
  }

  .easter-egg__head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .easter-egg__mark-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--color-primary) 12%, var(--surface-recessed));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-primary) 24%, transparent);
    flex-shrink: 0;
  }

  .easter-egg__head-text {
    min-width: 0;
    flex: 1;
  }

  .easter-egg__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .easter-egg__title {
    font-size: 16px;
    font-weight: 650;
    letter-spacing: -0.01em;
    color: var(--color-text-primary);
  }

  .easter-egg__progress-pill {
    display: inline-flex;
    align-items: center;
    height: 20px;
    padding: 0 7px;
    border-radius: var(--radius-pill);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
  }

  .easter-egg__subtitle {
    margin-top: 3px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-tertiary);
  }

  .easter-egg__body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .easter-egg__fortune {
    padding: 14px 16px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary-soft) 72%, var(--color-bg-card));
  }

  .easter-egg__fortune-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .easter-egg__fortune-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-primary-text);
  }

  .easter-egg__tenant-chip {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card));
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--color-primary-text);
  }

  .easter-egg__mini-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .easter-egg__mini-link:hover {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  }

  .easter-egg__fortune-text {
    margin: 0;
    font-size: 14.5px;
    font-weight: 500;
    line-height: 1.65;
    letter-spacing: 0.01em;
    color: var(--color-text-primary);
  }

  .easter-egg__badges {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .easter-egg__badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    border-radius: var(--radius-control);
    border: 1px dashed var(--color-border-light);
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .easter-egg__badge.is-unlocked {
    border-style: solid;
    border-color: color-mix(in srgb, var(--color-success) 38%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success-light) 65%, var(--color-bg-card));
    color: var(--color-success-text);
    font-weight: 600;
  }

  .easter-egg__badge-icon {
    flex-shrink: 0;
  }

  .easter-egg__quick-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .easter-egg__action-card {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 38px;
    padding: 0 12px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-emphasized);
  }

  .easter-egg__action-card:hover {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .easter-egg__action-card:active {
    transform: scale(0.97);
  }

  .easter-egg__action-card.is-highlight {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  .easter-egg__action-icon {
    flex-shrink: 0;
  }

  .easter-egg__ambient {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    text-align: center;
  }

  .easter-egg__game-hud {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .easter-egg__hud-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 7px 6px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .easter-egg__hud-label {
    font-size: 11px;
    color: var(--color-text-tertiary);
  }

  .easter-egg__hud-val {
    font-family: var(--font-mono);
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .easter-egg__hud-val.is-primary {
    color: var(--color-primary-text);
  }

  .easter-egg__hud-val.is-danger {
    color: var(--color-danger-text);
  }

  .easter-egg__timer-track {
    height: 5px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    overflow: hidden;
  }

  .easter-egg__timer-fill {
    height: 100%;
    border-radius: var(--radius-pill);
    background: var(--color-primary);
    transition: width 100ms linear;
  }

  .easter-egg__grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .easter-egg__node {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    height: 60px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-success) 32%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success-light) 55%, var(--color-bg-card));
    color: var(--color-success-text);
    cursor: pointer;
    transition:
      transform var(--motion-duration-fast) var(--motion-ease-emphasized),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .easter-egg__node:disabled {
    cursor: default;
    opacity: 0.78;
  }

  .easter-egg__node.is-failed {
    border-color: var(--color-danger);
    background: var(--color-danger-light);
    color: var(--color-danger-text);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-danger) 18%, transparent);
  }

  .easter-egg__node.is-rescued {
    transform: scale(1.04);
  }

  .easter-egg__node-code {
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 700;
  }

  .easter-egg__node-state {
    font-size: 11px;
    font-weight: 600;
  }

  .easter-egg__result {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 9px 12px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-success) 36%, var(--color-border-light));
    background: var(--color-success-light);
    color: var(--color-success-text);
    font-size: var(--font-size-xs);
  }

  .easter-egg__result-icon {
    flex-shrink: 0;
  }

  .easter-egg__result-rank {
    font-weight: 700;
  }

  .easter-egg__result-desc {
    color: var(--color-text-secondary);
  }

  .easter-egg__game-intro {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    text-align: center;
    line-height: 1.5;
  }

  .easter-egg__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    gap: 10px;
  }

  .easter-egg__hint-code {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--color-text-tertiary);
  }

  @media (prefers-reduced-motion: reduce) {
    .easter-egg__action-card,
    .easter-egg__node,
    .easter-egg__timer-fill {
      transition: none;
    }
    .easter-egg__action-card:active,
    .easter-egg__node.is-rescued {
      transform: none;
    }
  }
</style>
