import { ElMessageBox } from 'element-plus'
import { h, watch } from 'vue'
import { useTenantStore } from '@/stores/tenant'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import { i18n } from '@/locales'

/**
 * 危险操作统一展示动作、对象、后果及可恢复性，并将确认绑定到打开时的业务上下文。
 *
 * 调用方在确认后继续执行，取消或上下文变化时收到同一取消拒绝；最终权限、状态与幂等
 * 仍由服务端裁决。不可恢复操作使用错误色，不能点击遮罩关闭。
 */
export interface DangerConfirmOptions {
  /** 动词:"删除" / "吊销" / "强制下线" / "终止" / "归档" 等 */
  verb: string
  /** 操作对象的业务描述,如 `API Key 「acme-prod」` 或 `工作流「订单清算」` */
  target: string
  /** 后果(用户能感知的影响),一句话说清,可省略 */
  consequence?: string
  /** 是否真不可恢复(吊销 / 永久删除 / 强制终止 / 物理删除) */
  irreversible?: boolean
  /**
   * 是否可在列表里恢复(启用/停用、暂停/恢复、挂起/激活等开关类操作)。
   * 只有显式声明才显示“可恢复”说明；重跑、取消、重放、清理等既非开关也非永久删除的操作不附说明，
   * 避免把不能撤销的动作说成可恢复。
   */
  reversible?: boolean
  /** 自定义 confirm 按钮文案;默认由 verb 生成 */
  confirmButtonText?: string
  /** 自定义取消按钮文案;默认 "取消" */
  cancelButtonText?: string
  /**
   * 同一确认框里附带可选的说明输入框（如审计说明），避免确认后再弹第二个框。
   * 提供时确认结果返回去掉首尾空白的说明，留空返回 undefined。
   */
  note?: { placeholder: string }
}

/**
 * 弹出危险确认框。用户点取消会 reject(throw),外层用 try/catch 处理。
 * 用户点确认 resolve void,上下文仍有效时继续后续业务逻辑；租户、主体、权限或维护状态变化按取消处理。
 */
export async function confirmDanger(opts: DangerConfirmOptions): Promise<string | undefined> {
  const t = i18n.global.t
  const {
    verb,
    target,
    consequence,
    irreversible = false,
    reversible = false,
    confirmButtonText,
    cancelButtonText = t('dangerConfirm.cancel'),
    note,
  } = opts

  // 清洗动词尾部的问号，避免拼接出「覆盖当前画布？（不可恢复）」或「确认覆盖当前画布？」
  const cleanVerb = verb.trim().replace(/[?？]+$/, '')
  // 英文动词与英文/引号目标拼接时自动补空格，避免出现 "DeleteJob" / "Archive\"foo\""
  const needsGap = /[A-Za-z0-9]$/.test(cleanVerb) && /^[\w"'«「『([]/.test(target)
  const actionTarget = needsGap ? `${cleanVerb} ${target}` : `${cleanVerb}${target}`
  const title = irreversible
    ? `${actionTarget}${t('dangerConfirm.irreversibleSuffix')}`
    : actionTarget
  const reversibility = irreversible
    ? t('dangerConfirm.irreversibleNote')
    : reversible
      ? t('dangerConfirm.reversibleNote')
      : null

  // 富文本内容：使用语义 CSS 类呈现后果与可恢复性，不可恢复提示以危险浅底警示条强调
  const content = h('div', { class: 'danger-confirm' }, [
    consequence ? h('div', { class: 'danger-confirm__consequence' }, consequence) : null,
    reversibility === null
      ? null
      : h(
          'div',
          {
            class: [
              'danger-confirm__note',
              irreversible ? 'danger-confirm__note--irreversible' : '',
            ],
          },
          reversibility,
        ),
  ])

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const app = useAppStore()
  let contextChanged = false
  // 确认只对打开时的上下文有效；同步观察可识别 A→B→A 和短暂维护窗口。
  const stop = watch(
    [
      () => tenant.tenantId,
      () => auth.isLoggedIn,
      () => auth.userInfo?.userId,
      () => auth.userInfo?.username,
      () => JSON.stringify([...(auth.userInfo?.permissions ?? [])].sort()),
      () => app.writesFrozen,
    ],
    () => {
      contextChanged = true
    },
    { flush: 'sync' },
  )
  try {
    const result: unknown = await ElMessageBox.confirm(content, title, {
      type: irreversible ? 'error' : 'warning',
      customClass: irreversible
        ? 'confirm-dialog confirm-dialog--danger'
        : 'confirm-dialog confirm-dialog--warning',
      confirmButtonText:
        confirmButtonText ??
        (irreversible
          ? t('dangerConfirm.confirmVerb', { verb: cleanVerb })
          : t('dangerConfirm.confirm')),
      cancelButtonText,
      confirmButtonClass: irreversible ? 'el-button--danger' : '',
      // 不可恢复操作:不让点 mask 关闭(避免误操作)
      closeOnClickModal: !irreversible,
      closeOnPressEscape: true,
      showClose: true,
      dangerouslyUseHTMLString: false,
      ...(note ? { showInput: true, inputPlaceholder: note.placeholder } : {}),
    })
    // 与 Element Plus 用户取消保持同一拒绝契约，调用方不能继续执行旧确认。
    if (contextChanged || app.writesFrozen) return Promise.reject('cancel')
    if (!note) return undefined
    // 带输入框时 Element Plus 解析为 { value, action }
    const value = (result as { value?: string } | undefined)?.value
    return value?.trim() || undefined
  } finally {
    stop()
  }
}
