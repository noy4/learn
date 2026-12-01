import { effect, signal } from '@preact/signals-react'
import { publicUrl } from '#lib/public-url'
import * as THREE from 'three'
import { metersPerUnit, sampleUV } from '../../lib/terrain'
import {
  loadTerrainMeta,
  loadTerrainVariant,
  type TerrainFileMeta,
  type TerrainVariant,
} from './data/bin'
import { Viewer } from './viewer'

export type Quality = 128 | 256 | 512
export type Status = 'idle' | 'loading' | 'ready' | 'error'

const COLOR = '#6f8fa0'

/**
 * ビルド済みの広域標高グリッド（terrain.bin）を読み込んで表示するビュー。
 * データセット（GSI / Terrarium / 合成）を切り替えられる。
 * シェーダー無し、単色の MeshStandardMaterial で高さだけを見る。
 */
export class ReliefModel {
  readonly exaggeration = signal(20)
  readonly quality = signal<Quality>(256)
  /** 単セルノイズを抑える 3×3 メディアン。 */
  readonly smooth = signal(false)

  readonly status = signal<Status>('idle')
  readonly error = signal<string | null>(null)
  /** 読み込み中タイルの進捗 0..1 */
  readonly progress = signal(0)

  /** 選択中のデータセット id。 */
  readonly source = signal('')
  readonly variants = signal<TerrainVariant[]>([])
  readonly meta = signal<TerrainFileMeta | null>(null)

  readonly canvas = signal<HTMLCanvasElement | null>(null)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  #terrain = signal<{ meta: TerrainFileMeta; heights: Int16Array } | null>(null)
  #built: { quality: Quality; exaggeration: number; smooth: boolean; heights: Int16Array } | null =
    null
  #canvasEl: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null
  #metaFile: TerrainFileMeta | null = null
  #token = 0

  setExaggeration(value: number): void {
    this.exaggeration.value = Math.max(1, Math.min(300, Math.round(value)))
  }

  setQuality(value: Quality): void {
    this.quality.value = value
  }

  toggleSmooth(): void {
    this.smooth.value = !this.smooth.value
  }

  /** データセットを切り替える（同じ id なら何もしない）。 */
  setSource(id: string): void {
    if (id === this.source.value) return
    this.source.value = id
    this.load()
  }

  resetCamera(): void {
    this.#viewer?.resetCamera()
  }

  async load(): Promise<void> {
    const token = ++this.#token
    this.status.value = 'loading'
    this.error.value = null
    this.progress.value = 0

    try {
      const meta = this.#metaFile ?? (await loadTerrainMeta())
      if (token !== this.#token) return
      this.#metaFile = meta
      this.variants.value = meta.variants

      if (!this.source.peek()) {
        this.source.value = meta.default ?? meta.variants[0].id
      }

      const data = await loadTerrainVariant(meta, this.source.peek(), publicUrl('/data/'), (ratio) => {
        if (token === this.#token) this.progress.value = ratio
      })
      if (token !== this.#token) return

      this.#terrain.value = { meta, heights: data.heights }
      this.meta.value = meta
      this.status.value = 'ready'
    } catch (err) {
      if (token !== this.#token) return
      this.error.value = err instanceof Error ? err.message : String(err)
      this.status.value = 'error'
    }
  }

  subscribe(): () => void {
    const dispose = effect(() => {
      const canvas = this.canvas.value
      const exaggeration = this.exaggeration.value
      const quality = this.quality.value
      const smooth = this.smooth.value
      const terrain = this.#terrain.value

      if (canvas !== this.#canvasEl) {
        this.#detach()
        if (canvas) {
          this.#canvasEl = canvas
          // 日本列島（127–147°E / 26–46°N）が収まる画角。
          this.#viewer = new Viewer(canvas, {
            view: { position: [1.4, 2.2, 3.2], target: [0, 0, 0] },
          })
        }
      }
      this.#apply(terrain, quality, smooth, exaggeration)
    })

    this.load()

    return () => {
      dispose()
      this.#token += 1
      this.#detach()
    }
  }

  #apply(
    terrain: { meta: TerrainFileMeta; heights: Int16Array } | null,
    quality: Quality,
    smooth: boolean,
    exaggeration: number,
  ): void {
    const stale =
      !this.#mesh ||
      this.#built?.quality !== quality ||
      this.#built.exaggeration !== exaggeration ||
      this.#built.smooth !== smooth ||
      this.#built.heights !== terrain?.heights

    if (terrain && this.#viewer && stale) {
      this.#buildMesh(terrain.meta, terrain.heights, quality, smooth, exaggeration)
    }
    this.#viewer?.requestRender()
  }

  #buildMesh(
    meta: TerrainFileMeta,
    heights: Int16Array,
    quality: Quality,
    smooth: boolean,
    exaggeration: number,
  ): void {
    const viewer = this.#viewer
    if (!viewer) return

    const geometry = buildGeometry(meta, heights, quality, smooth, exaggeration)

    if (this.#mesh) {
      this.#mesh.geometry.dispose()
      this.#mesh.geometry = geometry
    } else {
      const material = new THREE.MeshStandardMaterial({
        color: COLOR,
        roughness: 0.9,
        metalness: 0,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geometry, material)
      this.#mesh = mesh
      viewer.scene.add(mesh)
    }

    this.#built = { quality, exaggeration, smooth, heights }
  }

  #detach(): void {
    if (this.#mesh && this.#viewer) {
      this.#viewer.scene.remove(this.#mesh)
      this.#mesh.geometry.dispose()
      this.#mesh.material.dispose()
      this.#mesh = null
    }
    this.#built = null

    this.#viewer?.dispose()
    this.#viewer = null
    this.#canvasEl = null
  }
}

function buildGeometry(
  meta: TerrainFileMeta,
  heights: Int16Array,
  quality: Quality,
  smooth: boolean,
  exaggeration: number,
): THREE.BufferGeometry {
  const n = quality + 1
  const units = metersPerUnit(meta)
  const lonSpan = meta.lon1 - meta.lon0
  const latSpan = meta.lat1 - meta.lat0
  const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180
  const aspect = (lonSpan * Math.cos(midLat)) / latSpan

  const positions = new Float32Array(n * n * 3)
  const elev = new Float32Array(n * n)

  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      elev[j * n + i] = sampleUV(heights, meta, i / quality, v)
    }
  }

  if (smooth) medianBlur3(elev, n)

  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      const u = i / quality
      const k = j * n + i
      positions[k * 3] = (u - 0.5) * aspect * 2
      positions[k * 3 + 1] = (elev[k] / units) * exaggeration
      positions[k * 3 + 2] = (v - 0.5) * 2
    }
  }

  const index = new Uint32Array(quality * quality * 6)
  let p = 0
  for (let j = 0; j < quality; j++) {
    for (let i = 0; i < quality; i++) {
      const a = j * n + i
      const b = a + 1
      const c = a + n
      const d = c + 1
      index[p++] = a
      index[p++] = c
      index[p++] = b
      index[p++] = b
      index[p++] = c
      index[p++] = d
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * 3×3 メディアン（端はクランプ）。孤立した単セルノイズを完全に落とし、
 * 尾根の高さはほぼ保つ。
 */
function medianBlur3(values: Float32Array, n: number): void {
  const out = new Float32Array(values.length)
  const window = new Float32Array(9)

  for (let y = 0; y < n; y++) {
    const yu = y > 0 ? y - 1 : 0
    const yd = y < n - 1 ? y + 1 : n - 1
    for (let x = 0; x < n; x++) {
      const xl = x > 0 ? x - 1 : 0
      const xr = x < n - 1 ? x + 1 : n - 1

      let k = 0
      for (let yy = yu; yy <= yd; yy++) {
        const row = yy * n
        window[k++] = values[row + xl]
        window[k++] = values[row + x]
        window[k++] = values[row + xr]
      }

      out[y * n + x] = median9(window)
    }
  }

  values.set(out)
}

/** 9要素を挿入ソートして中央値（index 4）を返す。 */
function median9(v: Float32Array): number {
  for (let i = 1; i < 9; i++) {
    const value = v[i]
    let j = i - 1
    while (j >= 0 && v[j] > value) {
      v[j + 1] = v[j]
      j -= 1
    }
    v[j + 1] = value
  }
  return v[4]
}
