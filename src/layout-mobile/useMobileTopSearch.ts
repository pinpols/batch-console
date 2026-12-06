import {
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  readonly,
  ref,
  type Ref,
} from 'vue'

export interface MobileTopSearchAction {
  id: symbol
  active: Readonly<Ref<boolean>>
  label: string
  toggle: () => void
}

const currentAction = ref<MobileTopSearchAction | null>(null)

/**
 * 在移动端顶栏右侧液态玻璃胶囊中注册当前页面的搜索触发按钮。
 *
 * 兼容 `<keep-alive>`：切出页面（`onDeactivated`）时自动释放，重新切回（`onActivated`）时恢复。
 */
export function useRegisterMobileTopSearch(options: {
  active: Readonly<Ref<boolean>>
  label: string
  toggle: () => void
}) {
  const id = Symbol('mobile-top-search')
  const action: MobileTopSearchAction = { id, ...options }

  const bind = () => {
    currentAction.value = action
  }
  const unbind = () => {
    if (currentAction.value?.id === id) {
      currentAction.value = null
    }
  }

  onMounted(bind)
  onActivated(bind)
  onDeactivated(unbind)
  onBeforeUnmount(unbind)
}

export function useMobileTopSearchState() {
  return readonly(currentAction)
}

/** 供测试直接触发当前激活页面的顶栏搜索按钮 */
export function triggerMobileTopSearch() {
  currentAction.value?.toggle()
}
