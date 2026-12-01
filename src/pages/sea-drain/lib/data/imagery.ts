import { publicUrl } from '#lib/public-url'
import * as THREE from 'three'

/** 地形に貼れるテクスチャ 1 種。 */
export interface ImagerySourceEntry {
  id: string
  label: string
  /** /data/ からの相対パス。 */
  src: string
  attribution?: string
}

let loader: THREE.TextureLoader | null = null

/**
 * テクスチャを読み込む。ローダーは共有し、結果は id でキャッシュするので
 * ソースを切り替えて戻ってきても再フェッチしない。
 * 呼び出し側が dispose する責任を持つ（キャッシュに残すため内部では破棄しない）。
 */
export function loadImagery(
  source: ImagerySourceEntry,
  srcBase = publicUrl('/data/'),
): Promise<THREE.Texture> {
  loader ??= new THREE.TextureLoader()

  const url = new URL(source.src, new URL(srcBase, window.location.href)).href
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
      () => reject(new Error(`${source.src}: 読み込みに失敗しました`)),
    )
  })
}
