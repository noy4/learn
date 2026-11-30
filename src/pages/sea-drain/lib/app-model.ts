import { computed, effect, signal } from '@preact/signals-react'
import { DatasetModel } from './dataset-model'
import { ExtremeMarkerPlugin } from './extreme-marker-plugin'
import { ImageryModel } from './imagery-model'
import { ImageryTexturePlugin } from './imagery-texture-plugin'
import { SeaDrainModel } from './sea-drain-model'
import { TerrainModel } from './terrain-model'
import { TerrainPlugin } from './terrain-plugin'
import { Viewer } from './viewer'
import { WaterSurfacePlugin } from './water-surface-plugin'

const INITIAL_VIEW = {
  position: [1.4, 2.2, 3.2],
  target: [0, 0, 0],
} as const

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
  readonly viewer = signal<Viewer | null>(null)
  readonly terrainPlugin = new TerrainPlugin(this)
  readonly imageryTexture = new ImageryTexturePlugin(this)
  readonly waterSurface = new WaterSurfacePlugin(this)
  readonly extremeMarkers = new ExtremeMarkerPlugin(this)
  readonly plugins = [
    this.terrainPlugin,
    this.imageryTexture,
    this.waterSurface,
    this.extremeMarkers,
  ]

  readonly attributions = computed(() => [
    this.terrain.selected.value?.attribution,
    this.imagery.selected.value?.attribution
  ].filter((v): v is string => Boolean(v)))

  readonly canvas = signal<HTMLCanvasElement | null>(null)
  #canvasEl: HTMLCanvasElement | null = null

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  subscribe(): () => void {
    const disposers = [
      this.#syncView(),
      this.terrain.subscribe(),
      ...this.plugins.map((plugin) => plugin.subscribe()),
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
      const minElevation = this.terrain.selected.value?.min ?? 0
      this.seaDrain.setMinSeaLevel(minElevation)

      if (this.#canvasEl !== canvas) {
        this.#detachViewer()
        this.#disposePlugins()
        this.#canvasEl = canvas
        if (canvas)
          this.viewer.value = new Viewer(canvas, { view: INITIAL_VIEW })
      }
    })
  }

  #disposePlugins(): void {
    this.plugins.forEach((plugin) => plugin.dispose())
  }

  #detachViewer(): void {
    this.viewer.value?.dispose()
    this.viewer.value = null
    this.#canvasEl = null
  }

  #detach(): void {
    this.#disposePlugins()
    this.#detachViewer()
  }
}
