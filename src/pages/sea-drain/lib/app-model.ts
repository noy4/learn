import { computed, effect, signal } from '@preact/signals-react'
import { DatasetModel } from './dataset-model'
import { ExtremeMarkerPlugin } from './extreme-marker-plugin'
import { ImageryModel } from './imagery-model'
import { SeaDrainModel } from './sea-drain-model'
import { TerrainModel } from './terrain-model'
import { TerrainPlugin } from './terrain-plugin'
import { TextureController } from './texture-controller'
import { Viewer } from './viewer'
import { WaterSurfacePlugin } from './water-surface-plugin'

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
  readonly terrainPlugin = new TerrainPlugin()
  readonly waterSurface = new WaterSurfacePlugin()

  readonly attributions = computed(() => [
    this.terrain.selected.value?.attribution,
    this.imagery.selected.value?.attribution
  ].filter((v): v is string => Boolean(v)))

  readonly canvas = signal<HTMLCanvasElement | null>(null)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  #canvasEl: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null
  #texture: TextureController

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
      if (this.#viewer && dataset && heights) {
        this.terrainPlugin.update({
          viewer: this.#viewer,
          dataset,
          heights,
          quality,
          smooth,
          exaggeration,
        })
        const material = this.terrainPlugin.material
        if (material) this.#texture.setMaterial(material)
      }
      if (this.#viewer && dataset && heights) {
        this.extremeMarkers.update({
          viewer: this.#viewer,
          dataset,
          heights,
          exaggeration,
        })
      }
      const geometry = this.terrainPlugin.geometry
      if (this.#viewer && geometry && dataset) {
        this.waterSurface.update({
          viewer: this.#viewer,
          terrain: geometry,
          dataset,
          seaLevel: this.seaDrain.seaLevel.value,
          exaggeration,
        })
      }
      this.#applyImagery()
    })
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
    this.terrainPlugin.dispose()
    this.extremeMarkers.dispose()
    this.waterSurface.dispose()

    this.#viewer?.dispose()
    this.#viewer = null
    this.#canvasEl = null
  }
}
