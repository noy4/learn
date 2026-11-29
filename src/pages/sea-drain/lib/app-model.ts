import { computed, effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import type { Dataset } from './data/dataset'
import { DatasetModel } from './dataset-model'
import { buildGeometry, type Quality } from './terrain-geometry'
import { ImageryModel } from './imagery-model'
import { TerrainModel, type TerrainStatus } from './terrain-model'
import { BASE_TERRAIN_COLOR, TextureController } from './texture-controller'
import { Viewer } from './viewer'

export type Status = TerrainStatus

type TerrainOptions = {
  dataset: Dataset
  heights: Int16Array
  quality: Quality
  smooth: boolean
  exaggeration: number
}

type ApplyOptions = Omit<TerrainOptions, 'dataset' | 'heights'> & {
  dataset: Dataset | null
  heights: Int16Array | null
}

/**
 * ビルド済みの広域標高グリッドを読み込んで表示するビュー。
 * データセット（GSI / Terrarium / 合成）を切り替えられる。
 * テクスチャ（空中写真など）は dataset.json の `imagery` から選べる。
 */
export class AppModel {
  readonly dataset = new DatasetModel()
  readonly terrain = new TerrainModel()
  readonly imagery = new ImageryModel()

  readonly attributions = computed(() =>
    [this.terrain.selected.value?.attribution, this.imagery.selected.value?.attribution].filter(
      (v): v is string => Boolean(v),
    ),
  )

  readonly canvas = signal<HTMLCanvasElement | null>(null)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  #built: TerrainOptions | null = null
  #canvasEl: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null
  #texture: TextureController
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null
  #loadToken = 0

  constructor() {
    this.#texture = new TextureController({
      onStatus: (status) => {
        this.imagery.status.value = status
      },
      requestRender: () => this.#viewer?.requestRender(),
    })
  }

  setTerrainSource(id: string): void {
    if (id === this.terrain.selectedId.value) return
    this.terrain.setSource(id)
    const dataset = this.dataset.dataset.value
    if (dataset) this.terrain.load(dataset)
  }

  resetCamera(): void {
    this.#viewer?.resetCamera()
  }

  async load(): Promise<void> {
    const token = ++this.#loadToken
    const dataset = await this.dataset.load()
    if (!dataset || token !== this.#loadToken) return
    this.terrain.setSources(dataset.elevation.items)
    this.imagery.setSources(dataset.imagery)
    await this.terrain.load(dataset)
  }

  subscribe(): () => void {
    const dispose = effect(() => {
      const canvas = this.canvas.value
      const exaggeration = this.terrain.exaggeration.value
      const quality = this.terrain.quality.value
      const smooth = this.terrain.smooth.value
      const dataset = this.dataset.dataset.value
      const heights = this.terrain.heights.value

      if (canvas !== this.#canvasEl) {
        this.#detach()
        if (canvas) {
          this.#canvasEl = canvas
          this.#viewer = new Viewer(canvas, {
            view: { position: [1.4, 2.2, 3.2], target: [0, 0, 0] },
          })
        }
      }
      this.#applyTerrain({ dataset, heights, quality, smooth, exaggeration })
      this.#applyImagery()
    })

    this.load()

    return () => {
      dispose()
      this.#loadToken++
      this.dataset.cancel()
      this.terrain.cancel()
      this.#detach()
    }
  }

  #applyTerrain({ dataset, heights, quality, smooth, exaggeration }: ApplyOptions): void {
    const stale =
      !this.#mesh ||
      this.#built?.dataset !== dataset ||
      this.#built?.quality !== quality ||
      this.#built.exaggeration !== exaggeration ||
      this.#built.smooth !== smooth ||
      this.#built.heights !== heights

    if (dataset && heights && this.#viewer && stale) {
      this.#buildMesh({ dataset, heights, quality, smooth, exaggeration })
    }
    this.#viewer?.requestRender()
  }

  #buildMesh({ dataset, heights, quality, smooth, exaggeration }: TerrainOptions): void {
    const viewer = this.#viewer
    if (!viewer) return

    const geometry = buildGeometry({ dataset, heights, quality, smooth, exaggeration })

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
      const mesh = new THREE.Mesh(geometry, material)
      this.#mesh = mesh
      viewer.scene.add(mesh)
      this.#texture.setMaterial(material)
    }

    this.#built = { dataset, heights, quality, exaggeration, smooth }
  }

  #applyImagery(): void {
    const id = this.imagery.selectedId.value
    if (id === '') {
      this.#texture.select(null)
      return
    }

    const source = this.imagery.selected.value
    if (source) this.#texture.select(source)
  }

  #detach(): void {
    this.#texture.reset()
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
