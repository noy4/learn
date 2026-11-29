import * as THREE from 'three'
import type { Dataset } from './data/dataset'
import { buildGeometry, type Quality } from './terrain-geometry'
import { BASE_TERRAIN_COLOR } from './imagery-texture-plugin'
import type { PluginContext } from './plugin-context'

export type TerrainOptions = {
  dataset: Dataset
  heights: Int16Array
  quality: Quality
  smooth: boolean
  exaggeration: number
}

type TerrainContext = PluginContext & Omit<TerrainOptions, 'dataset' | 'heights' | 'exaggeration'>

export class TerrainPlugin {
  #built: TerrainOptions | null = null
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null

  get geometry(): THREE.BufferGeometry | null {
    return this.#mesh?.geometry ?? null
  }

  get material(): THREE.MeshStandardMaterial | null {
    return this.#mesh?.material ?? null
  }

  update({ viewer, ...options }: TerrainContext): void {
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
    this.#built = null
  }
}
