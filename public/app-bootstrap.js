/**
 * Vue 挂载前的同步引导：先应用主题，再为受限浏览器提供会话级存储兜底。
 * 保持为同源外部脚本，避免生产 CSP 放开内联脚本。
 */
;(function applyInitialTheme() {
  try {
    var value = localStorage.getItem('batch-console:theme')
    var dark
    if (value === 'dark') dark = true
    else if (value === 'light') dark = false
    else dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    if (dark) document.documentElement.classList.add('dark')
    var accent = localStorage.getItem('batch-console:theme-accent')
    if (accent === 'sky') accent = 'teal'
    if (accent === 'terracotta' || accent === 'graphite') accent = 'berry'
    if (accent === 'teal' || accent === 'violet' || accent === 'berry') {
      document.documentElement.setAttribute('data-accent', accent)
    }
    var fontFamily = localStorage.getItem('batch-console:font-family')
    if (fontFamily === 'cjk' || fontFamily === 'mono') {
      document.documentElement.setAttribute('data-font-family', fontFamily)
    }
    var fontScale = localStorage.getItem('batch-console:font-scale')
    if (fontScale === 'compact' || fontScale === 'comfortable') {
      document.documentElement.setAttribute('data-font-scale', fontScale)
    }
  } catch (_) {
    // localStorage 不可用时由下面的存储兜底接管。
  }
})()

;(function installStartupAssetRecovery() {
  // 启动期核心 JS/CSS 资源失败时允许一次短窗口重载恢复；已挂载后交由路由错误处理。
  var RELOAD_KEY = 'batch-console:startup-asset-reload-at'
  var RELOAD_WINDOW_MS = 15000
  window.addEventListener(
    'error',
    function (event) {
      var target = event && event.target
      var tag = target && target.tagName
      if (tag !== 'SCRIPT' && tag !== 'LINK') return
      var rel = target && target.rel ? String(target.rel).toLowerCase() : ''
      if (tag === 'LINK' && rel !== 'stylesheet') return
      // 应用已挂载后的样式/字体失败不触发整页刷新。
      if (typeof document !== 'undefined' && !document.querySelector('.app-startup')) return
      try {
        var last = Number(sessionStorage.getItem(RELOAD_KEY) || '0')
        var now = Date.now()
        if (Number.isFinite(last) && last > 0 && now - last < RELOAD_WINDOW_MS) return
        sessionStorage.setItem(RELOAD_KEY, String(now))
        window.location.reload()
      } catch (_) {
        // 存储不可用时退化为不自动刷新，避免无限循环。
      }
    },
    true,
  )
})()

;(function installStorageFallback() {
  try {
    var probeKey = '__ls_probe__'
    localStorage.setItem(probeKey, '1')
    localStorage.removeItem(probeKey)
  } catch (_) {
    var store = Object.create(null)
    var shim = {
      getItem: function (key) {
        return key in store ? store[key] : null
      },
      setItem: function (key, value) {
        store[key] = String(value)
      },
      removeItem: function (key) {
        delete store[key]
      },
      clear: function () {
        store = Object.create(null)
      },
      key: function (index) {
        return Object.keys(store)[index] || null
      },
    }
    Object.defineProperty(shim, 'length', {
      get: function () {
        return Object.keys(store).length
      },
    })
    try {
      Object.defineProperty(window, 'localStorage', {
        value: shim,
        writable: false,
        configurable: true,
      })
    } catch (_) {
      // 某些浏览器冻结了 window 属性，后续业务仍会走自身的错误处理。
    }
  }
})()
