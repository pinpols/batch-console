import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = fileURLToPath(new URL('../../', import.meta.url))
const source = readFileSync(join(root, 'public/app-bootstrap.js'), 'utf8')

function loadBootstrap({ mounted = false, storageThrows = false } = {}) {
  const listeners = new Map()
  const values = new Map()
  let reloads = 0
  const sessionStorage = storageThrows
    ? {
        getItem() {
          throw new Error('storage denied')
        },
        setItem() {
          throw new Error('storage denied')
        },
      }
    : {
        getItem(key) {
          return values.get(key) ?? null
        },
        setItem(key, value) {
          values.set(key, String(value))
        },
      }
  const localStorage = {
    getItem() {
      return null
    },
    setItem() {},
    removeItem() {},
  }
  const window = {
    location: {
      reload() {
        reloads += 1
      },
    },
    matchMedia() {
      return { matches: false }
    },
    addEventListener(type, handler) {
      listeners.set(type, handler)
    },
    removeEventListener() {},
  }
  const document = {
    documentElement: {
      classList: { add() {} },
      setAttribute() {},
    },
    querySelector(selector) {
      return mounted && selector === '.app-startup' ? null : {}
    },
  }
  const context = vm.createContext({
    window,
    document,
    localStorage,
    sessionStorage,
    Date,
    Number,
  })
  vm.runInContext(source, context)
  return {
    trigger(type, event) {
      listeners.get(type)?.(event)
    },
    reloads: () => reloads,
    stored: values,
  }
}

test('启动期脚本或样式失败只触发一次短窗口重载，避免刷新循环', () => {
  const harness = loadBootstrap()
  const link = { tagName: 'LINK', rel: 'stylesheet' }
  harness.trigger('error', { target: link })
  assert.equal(harness.reloads(), 1)
  harness.trigger('error', { target: { tagName: 'SCRIPT' } })
  assert.equal(harness.reloads(), 1, '同一窗口内不得重复刷新导致循环')
})

test('已挂载后的资源错误、非资源错误与存储不可用不触发整页刷新', () => {
  const mounted = loadBootstrap({ mounted: true })
  mounted.trigger('error', { target: { tagName: 'LINK', rel: 'stylesheet' } })
  assert.equal(mounted.reloads(), 0)

  const normal = loadBootstrap()
  normal.trigger('error', { target: { tagName: 'IMG' } })
  normal.trigger('error', { target: { tagName: 'LINK', rel: 'icon' } })
  normal.trigger('error', { target: undefined })
  assert.equal(normal.reloads(), 0)

  const denied = loadBootstrap({ storageThrows: true })
  denied.trigger('error', { target: { tagName: 'SCRIPT' } })
  assert.equal(denied.reloads(), 0)
})
