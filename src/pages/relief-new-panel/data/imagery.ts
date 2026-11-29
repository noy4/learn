import * as THREE from 'three'
import type { TerrainFileMeta } from './bin'

/** terrain.json に定義されたテクスチャ 1 種。 */
export interface ImageryVariant {
  id: string
  label: string
  /** terrain.json からの相対パス。 */
  src: string
  /** 元タイルのズームレベル。 */
  zoom?: number
  attribution?: string
}

/** terrain.json に乗ってくるテクスチャ定義を検証して返す（未定義なら空配列）。 */
export function readImageryVariants(meta: TerrainFileMeta): ImageryVariant[] {
  const raw = (meta as TerrainFileMeta & { textures?: unknown }).textures
  if (!Array.isArray(raw)) return []

  return raw.filter(
    (t): t is ImageryVariant =>
      !!t &&
      typeof (t as ImageryVariant).id === 'string' &&
      typeof (t as ImageryVariant).src === 'string' &&
      typeof (t as ImageryVariant).label === 'string',
  )
}

let loader: THREE.TextureLoader | null = null

/**
 * テクスチャを読み込む。ローダーは共有し、結果は id でキャッシュするので
 * ソースを切り替えて戻ってきても再フェッチしない。
 * 呼び出し側が dispose する責任を持つ（キャッシュに残すため内部では破棄しない）。
 */
export function loadImagery(variant: ImageryVariant, srcBase = '/data/'): Promise<THREE.Texture> {
  loader ??= new THREE.TextureLoader()

  const url = new URL(variant.src, new URL(srcBase, window.location.href)).href
  return new Promise((resolve, reject) => {
    loader!.load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 8
        // 反転は UV 側（v = 0 が北）で揃えるので、画像は生のまま読む。
        texture.flipY = false
        texture.wrapS = THREE.ClampToEdgeWrapping
        texture.wrapT = THREE.ClampToEdgeWrapping
        texture.generateMipmaps = true
        texture.minFilter = THREE.LinearMipmapLinearFilter
        texture.needsUpdate = true
        resolve(texture)
      },
      undefined,
      () => reject(new Error(`${variant.src}: 読み込みに失敗しました`)),
    )
  })
}
