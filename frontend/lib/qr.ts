/**
 * Minimal, dependency-free ISO-18004 QR Code matrix generator (Byte mode, ECC Level L/M, Versions 1..10).
 * Keeps counter QR URLs on-device without calling any third-party QR image service.
 */

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const root = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], root)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen)
  const buf = new Uint8Array(data.length + ecLen)
  buf.set(data)
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i]
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return buf.slice(data.length)
}

// Versions 1..10 at Error Correction Level L: [version, dataCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksG2, dataPerBlockG2, alignCenters]
interface QrSpec {
  ver: number
  size: number
  totalData: number
  ecPerBlock: number
  blocks: [number, number][]
  align: number[]
}

const SPECS_L: QrSpec[] = [
  { ver: 1, size: 21, totalData: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { ver: 2, size: 25, totalData: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { ver: 3, size: 29, totalData: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { ver: 4, size: 33, totalData: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { ver: 5, size: 37, totalData: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { ver: 6, size: 41, totalData: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { ver: 7, size: 45, totalData: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { ver: 8, size: 49, totalData: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { ver: 9, size: 53, totalData: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { ver: 10, size: 57, totalData: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
]

function pickSpec(byteLen: number): QrSpec {
  for (const s of SPECS_L) {
    const countBits = s.ver <= 9 ? 8 : 16
    const maxBytes = Math.floor((s.totalData * 8 - 4 - countBits) / 8)
    if (byteLen <= maxBytes) return s
  }
  throw new Error('QR payload exceeds supported version 10 capacity')
}

function encodeBits(bytes: Uint8Array, spec: QrSpec): Uint8Array {
  const bits: number[] = []
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1)
  }
  push(0b0100, 4) // Byte mode
  push(bytes.length, spec.ver <= 9 ? 8 : 16)
  for (let i = 0; i < bytes.length; i++) push(bytes[i], 8)
  const capBits = spec.totalData * 8
  for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  const padBytes = [0xec, 0x11]
  for (let p = 0; bits.length < capBits; p++) push(padBytes[p & 1], 8)

  const cw = new Uint8Array(spec.totalData)
  for (let i = 0; i < cw.length; i++) {
    let b = 0
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k]
    cw[i] = b
  }

  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let off = 0
  for (const [count, len] of spec.blocks) {
    for (let i = 0; i < count; i++) {
      const slice = cw.slice(off, off + len)
      off += len
      dataBlocks.push(slice)
      ecBlocks.push(rsRemainder(slice, spec.ecPerBlock))
    }
  }

  const out: number[] = []
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length))
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i])
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) out.push(blk[i])
  }
  return new Uint8Array(out)
}

function buildMatrix(spec: QrSpec, codewords: Uint8Array): number[][] {
  const n = spec.size
  const m = Array.from({ length: n }, () => new Array<number>(n).fill(-1))
  const fn = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))

  const setFn = (r: number, c: number, v: number) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return
    m[r][c] = v
    fn[r][c] = true
  }

  const finder = (row: number, col: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dark =
          dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        setFn(row + dr, col + dc, dark ? 1 : 0)
      }
    }
  }
  finder(0, 0)
  finder(0, n - 7)
  finder(n - 7, 0)

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0 ? 1 : 0)
    setFn(i, 6, i % 2 === 0 ? 1 : 0)
  }
  setFn(n - 8, 8, 1)

  for (const r of spec.align) {
    for (const c of spec.align) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setFn(r + dr, c + dc, dark ? 1 : 0)
        }
      }
    }
  }

  // Reserve format + version info cells
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { fn[8][i] = true; fn[i][8] = true }
  }
  for (let i = n - 8; i < n; i++) fn[8][i] = true
  for (let i = n - 7; i < n; i++) fn[i][8] = true
  if (spec.ver >= 7) {
    let v = spec.ver << 12
    let rem = v
    for (let i = 17; i >= 12; i--) if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12)
    v |= rem
    for (let i = 0; i < 18; i++) {
      const bit = (v >> i) & 1
      const a = Math.floor(i / 3)
      const b = n - 11 + (i % 3)
      setFn(a, b, bit)
      setFn(b, a, bit)
    }
  }

  // Place codeword bits in zigzag scan using fixed mask 0 ((r + c) % 2 === 0) for simplicity & validity
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let up = true
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--
    for (let i = 0; i < n; i++) {
      const row = up ? n - 1 - i : i
      for (const c of [col, col - 1]) {
        if (fn[row][c]) continue
        const rawBit = bitIdx < totalBits ? (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0
        bitIdx++
        m[row][c] = ((row + c) % 2 === 0 ? rawBit ^ 1 : rawBit)
      }
    }
    up = !up
  }

  // Write format info for ECC Level L (01) + Mask 0 (000) -> 5-bit 0b01000 -> BCH (15,5) masked with 0x5412 = 0x77c4
  const fmtBits = 0x77c4
  const fmt1 = [0, 1, 2, 3, 4, 5, 7, 8]
  const fmt2 = [n - 1, n - 2, n - 3, n - 4, n - 5, n - 6, n - 7, n - 8]
  for (let i = 0; i < 15; i++) {
    const bit = (fmtBits >> (14 - i)) & 1
    if (i < 8) {
      m[8][fmt1[i]] = bit
      if (i < 7) m[n - 1 - i][8] = bit
      else m[8][n - 8] = bit
    } else {
      m[fmt1[14 - i]][8] = bit
      m[8][fmt2[14 - i]] = bit
    }
  }
  return m
}

export function generateQrSvg(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const spec = pickSpec(bytes.length)
  const cw = encodeBits(bytes, spec)
  const matrix = buildMatrix(spec, cw)
  const quiet = 4
  const total = spec.size + quiet * 2
  const rects: string[] = []
  for (let r = 0; r < spec.size; r++) {
    for (let c = 0; c < spec.size; c++) {
      if (matrix[r][c] === 1) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`)
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><g fill="#1d1d1f">${rects.join('')}</g></svg>`
}
