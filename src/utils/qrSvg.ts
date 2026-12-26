/**
 * 纯本地 ISO/IEC 18004 QR Code（Byte 模式，ECC Level M，Versions 1–20）SVG 路径编码器。
 *
 * <p>零外部依赖、零网络请求，确保 TOTP {@code otpauth://} 密钥永不离开浏览器；
 * 输出纯 SVG path 字符串与 viewBox 尺寸，供 Vue 模板直接绑定而无需 {@code v-html}。
 */

interface VersionSpec {
  version: number
  maxBytes: number
  ecPerBlock: number
  g1Blocks: number
  g1Data: number
  g2Blocks: number
  g2Data: number
  alignCenters: readonly number[]
}

const VERSION_SPECS: readonly VersionSpec[] = [
  {
    version: 1,
    maxBytes: 14,
    ecPerBlock: 10,
    g1Blocks: 1,
    g1Data: 16,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [],
  },
  {
    version: 2,
    maxBytes: 26,
    ecPerBlock: 16,
    g1Blocks: 1,
    g1Data: 28,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 18],
  },
  {
    version: 3,
    maxBytes: 42,
    ecPerBlock: 26,
    g1Blocks: 1,
    g1Data: 44,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 22],
  },
  {
    version: 4,
    maxBytes: 62,
    ecPerBlock: 18,
    g1Blocks: 2,
    g1Data: 32,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 26],
  },
  {
    version: 5,
    maxBytes: 84,
    ecPerBlock: 24,
    g1Blocks: 2,
    g1Data: 43,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 30],
  },
  {
    version: 6,
    maxBytes: 106,
    ecPerBlock: 16,
    g1Blocks: 4,
    g1Data: 27,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 34],
  },
  {
    version: 7,
    maxBytes: 122,
    ecPerBlock: 18,
    g1Blocks: 4,
    g1Data: 31,
    g2Blocks: 0,
    g2Data: 0,
    alignCenters: [6, 22, 38],
  },
  {
    version: 8,
    maxBytes: 152,
    ecPerBlock: 22,
    g1Blocks: 2,
    g1Data: 38,
    g2Blocks: 2,
    g2Data: 39,
    alignCenters: [6, 24, 42],
  },
  {
    version: 9,
    maxBytes: 180,
    ecPerBlock: 22,
    g1Blocks: 3,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    alignCenters: [6, 26, 46],
  },
  {
    version: 10,
    maxBytes: 213,
    ecPerBlock: 26,
    g1Blocks: 4,
    g1Data: 43,
    g2Blocks: 1,
    g2Data: 44,
    alignCenters: [6, 28, 50],
  },
  {
    version: 11,
    maxBytes: 251,
    ecPerBlock: 30,
    g1Blocks: 1,
    g1Data: 50,
    g2Blocks: 4,
    g2Data: 51,
    alignCenters: [6, 30, 54],
  },
  {
    version: 12,
    maxBytes: 287,
    ecPerBlock: 22,
    g1Blocks: 6,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    alignCenters: [6, 32, 58],
  },
  {
    version: 13,
    maxBytes: 331,
    ecPerBlock: 22,
    g1Blocks: 8,
    g1Data: 37,
    g2Blocks: 1,
    g2Data: 38,
    alignCenters: [6, 34, 62],
  },
  {
    version: 14,
    maxBytes: 362,
    ecPerBlock: 24,
    g1Blocks: 4,
    g1Data: 40,
    g2Blocks: 5,
    g2Data: 41,
    alignCenters: [6, 26, 46, 66],
  },
  {
    version: 15,
    maxBytes: 412,
    ecPerBlock: 24,
    g1Blocks: 5,
    g1Data: 41,
    g2Blocks: 5,
    g2Data: 42,
    alignCenters: [6, 26, 48, 70],
  },
  {
    version: 16,
    maxBytes: 450,
    ecPerBlock: 28,
    g1Blocks: 7,
    g1Data: 45,
    g2Blocks: 3,
    g2Data: 46,
    alignCenters: [6, 26, 50, 74],
  },
  {
    version: 17,
    maxBytes: 504,
    ecPerBlock: 28,
    g1Blocks: 10,
    g1Data: 46,
    g2Blocks: 1,
    g2Data: 47,
    alignCenters: [6, 30, 54, 78],
  },
  {
    version: 18,
    maxBytes: 560,
    ecPerBlock: 26,
    g1Blocks: 9,
    g1Data: 43,
    g2Blocks: 4,
    g2Data: 44,
    alignCenters: [6, 30, 56, 82],
  },
  {
    version: 19,
    maxBytes: 624,
    ecPerBlock: 26,
    g1Blocks: 3,
    g1Data: 44,
    g2Blocks: 11,
    g2Data: 45,
    alignCenters: [6, 30, 58, 86],
  },
  {
    version: 20,
    maxBytes: 666,
    ecPerBlock: 26,
    g1Blocks: 3,
    g1Data: 41,
    g2Blocks: 13,
    g2Data: 42,
    alignCenters: [6, 34, 62, 90],
  },
]

// GF(256) 指数/对数表（本原多项式 x^8 + x^4 + x^3 + x^2 + 1 = 0x11D）
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255] ?? 0
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i] ?? 1
    for (let j = 0; j < poly.length; j += 1) {
      const coeff = poly[j] ?? 0
      next[j] = (next[j] ?? 0) ^ coeff
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coeff, factor)
    }
    poly = next
  }
  return poly
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount)
  const rem = new Uint8Array(ecCount)
  for (let i = 0; i < data.length; i += 1) {
    const factor = (data[i] ?? 0) ^ (rem[0] ?? 0)
    for (let j = 0; j < ecCount - 1; j += 1) {
      rem[j] = rem[j + 1] ?? 0
    }
    rem[ecCount - 1] = 0
    for (let j = 0; j < ecCount; j += 1) {
      rem[j] = (rem[j] ?? 0) ^ gfMul(gen[j + 1] ?? 0, factor)
    }
  }
  return rem
}

function selectVersion(byteLength: number): VersionSpec {
  const found = VERSION_SPECS.find((spec) => byteLength <= spec.maxBytes)
  if (!found) {
    throw new Error(`QR payload exceeds max supported length (${byteLength} bytes)`)
  }
  return found
}

function buildCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalDataBytes = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data
  const bits: number[] = []
  const pushBits = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((value >>> i) & 1)
    }
  }
  // 字节模式标识位：0100
  pushBits(0b0100, 4)
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16)
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i] ?? 0, 8)
  }
  const capacityBits = totalDataBytes * 8
  const terminatorLen = Math.min(4, capacityBits - bits.length)
  pushBits(0, terminatorLen)
  while (bits.length % 8 !== 0) bits.push(0)

  const data = new Uint8Array(totalDataBytes)
  for (let i = 0; i < bits.length / 8; i += 1) {
    let b = 0
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | (bits[i * 8 + j] ?? 0)
    }
    data[i] = b
  }
  const padBytes = [0xec, 0x11]
  for (let i = bits.length / 8, p = 0; i < totalDataBytes; i += 1, p = (p + 1) & 1) {
    data[i] = padBytes[p] ?? 0xec
  }

  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let b = 0; b < spec.g1Blocks; b += 1) {
    const block = data.slice(offset, offset + spec.g1Data)
    offset += spec.g1Data
    dataBlocks.push(block)
    ecBlocks.push(rsComputeRemainder(block, spec.ecPerBlock))
  }
  for (let b = 0; b < spec.g2Blocks; b += 1) {
    const block = data.slice(offset, offset + spec.g2Data)
    offset += spec.g2Data
    dataBlocks.push(block)
    ecBlocks.push(rsComputeRemainder(block, spec.ecPerBlock))
  }

  const totalBlocks = dataBlocks.length
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data)
  const out = new Uint8Array(totalDataBytes + totalBlocks * spec.ecPerBlock)
  let outIdx = 0
  for (let i = 0; i < maxDataLen; i += 1) {
    for (let b = 0; b < totalBlocks; b += 1) {
      const block = dataBlocks[b]
      if (block && i < block.length) out[outIdx++] = block[i] ?? 0
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < totalBlocks; b += 1) {
      const ec = ecBlocks[b]
      if (ec) out[outIdx++] = ec[i] ?? 0
    }
  }
  return out
}

function computeFormatBits(mask: number): number {
  // 纠错级别 M 对应 00（2 bit）拼接掩码编号（3 bit）
  const data = mask & 0b111
  let rem = data
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  }
  return ((data << 10) | rem) ^ 0x5412
}

function computeVersionBits(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  }
  return (version << 12) | rem
}

function maskBit(mask: number, r: number, c: number): boolean {
  if (mask === 0) return (r + c) % 2 === 0
  if (mask === 1) return r % 2 === 0
  if (mask === 2) return c % 3 === 0
  if (mask === 3) return (r + c) % 3 === 0
  if (mask === 4) return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
  if (mask === 5) return ((r * c) % 2) + ((r * c) % 3) === 0
  if (mask === 6) return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
  return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
}

function placeFunctionPatterns(
  size: number,
  spec: VersionSpec,
  modules: Uint8Array,
  isFunc: Uint8Array,
): void {
  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    const idx = r * size + c
    modules[idx] = dark ? 1 : 0
    isFunc[idx] = 1
  }

  const drawFinder = (cr: number, cc: number) => {
    for (let dr = -4; dr <= 4; dr += 1) {
      for (let dc = -4; dc <= 4; dc += 1) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc))
        setFunc(cr + dr, cc + dc, dist !== 2 && dist !== 4)
      }
    }
  }
  drawFinder(3, 3)
  drawFinder(3, size - 4)
  drawFinder(size - 4, 3)

  for (let i = 0; i < size; i += 1) {
    if (!isFunc[6 * size + i]) setFunc(6, i, i % 2 === 0)
    if (!isFunc[i * size + 6]) setFunc(i, 6, i % 2 === 0)
  }

  const centers = spec.alignCenters
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0)
      if (isCorner) continue
      const cr = centers[i] ?? 0
      const cc = centers[j] ?? 0
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
        }
      }
    }
  }

  // 预留格式信息位 + 固定暗模块
  for (let i = 0; i <= 8; i += 1) {
    if (!isFunc[8 * size + i]) setFunc(8, i, false)
    if (!isFunc[i * size + 8]) setFunc(i, 8, false)
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, size - 1 - i, false)
    setFunc(size - 1 - i, 8, false)
  }
  setFunc(size - 8, 8, true)

  if (spec.version >= 7) {
    const vBits = computeVersionBits(spec.version)
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }
}

function writeFormatBits(size: number, modules: Uint8Array, mask: number): void {
  const bits = computeFormatBits(mask)
  const set = (r: number, c: number, bit: boolean) => {
    modules[r * size + c] = bit ? 1 : 0
  }
  // ISO/IEC 18004 Fig.25：左上角副本（bit14 MSB 在 (8,0)，bit0 LSB 在 (0,8)）
  for (let i = 0; i <= 5; i += 1) set(8, i, ((bits >>> (14 - i)) & 1) === 1)
  set(8, 7, ((bits >>> 8) & 1) === 1)
  set(8, 8, ((bits >>> 7) & 1) === 1)
  set(7, 8, ((bits >>> 6) & 1) === 1)
  for (let i = 0; i <= 5; i += 1) set(5 - i, 8, ((bits >>> (5 - i)) & 1) === 1)

  // 第二副本：左下角竖列 7 bit（bit14..bit8）+ 固定暗模块 (size-8,8) + 右上角横行 8 bit（bit7..bit0）
  for (let i = 0; i < 7; i += 1) set(size - 1 - i, 8, ((bits >>> (14 - i)) & 1) === 1)
  set(size - 8, 8, true)
  for (let i = 0; i < 8; i += 1) set(8, size - 8 + i, ((bits >>> (7 - i)) & 1) === 1)
}

function placeDataBits(
  size: number,
  codewords: Uint8Array,
  modules: Uint8Array,
  isFunc: Uint8Array,
): void {
  let bitIndex = 0
  const totalBits = codewords.length * 8
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((right + 1) & 2) === 0
    for (let vert = 0; vert < size; vert += 1) {
      const r = upward ? size - 1 - vert : vert
      for (let j = 0; j < 2; j += 1) {
        const c = right - j
        const idx = r * size + c
        if (isFunc[idx]) continue
        let dark = false
        if (bitIndex < totalBits) {
          const byteVal = codewords[bitIndex >>> 3] ?? 0
          dark = ((byteVal >>> (7 - (bitIndex & 7))) & 1) === 1
          bitIndex += 1
        }
        modules[idx] = dark ? 1 : 0
      }
    }
  }
}

function penaltyScore(size: number, modules: Uint8Array): number {
  let penalty = 0
  for (let r = 0; r < size; r += 1) {
    let runColor = -1
    let runLen = 0
    for (let c = 0; c < size; c += 1) {
      const val = modules[r * size + c] ?? 0
      if (val === runColor) {
        runLen += 1
        if (runLen === 5) penalty += 3
        else if (runLen > 5) penalty += 1
      } else {
        runColor = val
        runLen = 1
      }
    }
  }
  for (let c = 0; c < size; c += 1) {
    let runColor = -1
    let runLen = 0
    for (let r = 0; r < size; r += 1) {
      const val = modules[r * size + c] ?? 0
      if (val === runColor) {
        runLen += 1
        if (runLen === 5) penalty += 3
        else if (runLen > 5) penalty += 1
      } else {
        runColor = val
        runLen = 1
      }
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r * size + c] ?? 0
      if (
        v === (modules[r * size + c + 1] ?? 0) &&
        v === (modules[(r + 1) * size + c] ?? 0) &&
        v === (modules[(r + 1) * size + c + 1] ?? 0)
      ) {
        penalty += 3
      }
    }
  }
  return penalty
}

export interface QrSvgModel {
  /** 含四周 4 模块静区的 viewBox 边长。 */
  viewBoxSize: number
  /** 所有暗模块的紧凑 SVG path 数据。 */
  pathData: string
  /** QR 符号矩阵边长（不含静区）。 */
  matrixSize: number
}

/** 将文本（如 otpauth:// URI）本地编码为标准 QR Code SVG 路径。 */
export function encodeQrSvg(text: string): QrSvgModel {
  const bytes = new TextEncoder().encode(text)
  const spec = selectVersion(bytes.length)
  const size = spec.version * 4 + 17
  const codewords = buildCodewords(bytes, spec)

  const baseModules = new Uint8Array(size * size)
  const isFunc = new Uint8Array(size * size)
  placeFunctionPatterns(size, spec, baseModules, isFunc)
  placeDataBits(size, codewords, baseModules, isFunc)

  let bestMask = 0
  let bestScore = Number.POSITIVE_INFINITY
  let bestModules = baseModules

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = new Uint8Array(baseModules)
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const idx = r * size + c
        if (!isFunc[idx] && maskBit(mask, r, c)) {
          candidate[idx] = (candidate[idx] ?? 0) ^ 1
        }
      }
    }
    writeFormatBits(size, candidate, mask)
    const score = penaltyScore(size, candidate)
    if (score < bestScore) {
      bestScore = score
      bestMask = mask
      bestModules = candidate
    }
  }
  void bestMask

  const quiet = 4
  const commands: string[] = []
  for (let r = 0; r < size; r += 1) {
    let c = 0
    while (c < size) {
      if (bestModules[r * size + c] === 1) {
        const start = c
        while (c < size && bestModules[r * size + c] === 1) c += 1
        const run = c - start
        commands.push(`M${start + quiet},${r + quiet}h${run}v1h-${run}z`)
      } else {
        c += 1
      }
    }
  }

  return {
    viewBoxSize: size + quiet * 2,
    pathData: commands.join(''),
    matrixSize: size,
  }
}
