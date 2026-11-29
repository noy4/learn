import type { Dataset } from './dataset'

export type Elevation = Dataset['elevation']

/** 切り替え可能な標高データ 1 種。 */
export interface ElevationSourceEntry {
  id: string
  label: string
  /** /data/ からの相対パス。 */
  src: string
  attribution?: string
  min: number
  max: number
}

export interface ElevationData {
  heights: Int16Array
  source: ElevationSourceEntry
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

/** 指定したソースの高さグリッドを取得する。 */
export async function loadElevationSource(
  elevation: Elevation,
  id: string,
  srcBase = '/data/',
  onProgress?: (ratio: number) => void,
): Promise<ElevationData> {
  const source = elevation.items.find((item) => item.id === id)
  if (!source) throw new Error(`未知のデータセット: ${id}`)

  const url = new URL(source.src, new URL(srcBase, window.location.href)).href
  const buffer = await fetchBinary(url, onProgress)

  const expected = elevation.width * elevation.height * 2
  if (buffer.byteLength !== expected) {
    throw new Error(`${source.src}: ${expected} bytes を期待、実際は ${buffer.byteLength}`)
  }

  return { heights: new Int16Array(buffer), source }
}
