import { computed, onBeforeUnmount, ref, watch } from 'vue'

/**
 * 零阻塞刷新视觉确认：
 * - 不通过 sleep 人为拖慢数据渲染，后端 15ms 返回即刻上屏；
 * - 但保证刷新图标至少完成一整圈顺滑旋转（默认 460ms），
 *   避免极速请求时按钮一帧未动、遮罩又因延迟未出现，让用户误判“没加载”。
 */
export function useRefreshSpin(busySource?: () => boolean, minSpinMs = 460) {
  const minSpinActive = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  function triggerSpin() {
    clearTimer()
    minSpinActive.value = true
    timer = setTimeout(() => {
      minSpinActive.value = false
      timer = null
    }, minSpinMs)
  }

  if (busySource) {
    watch(busySource, (busy, prev) => {
      if (busy && !prev) {
        triggerSpin()
      }
    })
  }

  onBeforeUnmount(clearTimer)

  const spinning = computed(() => minSpinActive.value || Boolean(busySource?.()))

  return {
    spinning,
    triggerSpin,
  }
}
