import { computed, effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import type { Dataset } from './data/dataset'
import { DatasetModel } from './dataset-model'
import { buildGeometry, type Quality } from './terrain-geometry'
import { ImageryModel } from './imagery-model'
import { ExtremeMarkerPlugin } from './extreme-marker-plugin'
import { SeaDrainModel } from './sea-drain-model'
import { TerrainModel } from './terrain-model'
import { BASE_TERRAIN_COLOR, TextureController } from './texture-controller'
import { Viewer } from './viewer'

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
  readonly seaDrain = new SeaDrainModel()
  readonly extremeMarkers = new ExtremeMarkerPlugin()

  readonly attributions = computed(() => [
    this.terrain.selected.value?.attribution,
    this.imagery.selected.value?.attribution
  ].filter((v): v is string => Boolean(v)))

  readonly canvas = signal<HTMLCanvasElement | null>(null)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  #built: TerrainOptions | null = null
  #canvasEl: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null
  #texture: TextureController
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null
  #water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null

  constructor() {
    this.#texture = new TextureController({
      onStatus: (status) => {
        this.imagery.status.value = status
      },
      requestRender: () => this.#viewer?.requestRender(),
    })
  }

  subscribe(): () => void {
    const disposers = [
      this.#syncView(),
      this.terrain.subscribe(),
    ]
    this.load()

    return () => {
      disposers.forEach((fn) => fn())
      this.dataset.cancel()
      this.seaDrain.pause()
      this.#detach()
    }
  }

  async load(): Promise<void> {
    const dataset = await this.dataset.load()
    if (!dataset) return
    this.terrain.setElevation(dataset.elevation)
    this.imagery.setSources(dataset.imagery)
  }

  #syncView(): () => void {
    return effect(() => {
      const canvas = this.canvas.value
      const exaggeration = this.terrain.exaggeration.value
      const quality = this.terrain.quality.value
      const smooth = this.terrain.smooth.value
      const dataset = this.dataset.dataset.value
      const heights = this.terrain.heights.value
      const minElevation = this.terrain.selected.value?.min ?? 0
      this.seaDrain.setMinSeaLevel(minElevation)
      this.seaDrain.seaLevel.value
      this.extremeMarkers.visible.value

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
      if (this.#viewer && dataset && heights) {
        this.extremeMarkers.update({
          scene: this.#viewer.scene,
          dataset,
          heights,
          exaggeration,
        })
        this.#viewer.requestRender()
      }
      this.#applyWater()
      this.#applyImagery()
    })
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

  #applyWater(): void {
    const dataset = this.dataset.dataset.value
    if (!this.#viewer || !this.#mesh || !dataset) return
    if (!this.#water) {
      if (!this.#mesh.geometry.boundingBox) this.#mesh.geometry.computeBoundingBox()
      const bounds = this.#mesh.geometry.boundingBox
      if (!bounds) return
      const size = bounds.getSize(new THREE.Vector3())
      const material = new THREE.MeshStandardMaterial({
        color: 0x1687c9,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        roughness: 0.25,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
      this.#water = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), material)
      this.#water.rotation.x = -Math.PI / 2
      this.#viewer.scene.add(this.#water)
    }
    const units = metersPerUnit({
      ...dataset.bounds,
      width: dataset.elevation.width,
      height: dataset.elevation.height,
    })
    this.#water.position.y = (this.seaDrain.seaLevel.value / units) * this.terrain.exaggeration.value
    this.#viewer.requestRender()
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

  resetCamera(): void {
    this.#viewer?.resetCamera()
  }

  #detach(): void {
    this.#texture.reset()
    if (this.#mesh && this.#viewer) {
      this.#viewer.scene.remove(this.#mesh)
      this.#mesh.geometry.dispose()
      this.#mesh.material.dispose()
      this.#mesh = null
    }
    this.extremeMarkers.dispose()
    if (this.#water && this.#viewer) {
      this.#viewer.scene.remove(this.#water)
      this.#water.geometry.dispose()
      this.#water.material.dispose()
      this.#water = null
    }
    this.#built = null

    this.#viewer?.dispose()
    this.#viewer = null
    this.#canvasEl = null
  }
}
