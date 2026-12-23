import type { FestivalId } from '@/utils/chineseFestivals'

function svgDataUri(svgBody: string, viewBox = '0 0 32 32'): string {
  const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${svgBody}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(full)}`
}

export interface FestivalSpriteAsset {
  src: string
  name: string
  width: number
  height: number
}

export interface FestivalMotionPreset {
  mode: 'fall' | 'rise' | 'rain' | 'twinkle'
  countDesktop: number
  countMobile: number
  sizeMin: number
  sizeMax: number
  speedMin: number
  speedMax: number
  opacityMinLight: number
  opacityMaxLight: number
  opacityMinDark: number
  opacityMaxDark: number
  swayAmplitude: number
  rotateSpeed: number
}

/** 各节日专属高清矢量 SVG 贴图（内联 data URI，零外链，支持明暗双主题色） */
export function buildFestivalSprites(id: FestivalId, isDark: boolean): FestivalSpriteAsset[] {
  const list = buildRawFestivalImages(id, isDark)
  return list.map((item, idx) => ({
    ...item,
    name: `${id}-${isDark ? 'd' : 'l'}-${idx}`,
  }))
}

/** 各节日专属物理运动参数（下落 / 上升 / 斜雨 / 星闪） */
export function getFestivalMotionPreset(id: FestivalId): FestivalMotionPreset {
  if (id === 'lantern') {
    return {
      mode: 'rise',
      countDesktop: 20,
      countMobile: 10,
      sizeMin: 18,
      sizeMax: 30,
      speedMin: 0.45,
      speedMax: 1.05,
      opacityMinLight: 0.48,
      opacityMaxLight: 0.78,
      opacityMinDark: 0.55,
      opacityMaxDark: 0.88,
      swayAmplitude: 0.45,
      rotateSpeed: 0.002,
    }
  }
  if (id === 'qingming') {
    return {
      mode: 'rain',
      countDesktop: 26,
      countMobile: 12,
      sizeMin: 16,
      sizeMax: 26,
      speedMin: 2.6,
      speedMax: 4.2,
      opacityMinLight: 0.36,
      opacityMaxLight: 0.6,
      opacityMinDark: 0.42,
      opacityMaxDark: 0.68,
      swayAmplitude: 0,
      rotateSpeed: 0,
    }
  }
  if (id === 'qixi' || id === 'halloween') {
    return {
      mode: 'twinkle',
      countDesktop: 28,
      countMobile: 12,
      sizeMin: 14,
      sizeMax: 24,
      speedMin: 0.22,
      speedMax: 0.55,
      opacityMinLight: 0.42,
      opacityMaxLight: 0.76,
      opacityMinDark: 0.5,
      opacityMaxDark: 0.88,
      swayAmplitude: 0.35,
      rotateSpeed: 0.008,
    }
  }
  if (id === 'christmas') {
    return {
      mode: 'fall',
      countDesktop: 34,
      countMobile: 15,
      sizeMin: 13,
      sizeMax: 26,
      speedMin: 0.65,
      speedMax: 1.5,
      opacityMinLight: 0.48,
      opacityMaxLight: 0.78,
      opacityMinDark: 0.52,
      opacityMaxDark: 0.88,
      swayAmplitude: 0.75,
      rotateSpeed: 0.012,
    }
  }
  return {
    mode: 'fall',
    countDesktop: 26,
    countMobile: 12,
    sizeMin: 15,
    sizeMax: 26,
    speedMin: 0.65,
    speedMax: 1.45,
    opacityMinLight: 0.46,
    opacityMaxLight: 0.76,
    opacityMinDark: 0.5,
    opacityMaxDark: 0.86,
    swayAmplitude: 0.65,
    rotateSpeed: 0.014,
  }
}

function buildRawFestivalImages(
  id: FestivalId,
  isDark: boolean,
): Array<{ src: string; width: number; height: number }> {
  if (id === 'christmas') {
    // 亮色底用清透冰晶蓝，暗色底用纯白+冰蓝，确保双主题下都清晰通透
    const c1 = isDark ? '#ffffff' : '#3b82f6'
    const c2 = isDark ? '#bae6fd' : '#0284c7'
    const snow1 = svgDataUri(
      `<g stroke="${c1}" stroke-width="1.55" stroke-linecap="round" fill="none">
        <path d="M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22"/>
        <path d="M13.5 7l2.5 2.5L18.5 7M13.5 25l2.5-2.5 2.5 2.5M7.5 13.5l3.2-.8-.8-3.2M24.5 18.5l-3.2.8.8 3.2M24.5 13.5l-3.2-.8.8-3.2M7.5 18.5l3.2.8-.8 3.2"/>
      </g><circle cx="16" cy="16" r="1.8" fill="${c2}" fill-opacity="0.85"/>`,
    )
    const snow2 = svgDataUri(
      `<g stroke="${c2}" stroke-width="1.4" stroke-linecap="round" fill="none">
        <path d="M16 6v20M7.3 11l17.4 10M24.7 11L7.3 21"/>
      </g><circle cx="16" cy="16" r="2.4" fill="${c1}" fill-opacity="0.55"/>`,
    )
    return [
      { src: snow1, width: 32, height: 32 },
      { src: snow2, width: 32, height: 32 },
    ]
  }

  if (id === 'spring') {
    const red = isDark ? '#f87171' : '#dc2626'
    const gold = isDark ? '#fde047' : '#d97706'
    const petal = svgDataUri(
      `<path d="M16 4C22 10 24 20 16 28C8 20 10 10 16 4Z" fill="${red}" fill-opacity="0.82"/>
       <path d="M16 8C19 12 20 18 16 24" stroke="${gold}" stroke-width="1.2" fill="none" stroke-opacity="0.7"/>`,
    )
    const lantern = svgDataUri(
      `<rect x="9" y="7" width="14" height="16" rx="6.5" fill="${red}" fill-opacity="0.88" stroke="${gold}" stroke-width="1.5"/>
       <line x1="16" y1="7" x2="16" y2="23" stroke="${gold}" stroke-width="1.1"/>
       <rect x="12.5" y="4.5" width="7" height="2.5" rx="1" fill="${gold}"/>
       <rect x="12.5" y="23" width="7" height="2.2" rx="1" fill="${gold}"/>
       <line x1="16" y1="25.2" x2="16" y2="30" stroke="${gold}" stroke-width="1.4" stroke-linecap="round"/>`,
    )
    const foil = svgDataUri(
      `<polygon points="16,4 21,16 16,28 11,16" fill="${gold}" fill-opacity="0.88"/>`,
    )
    return [
      { src: petal, width: 32, height: 32 },
      { src: lantern, width: 32, height: 32 },
      { src: foil, width: 32, height: 32 },
    ]
  }

  if (id === 'lantern') {
    const outer = isDark ? '#fb923c' : '#ea580c'
    const inner = isDark ? '#fef08a' : '#f59e0b'
    const skyLantern = svgDataUri(
      `<defs><radialGradient id="g" cx="50%" cy="68%" r="55%"><stop offset="0%" stop-color="${inner}"/><stop offset="100%" stop-color="${outer}"/></radialGradient></defs>
       <path d="M9 9Q16 3 23 9L20.5 24.5H11.5Z" fill="url(#g)" fill-opacity="0.92"/>
       <ellipse cx="16" cy="24.5" rx="4.5" ry="1.4" fill="${outer}"/>
       <circle cx="16" cy="22.5" r="2.2" fill="${isDark ? '#fffbeb' : '#fde047'}"/>`,
    )
    return [{ src: skyLantern, width: 32, height: 32 }]
  }

  if (id === 'qingming') {
    const c = isDark ? '#cbd5e1' : '#475569'
    const willow = isDark ? '#6ee7b7' : '#0f766e'
    const drop = svgDataUri(
      `<line x1="18" y1="4" x2="13" y2="28" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-opacity="0.72"/>`,
    )
    const leaf = svgDataUri(
      `<path d="M6 25C9 14 16 8 26 6C23 17 16 23 6 25Z" fill="${willow}" fill-opacity="0.7"/>`,
    )
    return [
      { src: drop, width: 32, height: 32 },
      { src: leaf, width: 32, height: 32 },
    ]
  }

  if (id === 'dragonBoat') {
    const c1 = isDark ? '#2dd4bf' : '#0d9488'
    const c2 = isDark ? '#5eead4' : '#0f766e'
    const bamboo = svgDataUri(
      `<path d="M4 18C11 9 21 9 28 15C21 23 11 23 4 18Z" fill="${c1}" fill-opacity="0.86"/>
       <path d="M7 17.5Q16 14.5 25 15.5" stroke="#ffffff" stroke-width="1" stroke-opacity="0.55" fill="none"/>`,
    )
    const spark = svgDataUri(
      `<path d="M16 5L18.5 13.5L27 16L18.5 18.5L16 27L13.5 18.5L5 16L13.5 13.5Z" fill="${c2}" fill-opacity="0.84"/>`,
    )
    return [
      { src: bamboo, width: 32, height: 32 },
      { src: spark, width: 32, height: 32 },
    ]
  }

  if (id === 'laborDay') {
    const c1 = isDark ? '#facc15' : '#d97706'
    const c2 = isDark ? '#fde047' : '#ca8a04'
    const sunLeaf = svgDataUri(
      `<circle cx="16" cy="16" r="6" fill="${c1}" fill-opacity="0.82"/>
       <g stroke="${c2}" stroke-width="1.8" stroke-linecap="round">
         <path d="M16 4v4M16 24v4M4 16h4M24 16h4M7.5 7.5l2.8 2.8M21.7 21.7l2.8 2.8M24.5 7.5l-2.8 2.8M10.3 21.7l-2.8 2.8"/>
       </g>`,
    )
    const spark = svgDataUri(
      `<path d="M16 5L18.5 13.5L27 16L18.5 18.5L16 27L13.5 18.5L5 16L13.5 13.5Z" fill="${c2}" fill-opacity="0.86"/>`,
    )
    return [
      { src: sunLeaf, width: 32, height: 32 },
      { src: spark, width: 32, height: 32 },
    ]
  }

  if (id === 'midAutumn') {
    const gold = isDark ? '#fbbf24' : '#d97706'
    const pale = isDark ? '#fef08a' : '#b45309'
    const osmanthus = svgDataUri(
      `<g fill="${gold}" fill-opacity="0.88">
        <ellipse cx="16" cy="9.5" rx="3.4" ry="5"/>
        <ellipse cx="16" cy="22.5" rx="3.4" ry="5"/>
        <ellipse cx="9.5" cy="16" rx="5" ry="3.4"/>
        <ellipse cx="22.5" cy="16" rx="5" ry="3.4"/>
      </g><circle cx="16" cy="16" r="2.6" fill="${pale}"/>`,
    )
    const moon = svgDataUri(
      `<path d="M21 22A9 9 0 0 1 11 8.5A9.5 9.5 0 1 0 23.5 20.5A8.5 8.5 0 0 1 21 22Z" fill="${pale}" fill-opacity="0.85"/>`,
    )
    return [
      { src: osmanthus, width: 32, height: 32 },
      { src: moon, width: 32, height: 32 },
    ]
  }

  if (id === 'doubleNinth' || id === 'thanksgiving') {
    const c1 = isDark ? '#fb923c' : '#c2410c'
    const c2 = isDark ? '#fbbf24' : '#d97706'
    const maple = svgDataUri(
      `<path d="M16 3L19.5 11L28 10L22 16.5L26 24L18 21.5L16 29L14 21.5L6 24L10 16.5L4 10L12.5 11Z" fill="${c1}" fill-opacity="0.84"/>`,
    )
    const wheat = svgDataUri(
      `<path d="M16 5C20 11 20 21 16 27C12 21 12 11 16 5Z" fill="${c2}" fill-opacity="0.82"/>`,
    )
    return [
      { src: maple, width: 32, height: 32 },
      { src: wheat, width: 32, height: 32 },
    ]
  }

  if (id === 'halloween') {
    const purple = isDark ? '#c4b5fd' : '#7c3aed'
    const amber = isDark ? '#fb923c' : '#ea580c'
    const moon = svgDataUri(
      `<path d="M21 22A9 9 0 0 1 11 8.5A9.5 9.5 0 1 0 23.5 20.5A8.5 8.5 0 0 1 21 22Z" fill="${purple}" fill-opacity="0.85"/>`,
    )
    const star = svgDataUri(
      `<path d="M16 4L18.8 13.2L28 16L18.8 18.8L16 28L13.2 18.8L4 16L13.2 13.2Z" fill="${amber}" fill-opacity="0.86"/>`,
    )
    return [
      { src: moon, width: 32, height: 32 },
      { src: star, width: 32, height: 32 },
    ]
  }

  // newYear / qixi / nationalDay：双色星芒与柔光
  const primary =
    id === 'nationalDay'
      ? isDark
        ? '#f87171'
        : '#dc2626'
      : id === 'qixi'
        ? isDark
          ? '#a5b4fc'
          : '#6366f1'
        : isDark
          ? '#fde047'
          : '#d97706'
  const secondary = isDark ? '#fef08a' : '#d97706'
  const star1 = svgDataUri(
    `<path d="M16 3L18.8 13.2L29 16L18.8 18.8L16 29L13.2 18.8L3 16L13.2 13.2Z" fill="${primary}" fill-opacity="0.88"/>`,
  )
  const star2 = svgDataUri(
    `<path d="M16 6L18 14L26 16L18 18L16 26L14 18L6 16L14 14Z" fill="${secondary}" fill-opacity="0.85"/>`,
  )
  return [
    { src: star1, width: 32, height: 32 },
    { src: star2, width: 32, height: 32 },
  ]
}

/** 彩蛋喷发（canvas-confetti）使用的十六进制色板 */
export function getFestivalConfettiColors(id: FestivalId, isDark: boolean): string[] {
  const map: Record<FestivalId, [string[], string[]]> = {
    newYear: [
      ['#d97706', '#eab308', '#3b82f6', '#94a3b8'],
      ['#fde047', '#fbbf24', '#93c5fd', '#ffffff'],
    ],
    spring: [
      ['#dc2626', '#ea580c', '#eab308', '#f59e0b'],
      ['#f87171', '#fb923c', '#fde047', '#fef08a'],
    ],
    lantern: [
      ['#ea580c', '#f59e0b', '#eab308', '#fdba74'],
      ['#fb923c', '#fbbf24', '#fef08a', '#fffbeb'],
    ],
    qingming: [
      ['#478575', '#64748b'],
      ['#6ee7b7', '#94a3b8'],
    ],
    laborDay: [
      ['#16a34a', '#22c55e', '#d97706', '#eab308'],
      ['#4ade80', '#86efac', '#fde047', '#fef08a'],
    ],
    dragonBoat: [
      ['#059669', '#10b981', '#0d9488', '#34d399'],
      ['#34d399', '#6ee7b7', '#5eead4', '#a7f3d0'],
    ],
    qixi: [
      ['#6366f1', '#a855f7', '#eab308', '#818cf8'],
      ['#a5b4fc', '#d8b4fe', '#fde047', '#e0e7ff'],
    ],
    midAutumn: [
      ['#d97706', '#eab308', '#f59e0b', '#fcd34d'],
      ['#fbbf24', '#fef08a', '#fdba74', '#fffbeb'],
    ],
    nationalDay: [
      ['#dc2626', '#eab308', '#f59e0b', '#ef4444'],
      ['#f87171', '#fde047', '#fbbf24', '#fca5a5'],
    ],
    doubleNinth: [
      ['#c2410c', '#ea580c', '#d97706', '#f59e0b'],
      ['#fb923c', '#fbbf24', '#fdba74', '#fde047'],
    ],
    halloween: [
      ['#7c3aed', '#ea580c', '#a855f7', '#f59e0b'],
      ['#c4b5fd', '#fb923c', '#e9d5ff', '#fbbf24'],
    ],
    thanksgiving: [
      ['#b45309', '#d97706', '#ea580c', '#eab308'],
      ['#f59e0b', '#fbbf24', '#fb923c', '#fde047'],
    ],
    christmas: [
      ['#3b82f6', '#0ea5e9', '#60a5fa', '#bae6fd'],
      ['#ffffff', '#e0f2fe', '#bae6fd', '#93c5fd'],
    ],
  }
  const pair = map[id]
  return isDark ? pair[1] : pair[0]
}
