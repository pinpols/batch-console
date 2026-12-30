export type Segment = { start: number; end: number }
type Preview = {
  mode: 'incomplete' | 'full-day' | 'same-day' | 'overnight'
  segments: Segment[]
  rangeInvalid: boolean
  fullDueCrossDay: boolean
}

export interface WindowTrackInput {
  id: number
  windowCode: string
  windowName: string
  timezone: string
  startTime: string
  endTime: string
  allowCrossDay: boolean
  enabled: boolean
}

export interface WindowTrackItem {
  id: number
  windowCode: string
  windowName: string
  timezone: string
  startTime: string
  endTime: string
  mode: Preview['mode']
  segments: Segment[]
}

export interface WindowOverlapRange {
  start: number
  end: number
  label: string
  windowCodes: string[]
}

export interface WindowOverlapSummary {
  tracks: WindowTrackItem[]
  overlapRanges: WindowOverlapRange[]
  gapRanges: WindowOverlapRange[]
  hasMultipleTimezones: boolean
  timezones: string[]
}

function seconds(value: string | null | undefined): number | null {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value ?? '')
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  const second = Number(match[3] ?? 0)
  if (hour > 23 || minute > 59 || second > 59) return null
  return hour * 3600 + minute * 60 + second
}

/** 与 DefaultResourceScheduler 的日内判断一致；写入校验单独提示。 */
export function windowPreview(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  allowCrossDay: boolean,
): Preview {
  const start = seconds(startTime)
  const end = seconds(endTime)
  if (start === null || end === null)
    return { mode: 'incomplete', segments: [], rangeInvalid: false, fullDueCrossDay: false }
  const rangeInvalid = !allowCrossDay && start >= end
  const fullDueCrossDay = allowCrossDay && start < end
  if (start === end || fullDueCrossDay)
    return { mode: 'full-day', segments: [{ start: 0, end: 1 }], rangeInvalid, fullDueCrossDay }
  if (start > end)
    return {
      mode: 'overnight',
      segments: [
        { start: 0, end: end / 86400 },
        { start: start / 86400, end: 1 },
      ],
      rangeInvalid,
      fullDueCrossDay,
    }
  return {
    mode: 'same-day',
    segments: [{ start: start / 86400, end: end / 86400 }],
    rangeInvalid,
    fullDueCrossDay,
  }
}

function formatRatioClock(ratio: number): string {
  const clamped = Math.max(0, Math.min(86400, Math.round(ratio * 86400)))
  if (clamped >= 86400) return '24:00'
  const totalMinutes = Math.floor(clamped / 60)
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0')
  const mm = String(totalMinutes % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

/** 汇总所有已启用批次窗口的 24h 时间带、重叠区间与空档区间，用于多窗口叠加对照。 */
export function summarizeWindowOverlaps(windows: WindowTrackInput[]): WindowOverlapSummary {
  const tracks: WindowTrackItem[] = []
  const points = new Set<number>([0, 1])
  const timezoneSet = new Set<string>()

  for (const win of windows) {
    if (!win.enabled) continue
    const preview = windowPreview(win.startTime, win.endTime, win.allowCrossDay)
    if (preview.mode === 'incomplete' || preview.rangeInvalid || preview.segments.length === 0) {
      continue
    }
    if (win.timezone) timezoneSet.add(win.timezone)
    tracks.push({
      id: win.id,
      windowCode: win.windowCode,
      windowName: win.windowName,
      timezone: win.timezone,
      startTime: win.startTime,
      endTime: win.endTime,
      mode: preview.mode,
      segments: preview.segments,
    })
    for (const seg of preview.segments) {
      points.add(seg.start)
      points.add(seg.end)
    }
  }

  const sortedPoints = Array.from(points).sort((a, b) => a - b)
  const overlapRanges: WindowOverlapRange[] = []
  const gapRanges: WindowOverlapRange[] = []

  if (tracks.length > 0) {
    for (let i = 0; i < sortedPoints.length - 1; i++) {
      const start = sortedPoints[i]
      const end = sortedPoints[i + 1]
      if (end - start <= 1e-6) continue
      const mid = (start + end) / 2
      const activeCodes = tracks
        .filter((track) => track.segments.some((seg) => seg.start <= mid && mid <= seg.end))
        .map((track) => track.windowCode)

      if (activeCodes.length >= 2) {
        const prev = overlapRanges[overlapRanges.length - 1]
        if (
          prev &&
          Math.abs(prev.end - start) <= 1e-6 &&
          prev.windowCodes.join(',') === activeCodes.join(',')
        ) {
          prev.end = end
          prev.label = `${formatRatioClock(prev.start)}–${formatRatioClock(prev.end)}`
        } else {
          overlapRanges.push({
            start,
            end,
            label: `${formatRatioClock(start)}–${formatRatioClock(end)}`,
            windowCodes: activeCodes,
          })
        }
      } else if (activeCodes.length === 0) {
        const prev = gapRanges[gapRanges.length - 1]
        if (prev && Math.abs(prev.end - start) <= 1e-6) {
          prev.end = end
          prev.label = `${formatRatioClock(prev.start)}–${formatRatioClock(prev.end)}`
        } else {
          gapRanges.push({
            start,
            end,
            label: `${formatRatioClock(start)}–${formatRatioClock(end)}`,
            windowCodes: [],
          })
        }
      }
    }
  }

  const timezones = Array.from(timezoneSet)
  return {
    tracks,
    overlapRanges,
    gapRanges,
    hasMultipleTimezones: timezones.length > 1,
    timezones,
  }
}
