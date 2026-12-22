import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick, ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { stubLocalStorage } from '@/test-utils/localStorage'

const storage = stubLocalStorage()

import { resetSavedFiltersForScope, useSavedFilters } from './useSavedFilters'

interface DemoFilters extends Record<string, unknown> {
  status: string
  keyword: string
}

function setup(
  pageKey = 'demo',
  userId?: () => string | undefined,
  tenantId?: () => string | undefined,
) {
  const current = { status: '', keyword: '' } as DemoFilters
  const applied: DemoFilters[] = []
  const handle = useSavedFilters<DemoFilters>({
    pageKey,
    getCurrent: () => ({ ...current }),
    apply: (f) => {
      applied.push(f)
      Object.assign(current, f)
    },
    userId,
    tenantId,
  })
  return { handle, current, applied }
}

describe('useSavedFilters', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('saves current filters as a named set and persists', () => {
    const { handle, current } = setup()
    current.status = 'FAILED'
    current.keyword = 'abc'
    const created = handle.save('我的失败筛选')
    expect(created).not.toBeNull()
    expect(handle.sets.value).toHaveLength(1)
    expect(handle.sets.value[0].name).toBe('我的失败筛选')
    expect(handle.sets.value[0].filters).toEqual({ status: 'FAILED', keyword: 'abc' })

    // 持久化:新建一个 handle 应读回
    const second = setup()
    expect(second.handle.sets.value).toHaveLength(1)
    expect(second.handle.sets.value[0].name).toBe('我的失败筛选')
  })

  it('save returns null for blank name', () => {
    const { handle } = setup()
    expect(handle.save('   ')).toBeNull()
    expect(handle.sets.value).toHaveLength(0)
  })

  it('same-name save overwrites instead of duplicating', () => {
    const { handle, current } = setup()
    current.status = 'A'
    handle.save('dup')
    current.status = 'B'
    handle.save('dup')
    expect(handle.sets.value).toHaveLength(1)
    expect(handle.sets.value[0].filters.status).toBe('B')
  })

  it('applySet writes filters back via apply()', () => {
    const { handle, current, applied } = setup()
    current.status = 'CANCELLED'
    const created = handle.save('c')!
    current.status = '' // 用户修改筛选条件
    handle.applySet(created.id)
    expect(applied.at(-1)).toEqual({ status: 'CANCELLED', keyword: '' })
    expect(current.status).toBe('CANCELLED')
  })

  it('snapshot is decoupled — mutating current does not change saved set', () => {
    const { handle, current } = setup()
    current.status = 'X'
    handle.save('snap')
    current.status = 'MUTATED'
    expect(handle.sets.value[0].filters.status).toBe('X')
  })

  it('remove and rename', () => {
    const { handle, current } = setup()
    current.status = 'A'
    const a = handle.save('a')!
    current.status = 'B'
    handle.save('b')
    expect(handle.sets.value).toHaveLength(2)
    handle.rename(a.id, 'renamed')
    expect(handle.sets.value.find((s) => s.id === a.id)?.name).toBe('renamed')
    handle.remove(a.id)
    expect(handle.sets.value).toHaveLength(1)
    expect(handle.sets.value.find((s) => s.id === a.id)).toBeUndefined()
  })

  it('export / import round-trips', () => {
    const { handle, current } = setup('p1')
    current.status = 'A'
    handle.save('one')
    current.status = 'B'
    handle.save('two')
    const json = handle.exportSets()

    const fresh = setup('p2')
    const n = fresh.handle.importSets(json)
    expect(n).toBe(2)
    expect(fresh.handle.sets.value).toHaveLength(2)
    expect(fresh.handle.sets.value.map((s) => s.name).sort()).toEqual(['one', 'two'])
  })

  it('importSets ignores malformed json', () => {
    const { handle } = setup()
    expect(handle.importSets('not json')).toBe(0)
    expect(handle.importSets('{"a":1}')).toBe(0)
    expect(handle.sets.value).toHaveLength(0)
  })

  it('isolates storage per user', () => {
    const a = setup('shared', () => 'userA')
    a.current.status = 'A'
    a.handle.save('a-set')
    const b = setup('shared', () => 'userB')
    expect(b.handle.sets.value).toHaveLength(0)
  })

  it('isolates saved filters by tenant for the same user and page', () => {
    const ta = setup('demo', () => 'u1', () => 'ta')
    ta.current.status = 'A'
    ta.handle.save('tenant-a')

    const tb = setup('demo', () => 'u1', () => 'tb')
    expect(tb.handle.sets.value).toHaveLength(0)
    tb.current.status = 'B'
    tb.handle.save('tenant-b')

    const taAgain = setup('demo', () => 'u1', () => 'ta')
    expect(taAgain.handle.sets.value.map((s) => s.name)).toEqual(['tenant-a'])
    const tbAgain = setup('demo', () => 'u1', () => 'tb')
    expect(tbAgain.handle.sets.value.map((s) => s.name)).toEqual(['tenant-b'])
  })

  it('reactively reloads saved filters when tenant changes', async () => {
    const tenant = ref('ta')
    const user = ref('u1')
    const current = { status: '', keyword: '' } as DemoFilters
    const handle = useSavedFilters<DemoFilters>({
      pageKey: 'demo',
      tenantId: () => tenant.value,
      userId: () => user.value,
      getCurrent: () => ({ ...current }),
      apply: (filters) => Object.assign(current, filters),
    })
    current.status = 'A'
    handle.save('tenant-a')
    expect(handle.sets.value).toHaveLength(1)

    tenant.value = 'tb'
    await nextTick()
    expect(handle.sets.value).toHaveLength(0)
    current.status = 'B'
    handle.save('tenant-b')

    tenant.value = 'ta'
    await nextTick()
    expect(handle.sets.value.map((s) => s.name)).toEqual(['tenant-a'])
  })

  it('migrates legacy filters once to the claiming tenant and keeps legacy raw data', () => {
    const legacyKey = `${STORAGE_KEYS.savedFiltersLegacyPrefix}:u1:demo`
    const legacyRaw = JSON.stringify([
      { id: 'legacy-1', name: '旧筛选', filters: { status: 'FAILED', keyword: 'old' }, createdAt: 1 },
    ])
    storage.set(legacyKey, legacyRaw)

    const ta = setup('demo', () => 'u1', () => 'ta')
    expect(ta.handle.sets.value.map((s) => s.name)).toEqual(['旧筛选'])
    const scopedKey = `${STORAGE_KEYS.savedFiltersScopedPrefix}:ta:u1:demo`
    expect(storage.get(scopedKey)).toContain('旧筛选')
    expect(storage.get(legacyKey)).toBe(legacyRaw)

    const repeat = setup('demo', () => 'u1', () => 'ta')
    expect(repeat.handle.sets.value.map((s) => s.name)).toEqual(['旧筛选'])
    const tb = setup('demo', () => 'u1', () => 'tb')
    expect(tb.handle.sets.value).toHaveLength(0)
  })

  it('resets only the current tenant and user filters without resurrecting legacy data', () => {
    const legacyKey = `${STORAGE_KEYS.savedFiltersLegacyPrefix}:u1:demo`
    storage.set(
      legacyKey,
      JSON.stringify([
        { id: 'legacy-1', name: '旧筛选', filters: { status: 'A', keyword: '' }, createdAt: 1 },
      ]),
    )
    const ta = setup('demo', () => 'u1', () => 'ta')
    expect(ta.handle.sets.value).toHaveLength(1)
    const tb = setup('demo', () => 'u1', () => 'tb')
    tb.current.status = 'B'
    tb.handle.save('tenant-b')
    const draftKey = `${STORAGE_KEYS.jobWizardDraftPrefix}ta:1`
    storage.set(draftKey, 'draft-data')

    expect(resetSavedFiltersForScope('ta', 'u1')).toBe(true)
    expect(resetSavedFiltersForScope('', 'u1')).toBe(false)

    const taAfter = setup('demo', () => 'u1', () => 'ta')
    expect(taAfter.handle.sets.value).toHaveLength(0)
    expect(storage.get(legacyKey)).toContain('旧筛选')
    expect(
      storage.get(`${STORAGE_KEYS.savedFiltersResetPrefix}:ta:u1`),
    ).toBe('1')
    expect(storage.get(draftKey)).toBe('draft-data')
    const tbAgain = setup('demo', () => 'u1', () => 'tb')
    expect(tbAgain.handle.sets.value.map((s) => s.name)).toEqual(['tenant-b'])
  })

  it('falls back to empty filtered sets on corrupted storage', () => {
    const scopedKey = `${STORAGE_KEYS.savedFiltersScopedPrefix}:ta:u1:demo`
    storage.set(scopedKey, '{broken json')
    const handle = setup('demo', () => 'u1', () => 'ta')
    expect(handle.handle.sets.value).toHaveLength(0)
  })

  it('keeps in-memory sets available when storage is unavailable', () => {
    const originalGet = localStorage.getItem
    const originalSet = localStorage.setItem
    localStorage.getItem = () => {
      throw new Error('storage blocked')
    }
    localStorage.setItem = () => {
      throw new Error('storage blocked')
    }
    try {
      const handle = setup('demo', () => 'u1', () => 'ta')
      expect(handle.handle.sets.value).toHaveLength(0)
      expect(handle.handle.save('内存筛选')).not.toBeNull()
      expect(handle.handle.sets.value).toHaveLength(1)
    } finally {
      localStorage.getItem = originalGet
      localStorage.setItem = originalSet
    }
  })
})
