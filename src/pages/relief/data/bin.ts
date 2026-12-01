import { publicUrl } from '#lib/public-url'
import type { TerrainMeta } from '../../../lib/terrain'

/** 切り替え可能なデータセット 1 種。 */
export interface TerrainVariant {
  id: string
  label: string
  /** terrain.json からの相対パス。 */
  src: string
  min: number
  max: number
  landRatio: number
}

/** terrain.json の全フィールド。 */
export type TerrainFileMeta = TerrainMeta & {
  format: 'int16-le'
  row0: 'north'
  zoom?: number
  sources?: string[]
  variants: TerrainVariant[]
  default?: string
  generatedAt?: string
}

export interface TerrainData {
  heights: Int16Array
  variant: TerrainVariant
}

/** Content-Length が取れる場合は読み込み進捗を通知しながら本体を取得する。 */
async function fetchBinary(
  url: string,
  onProgress?: (ratio: number) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)

  const total = Number(res.headers.get('content-length') ?? 0)
  if (!res.body || !onProgress || total <= 0) return res.arrayBuffer()

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    onProgress(Math.min(1, loaded / total))
  }

  const out = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out.buffer
}

/** `terrain.json` を読み、形式を検証して返す。 */
export async function loadTerrainMeta(metaUrl = publicUrl('/data/terrain.json')): Promise<TerrainFileMeta> {
  const res = await fetch(metaUrl)
  if (!res.ok) throw new Error(`terrain.json: HTTP ${res.status}`)
  const raw = (await res.json()) as Omit<TerrainFileMeta, 'width' | 'height'> & {
    W: number
    H: number
  }
  const meta: TerrainFileMeta = { ...raw, width: raw.W, height: raw.H }

  if (meta.format !== 'int16-le' || meta.row0 !== 'north') {
    throw new Error(`未対応の形式: ${meta.format ?? '?'} / ${meta.row0 ?? '?'}`)
  }
  if (!Array.isArray(meta.variants) || meta.variants.length === 0) {
    throw new Error('terrain.json: variants が空です')
  }
  return meta
}

/** 指定した variant の高さグリッドを取得する。 */
export async function loadTerrainVariant(
  meta: TerrainFileMeta,
  id: string,
  srcBase = publicUrl('/data/'),
  onProgress?: (ratio: number) => void,
): Promise<TerrainData> {
  const variant = meta.variants.find((v) => v.id === id)
  if (!variant) throw new Error(`未知のデータセット: ${id}`)

  const url = new URL(variant.src, new URL(srcBase, window.location.href)).href
  const buffer = await fetchBinary(url, onProgress)

  const expected = meta.width * meta.height * 2
  if (buffer.byteLength !== expected) {
    throw new Error(`${variant.src}: ${expected} bytes を期待、実際は ${buffer.byteLength}`)
  }

  return { heights: new Int16Array(buffer), variant }
}
