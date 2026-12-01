import { effect, signal } from '@preact/signals-react'
import { createAttributions } from './attributions'
import { CommandHost } from './command-host'
import { CommandPaletteModel } from './command-palette-model'
import { ControlPanelHost } from './control-panel-host'
import { DatasetModel } from './dataset-model'
import { ExtremeMarkerPlugin } from '../plugins/extreme-marker/extreme-marker-plugin'
import { ImageryModel } from './imagery-model'
import { OverlayHost } from './overlay-host'
import type { Plugin } from './plugin'
import { SeaDrainPlugin } from '../plugins/sea-drain/sea-drain-plugin'
import { TerrainModel } from './terrain-model'
import { SidebarHost } from './sidebar-host'
import { SidebarModel } from './sidebar'
import { Viewer } from './viewer'

const INITIAL_VIEW = {
  position: [1.4, 2.2, 3.2],
  target: [0, 0, 0],
} as const

/** App model */
export class AppModel {
  readonly dataset = new DatasetModel()
  readonly viewer = signal<Viewer | null>(null)
  readonly commands = new CommandHost()
  readonly commandPalette = new CommandPaletteModel(this.commands)
  readonly controlPanel = new ControlPanelHost()
  readonly sidebarPanel = new SidebarHost()
  readonly overlay = new OverlayHost()
  readonly terrain = new TerrainModel(this)
  readonly imagery = new ImageryModel(this)
  readonly plugins: Plugin[]

  readonly attributions = createAttributions(this.terrain, this.imagery)

  readonly canvas = signal<HTMLCanvasElement | null>(null)
  readonly sidebar = new SidebarModel()
  #canvasEl: HTMLCanvasElement | null = null

  constructor() {
    this.plugins = [
      new SeaDrainPlugin(this),
      new ExtremeMarkerPlugin(this),
    ]
  }

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  subscribe(): () => void {
    const disposers = [
      this.#syncViewer(),
      this.commands.subscribe(),
      this.commandPalette.subscribe(),
      this.sidebar.subscribe(this.commands),
      this.controlPanel.subscribe(),
      this.sidebarPanel.subscribe(),
      this.overlay.subscribe(),
      this.terrain.subscribe(),
      this.imagery.subscribe(),
      ...this.plugins.map((p) => p.subscribe()),
    ]
    this.load()

    return () => {
      disposers.forEach((fn) => fn())
      this.dataset.dispose()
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
    this.imagery.dispose()
    this.plugins.forEach((p) => p.dispose())
  }

  /** Detach the viewer from its canvas. */
  #detachViewer(): void {
    this.viewer.value?.dispose()
    this.viewer.value = null
    this.#canvasEl = null
  }
}
