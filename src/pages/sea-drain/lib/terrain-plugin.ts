import { effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import type { AppModel } from './app-model'
import type { Dataset } from './data/dataset'
import { buildGeometry, type Quality } from './terrain-geometry'
import { BASE_TERRAIN_COLOR } from './imagery-texture-plugin'
import type { Plugin } from './plugin'

export type TerrainOptions = {
  dataset: Dataset
  heights: Int16Array
  quality: Quality
  smooth: boolean
  exaggeration: number
}

export class TerrainPlugin implements Plugin {
  readonly geometry = signal<THREE.BufferGeometry | null>(null)
  readonly material = signal<THREE.MeshStandardMaterial | null>(null)

  #built: TerrainOptions | null = null
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null

  constructor(private readonly ctx: AppModel) {}

  subscribe(): () => void {
    return effect(() => this.#update())
  }

  #update(): void {
    const viewer = this.ctx.viewerSession.viewer.value
    const dataset = this.ctx.dataset.dataset.value
    const heights = this.ctx.terrain.heights.value
    const exaggeration = this.ctx.terrain.exaggeration.value
    const quality = this.ctx.terrain.quality.value
    const smooth = this.ctx.terrain.smooth.value

    if (!viewer || !dataset || !heights) return
    const options = { dataset, heights, exaggeration, quality, smooth }
    const stale =
      !this.#mesh ||
      this.#built?.dataset !== options.dataset ||
      this.#built?.quality !== options.quality ||
      this.#built.exaggeration !== options.exaggeration ||
      this.#built.smooth !== options.smooth ||
      this.#built.heights !== options.heights

    if (stale) {
      const geometry = buildGeometry(options)
      if (this.#mesh) {
        this.#mesh.geometry.dispose()
        this.#mesh.geometry = geometry
      } else {
        const material = new THREE.MeshStandardMaterial({
          color: BASE_TERRAIN_COLOR,
          roughness: 0.9,
          metalness: 0,
          side: THREE.DoubleSide,
        })
        this.#mesh = new THREE.Mesh(geometry, material)
        viewer.scene.add(this.#mesh)
      }
      this.geometry.value = this.#mesh.geometry
      this.material.value = this.#mesh.material
      this.#built = options
    }

    viewer.requestRender()
  }

  dispose(): void {
    if (!this.#mesh) return
    this.#mesh.removeFromParent()
    this.#mesh.geometry.dispose()
    this.#mesh.material.dispose()
    this.#mesh = null
    this.geometry.value = null
    this.material.value = null
    this.#built = null
  }
}
