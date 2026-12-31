type MermaidApi = typeof import('mermaid').default
export type MermaidRenderTheme = 'neutral' | 'dark'

let mermaidModulePromise: Promise<MermaidApi> | null = null
let initializedTheme: MermaidRenderTheme | null = null

function resolveCurrentMermaidTheme(): MermaidRenderTheme {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark'
  }
  return 'neutral'
}

/**
 * 按需加载工作流 / AI 示意图渲染器，避免普通页面承担 Mermaid 的大体积依赖。
 *
 * 渲染参数与配对后端架构图制图标准（mermaid-diagram-style.md）保持一致：
 * - 明暗双主题自动切换 neutral / dark，与半透明角色 classDef 配色协同；
 * - flowchart 使用 linear 直线折角与 32/48 节点间距，sequence 关闭底部重复参与方。
 */
export async function loadMermaid(theme?: MermaidRenderTheme): Promise<MermaidApi> {
  mermaidModulePromise ??= import('mermaid').then(({ default: mermaid }) => mermaid)
  const mermaid = await mermaidModulePromise
  const targetTheme = theme ?? resolveCurrentMermaidTheme()
  if (initializedTheme !== targetTheme) {
    mermaid.initialize({
      startOnLoad: false,
      theme: targetTheme,
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      // Mermaid 11 以全局 htmlLabels 为准；同时保留 flowchart 配置兼容旧版。
      // 使用原生 SVG <text>，避免安全净化移除 foreignObject 后节点只剩色块。
      htmlLabels: false,
      flowchart: {
        htmlLabels: false,
        curve: 'linear',
        nodeSpacing: 36,
        rankSpacing: 54,
        padding: 15,
      },
      sequence: {
        mirrorActors: false,
      },
      securityLevel: 'strict',
    })
    initializedTheme = targetTheme
  }
  return mermaid
}
