import { effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import { Viewer } from './viewer'
import { metersPerUnit, sampleUV, type TerrainMeta } from '../../lib/terrain'
import { generateTerrain } from './dummy'

export type Quality = 128 | 256 | 512

const COLOR = '#6f8fa0'

/**
 * Relief view without sea level, custom shaders or elevation colours: one
 * plain material, height baked into the position buffer.
 */
export class ReliefModel {
  readonly exaggeration = signal(10)
  readonly quality = signal<Quality>(128)

  readonly canvas = signal<HTMLCanvasElement | null>(null)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  #terrain: { meta: TerrainMeta; heights: Float32Array } | null = null
  #built: { quality: Quality; exaggeration: number } | null = null
  #canvasEl: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null

  constructor() {
    this.#terrain = generateTerrain()
  }

  setExaggeration(value: number): void {
    this.exaggeration.value = Math.max(1, Math.min(50, Math.round(value)))
  }

  setQuality(value: Quality): void {
    this.quality.value = value
  }

  resetCamera(): void {
    this.#viewer?.resetCamera()
  }

  subscribe(): () => void {
    const dispose = effect(() => {
      const canvas = this.canvas.value
      const exaggeration = this.exaggeration.value
      const quality = this.quality.value

      if (canvas !== this.#canvasEl) {
        this.#detach()
        if (canvas) {
          this.#canvasEl = canvas
          this.#viewer = new Viewer(canvas)
        }
      }
      this.#apply(exaggeration, quality)
    })
    return () => {
      dispose()
      this.#detach()
    }
  }

  #apply(exaggeration: number, quality: Quality): void {
    const terrain = this.#terrain
    const stale =
      !this.#mesh || this.#built?.quality !== quality || this.#built.exaggeration !== exaggeration

    if (terrain && this.#viewer && stale) {
      this.#buildMesh(terrain.meta, terrain.heights, quality, exaggeration)
    }
    this.#viewer?.requestRender()
  }

  #buildMesh(
    meta: TerrainMeta,
    heights: Float32Array,
    quality: Quality,
    exaggeration: number,
  ): void {
    const viewer = this.#viewer
    if (!viewer) return

    const geometry = buildGeometry(meta, heights, quality, exaggeration)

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

    this.#built = { quality, exaggeration }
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
  meta: TerrainMeta,
  heights: Float32Array,
  quality: Quality,
  exaggeration: number,
): THREE.BufferGeometry {
  const n = quality + 1
  const units = metersPerUnit(meta)
  const lonSpan = meta.lon1 - meta.lon0
  const latSpan = meta.lat1 - meta.lat0
  const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180
  const aspect = (lonSpan * Math.cos(midLat)) / latSpan

  const positions = new Float32Array(n * n * 3)

  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      const u = i / quality
      const k = j * n + i
      const h = sampleUV(heights, meta, u, v)
      positions[k * 3] = (u - 0.5) * aspect * 2
      positions[k * 3 + 1] = (Math.max(h, 0) / units) * exaggeration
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
