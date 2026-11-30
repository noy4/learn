import { effect, signal } from '@preact/signals-react'
import { createAttributions } from './attributions'
import { DatasetModel } from './dataset-model'
import { ExtremeMarkerPlugin } from './extreme-marker-plugin'
import { ImageryModel } from './imagery-model'
import { ImageryTexturePlugin } from './imagery-texture-plugin'
import { SeaDrainPlugin } from './sea-drain-plugin'
import { TerrainModel } from './terrain-model'
import { Viewer } from './viewer'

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
  readonly imagery = new ImageryModel()
  readonly viewer = signal<Viewer | null>(null)
  readonly terrain = new TerrainModel(this)
  readonly imageryTexture = new ImageryTexturePlugin(this)
  readonly seaDrain = new SeaDrainPlugin(this)
  readonly extremeMarkers = new ExtremeMarkerPlugin(this)
  readonly plugins = [this.imageryTexture, this.seaDrain, this.extremeMarkers]

  readonly attributions = createAttributions(this.terrain, this.imagery)

  readonly canvas = signal<HTMLCanvasElement | null>(null)
  #canvasEl: HTMLCanvasElement | null = null

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  subscribe(): () => void {
    const disposers = [
      this.#syncViewer(),
      this.terrain.subscribe(),
      ...this.plugins.map((p) => p.subscribe()),
    ]
    this.load()

    return () => {
      disposers.forEach((fn) => fn())
      this.dataset.cancel()
      this.#detach()
    }
  }

  async load(): Promise<void> {
    const dataset = await this.dataset.load()
    if (!dataset) return
    this.terrain.setElevation(dataset.elevation)
    this.imagery.setSources(dataset.imagery)
  }

  /** Synchronize the connection state between the canvas and viewer. */
  #syncViewer(): () => void {
    return effect(() => {
      const canvas = this.canvas.value

      if (this.#canvasEl !== canvas) {
        this.#detach()
        this.#canvasEl = canvas
        if (canvas)
          this.viewer.value = new Viewer(canvas, { view: INITIAL_VIEW })
      }
    })
  }

  /** Detach the complete viewer setup. */
  #detach(): void {
    this.#disposeViewerResources()
    this.#detachViewer()
  }

  /** Dispose rendering resources associated with the viewer. */
  #disposeViewerResources(): void {
    this.terrain.dispose()
    this.plugins.forEach((p) => p.dispose())
  }

  /** Detach the viewer from its canvas. */
  #detachViewer(): void {
    this.viewer.value?.dispose()
    this.viewer.value = null
    this.#canvasEl = null
  }
}
