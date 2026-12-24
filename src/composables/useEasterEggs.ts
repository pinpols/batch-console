import { onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'

export type EasterEggCommandKind = 'blessing' | 'coffee' | 'konami'
export type EasterEggDiscoveryKey = 'logo' | 'konami' | 'command' | 'game'

const BRAND_TAP_TARGET = 7
const BRAND_TAP_WINDOW_MS = 3000
const BRAND_AURORA_DURATION_MS = 2400

const KONAMI_SEQUENCE = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
] as const

const FORTUNE_KEYS = [
  'easterEgg.fortuneAllGreen',
  'easterEgg.fortuneOnTimeFiles',
  'easterEgg.fortuneCleanDag',
  'easterEgg.fortuneZeroAlert',
  'easterEgg.fortuneSmoothEod',
  'easterEgg.fortuneFastRecovery',
] as const

/** 全局彩蛋状态（仅内存态，不写本地存储、不触发网络请求）。 */
export const brandAuroraActive = ref(false)
export const konamiModalOpen = ref(false)
export const discoveredEasterEggs = ref<EasterEggDiscoveryKey[]>([])
export const easterEggFireworkNonce = ref(0)

let brandTapTimestamps: number[] = []
let auroraTimer: ReturnType<typeof setTimeout> | null = null

export function markEasterEggDiscovered(key: EasterEggDiscoveryKey): void {
  if (!discoveredEasterEggs.value.includes(key)) {
    discoveredEasterEggs.value = [...discoveredEasterEggs.value, key]
  }
}

export function triggerCelebrationBurst(): void {
  easterEggFireworkNonce.value += 1
}

export function resetEasterEggStateForTests() {
  brandTapTimestamps = []
  brandAuroraActive.value = false
  konamiModalOpen.value = false
  discoveredEasterEggs.value = []
  easterEggFireworkNonce.value = 0
  if (auroraTimer) {
    clearTimeout(auroraTimer)
    auroraTimer = null
  }
}

/** 随机抽取一条运维祝福语（传入上次索引可避免连抽重复）。 */
export function pickOpsFortune(
  t: (key: string) => string,
  excludeIndex = -1,
): { index: number; text: string } {
  const total = FORTUNE_KEYS.length
  let index = Math.floor(Math.random() * total)
  if (index === excludeIndex) {
    index = (index + 1) % total
  }
  return { index, text: t(FORTUNE_KEYS[index]) }
}

/** 深夜（0:00–4:59）或 1024 程序员节返回温和关怀语，其余时段返回空串保持常态零变化。 */
export function resolveAmbientCareHint(t: (key: string) => string, now: Date = new Date()): string {
  const month = now.getMonth() + 1
  const day = now.getDate()
  if (month === 10 && day === 24) return t('easterEgg.ambient1024')
  const hour = now.getHours()
  if (hour >= 0 && hour < 5) return t('easterEgg.ambientLateNight')
  return ''
}

/** 品牌标志 7 连击检测：3 秒内点满 7 次触发极光微光与随机运维祈福。 */
export function registerBrandTap(t: (key: string) => string, nowMs: number = Date.now()): boolean {
  brandTapTimestamps = brandTapTimestamps.filter((ts) => nowMs - ts <= BRAND_TAP_WINDOW_MS)
  brandTapTimestamps.push(nowMs)
  if (brandTapTimestamps.length < BRAND_TAP_TARGET) return false

  brandTapTimestamps = []
  brandAuroraActive.value = true
  markEasterEggDiscovered('logo')
  if (auroraTimer) clearTimeout(auroraTimer)
  auroraTimer = setTimeout(() => {
    brandAuroraActive.value = false
    auroraTimer = null
  }, BRAND_AURORA_DURATION_MS)

  const { text } = pickOpsFortune(t)
  ElMessage.success({ message: text, duration: 3600 })
  return true
}

/** 命令面板隐藏暗号匹配：仅精确命中暗号时返回彩蛋类型，常态零露面。 */
export function matchEasterEggCommand(rawTerm: string): EasterEggCommandKind | null {
  const normalized = rawTerm.trim().toLowerCase()
  if (!normalized) return null
  if (
    normalized === 'konami' ||
    normalized === '彩蛋' ||
    normalized === 'easter' ||
    normalized === 'bigsurprise' ||
    normalized === 'bigaurpise' ||
    normalized === 'surprise' ||
    normalized === '烟花' ||
    normalized === '惊喜'
  ) {
    return 'konami'
  }
  if (normalized === 'coffee' || normalized === '咖啡') {
    return 'coffee'
  }
  if (
    normalized === 'goodluck' ||
    normalized === '跑批顺利' ||
    normalized === '1024' ||
    normalized === '全绿'
  ) {
    return 'blessing'
  }
  return null
}

/** 执行命令面板隐藏彩蛋动作：按当前时段或暗号给出专属反馈。 */
export function triggerEasterEggCommand(
  kind: EasterEggCommandKind,
  t: (key: string) => string,
  now: Date = new Date(),
): void {
  markEasterEggDiscovered('command')
  if (kind === 'konami') {
    konamiModalOpen.value = true
    triggerCelebrationBurst()
    return
  }
  if (kind === 'coffee') {
    ElMessage.info({ message: t('easterEgg.coffeeToast'), duration: 3600 })
    return
  }
  const ambient = resolveAmbientCareHint(t, now)
  if (ambient) {
    ElMessage.success({ message: ambient, duration: 3600 })
    return
  }
  if (now.getDay() === 5) {
    ElMessage.success({ message: t('easterEgg.fridayBlessing'), duration: 3600 })
    return
  }
  const { text } = pickOpsFortune(t)
  ElMessage.success({ message: text, duration: 3600 })
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/** 全局 Konami 秘籍监听（↑↑↓↓←→←→BA），输入框焦点时自动忽略。 */
export function useKonamiEasterEgg() {
  let cursor = 0

  function onKeydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (isEditableTarget(event.target)) return
    const key = event.key.toLowerCase()
    if (key === KONAMI_SEQUENCE[cursor]) {
      cursor += 1
      if (cursor === KONAMI_SEQUENCE.length) {
        cursor = 0
        markEasterEggDiscovered('konami')
        konamiModalOpen.value = true
        triggerCelebrationBurst()
      }
      return
    }
    cursor = key === KONAMI_SEQUENCE[0] ? 1 : 0
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', onKeydown)
  })
}
