/**
 * ダミー標高モデル。実データを接続するまでの代役で、fbm/ridged ノイズと
 * 山頂の減衰合成で島を作る。`/relief-plain` 専用。
 */

import type { TerrainMeta } from '../../lib/terrain'

const BBOX = { lon0: 138, lon1: 142, lat0: 34, lat1: 38 }

/** ダミー生成結果のメタ（地理情報 + 統計）。 */
export type DummyTerrainMeta = TerrainMeta & {
  min: number
  max: number
  landRatio: number
}

export const META: DummyTerrainMeta = {
  ...BBOX,
  width: 512,
  height: 512,
  min: -1900,
  max: 5200,
  landRatio: 0,
}

function fract(x: number): number {
  return x - Math.floor(x)
}

function hash(x: number, y: number, seed: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453)
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

/** Value noise in [0, 1). */
function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = smooth(xf)
  const v = smooth(yf)
  const a = hash(xi, yi, seed)
  const b = hash(xi + 1, yi, seed)
  const c = hash(xi, yi + 1, seed)
  const d = hash(xi + 1, yi + 1, seed)
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
}

function fbm(x: number, y: number, seed: number, octaves = 6): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * freq, y * freq, seed + o * 17) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.03
  }
  return sum / norm
}

/** Smooth valley mask that carves river-like channels into the ridges. */
function ridged(x: number, y: number, seed: number, octaves = 5): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(valueNoise(x * freq, y * freq, seed + o * 29) * 2 - 1)
    sum += n * n * amp
    norm += amp
    amp *= 0.5
    freq *= 2.1
  }
  return sum / norm
}

export function generateTerrain(): { meta: DummyTerrainMeta; heights: Float32Array } {
  const { width, height } = META
  const heights = new Float32Array(width * height)
  // Splat mountain centres, then take the max so ranges connect.
  const peaks = [
    { x: 0.32, y: 0.46, h: 3600, r: 0.3 },
    { x: 0.7, y: 0.62, h: 3000, r: 0.28 },
    { x: 0.52, y: 0.22, h: 2400, r: 0.24 },
    { x: 0.2, y: 0.75, h: 2000, r: 0.26 },
  ]

  let min = Infinity
  let max = -Infinity
  for (let j = 0; j < height; j++) {
    const v = j / (height - 1)
    for (let i = 0; i < width; i++) {
      const u = i / (width - 1)

      // Domain warp keeps the ridges from looking like a regular lattice.
      const warp = fbm(u * 2.2, v * 2.2, 11, 4) - 0.5
      const ridge = ridged((u + warp * 0.08) * 4.2, (v + warp * 0.08) * 4.2, 3, 6)
      const detail = fbm(u * 13, v * 13, 7, 4) - 0.5

      let peak = 0
      for (const p of peaks) {
        const dx = (u - p.x) * 1.1
        const dy = v - p.y
        const d = Math.sqrt(dx * dx + dy * dy) / p.r
        const falloff = Math.max(0, 1 - d)
        peak = Math.max(peak, falloff * falloff * p.h)
      }

      // Deep sea at the borders, shallower shelf inward, so the land reads
      // as an island mass that a sea-level slider could flood.
      const edge = Math.min(u, 1 - u, v, 1 - v)
      const shelf = smooth(Math.min(1, Math.max(0, edge - 0.02) / 0.11))
      const elevation =
        peak * (0.25 + ridge) - (500 - peak) * shelf - 900 + detail * 250 + peak * 0.6 * detail

      heights[j * width + i] = elevation
      if (elevation < min) min = elevation
      if (elevation > max) max = elevation
    }
  }

  // Soft box blur so the exaggerated relief reads as ridges, not needles.
  blur(heights, width, height)

  const meta: DummyTerrainMeta = {
    ...META,
    min: Math.round(min),
    max: Math.round(max),
    landRatio: landRatioAt(heights, 0),
  }
  return { meta, heights }
}

/** Share of cells above a given height. */
function landRatioAt(heights: Float32Array, sea: number): number {
  let count = 0
  for (let i = 0; i < heights.length; i++) if (heights[i] > sea) count++
  return count / heights.length
}

/** Separable 3×3 box blur. */
function blur(values: Float32Array, w: number, h: number): void {
  const tmp = new Float32Array(values.length)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xl = Math.max(0, x - 1)
      const xr = Math.min(w - 1, x + 1)
      tmp[y * w + x] = (values[y * w + xl] + values[y * w + x] + values[y * w + xr]) / 3
    }
  }
  for (let y = 0; y < h; y++) {
    const yu = Math.max(0, y - 1) * w
    const yd = Math.min(h - 1, y + 1) * w
    for (let x = 0; x < w; x++) {
      values[y * w + x] = (tmp[yu + x] + tmp[y * w + x] + tmp[yd + x]) / 3
    }
  }
}
