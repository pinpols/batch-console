export type ReleaseChangeKind = 'feature' | 'improvement' | 'fix'

export interface LocalizedText {
  'zh-CN': string
  'en-US': string
}

export interface ReleaseNoteItem {
  kind: ReleaseChangeKind
  text: LocalizedText
}

export interface ReleaseNoteEntry {
  version: string
  date: string
  title: LocalizedText
  summary: LocalizedText
  items: ReleaseNoteItem[]
}

const KIND_ALIAS: Record<string, ReleaseChangeKind> = {
  新增: 'feature',
  feat: 'feature',
  feature: 'feature',
  new: 'feature',
  优化: 'improvement',
  改进: 'improvement',
  perf: 'improvement',
  improvement: 'improvement',
  improved: 'improvement',
  修复: 'fix',
  fix: 'fix',
  fixed: 'fix',
}

function parseSemverParts(version: string): [number, number, number] {
  const cleaned = version.replace(/^v/i, '').split('-', 1)[0] ?? ''
  const [major = 0, minor = 0, patch = 0] = cleaned.split('.').map((part) => Number(part) || 0)
  return [major, minor, patch]
}

export function compareReleaseEntriesDesc(a: ReleaseNoteEntry, b: ReleaseNoteEntry): number {
  const [aMaj, aMin, aPat] = parseSemverParts(a.version)
  const [bMaj, bMin, bPat] = parseSemverParts(b.version)
  if (aMaj !== bMaj) return bMaj - aMaj
  if (aMin !== bMin) return bMin - aMin
  if (aPat !== bPat) return bPat - aPat
  return b.date.localeCompare(a.date)
}

function parseBulletItem(line: string): ReleaseNoteItem | null {
  const match = line.match(/^-\s*\[([^\]]+)\]\s*(.+)$/)
  if (!match) return null
  const rawKind = (match[1] ?? '').trim().toLowerCase()
  const kind = KIND_ALIAS[rawKind] ?? 'improvement'
  const rawBody = (match[2] ?? '').trim()
  if (!rawBody) return null
  const sepIndex = rawBody.indexOf(' | ')
  if (sepIndex >= 0) {
    const zh = rawBody.slice(0, sepIndex).trim()
    const en = rawBody.slice(sepIndex + 3).trim() || zh
    return { kind, text: { 'zh-CN': zh, 'en-US': en } }
  }
  return { kind, text: { 'zh-CN': rawBody, 'en-US': rawBody } }
}

/**
 * 解析 `src/releases/*.md` 极简 Markdown 更新日志：
 * - `draft: true` 的草稿文件自动跳过，不对外展示；
 * - `titleEn` / `summaryEn` / `| English` 均为可选，未填时自动回退中文。
 */
export function parseReleaseNoteMarkdown(raw: string): ReleaseNoteEntry | null {
  const normalized = raw.replace(/\r\n/g, '\n').trim()
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n*([\s\S]*)$/)
  if (!fmMatch) return null

  const meta: Record<string, string> = {}
  for (const line of (fmMatch[1] ?? '').split('\n')) {
    const idx = line.indexOf(':')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const value = line
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
    meta[key] = value
  }

  if (meta.draft?.toLowerCase() === 'true') return null
  const version = (meta.version ?? '').replace(/^v/i, '').trim()
  const date = (meta.date ?? '').trim()
  const titleZh = (meta.title ?? '').trim()
  if (!version || !titleZh) return null

  const summaryZh = (meta.summary ?? '').trim()
  const items: ReleaseNoteItem[] = []
  for (const line of (fmMatch[2] ?? '').split('\n')) {
    const item = parseBulletItem(line.trim())
    if (item) items.push(item)
  }

  return {
    version,
    date,
    title: { 'zh-CN': titleZh, 'en-US': (meta.titleEn ?? '').trim() || titleZh },
    summary: { 'zh-CN': summaryZh, 'en-US': (meta.summaryEn ?? '').trim() || summaryZh },
    items,
  }
}

const rawReleaseModules = import.meta.glob('../releases/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

/**
 * 自动从 `src/releases/*.md` 收集所有非草稿版本日志并按版本号倒序排列。
 */
export const RELEASE_NOTES: readonly ReleaseNoteEntry[] = Object.values(rawReleaseModules)
  .map((raw) => parseReleaseNoteMarkdown(raw))
  .filter((entry): entry is ReleaseNoteEntry => entry !== null)
  .sort(compareReleaseEntriesDesc)

export const LATEST_RELEASE_VERSION: string = RELEASE_NOTES[0]?.version ?? '1.0.0'
