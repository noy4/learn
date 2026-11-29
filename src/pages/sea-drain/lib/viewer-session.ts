import { Viewer, type ViewerOptions } from './viewer'

export class ViewerSession {
  #canvas: HTMLCanvasElement | null = null
  #viewer: Viewer | null = null

  constructor(private readonly options: ViewerOptions = {}) {}

  get viewer(): Viewer | null {
    return this.#viewer
  }

  setCanvas(canvas: HTMLCanvasElement | null): boolean {
    if (canvas === this.#canvas) return false

    this.dispose()
    this.#canvas = canvas
    if (canvas) this.#viewer = new Viewer(canvas, this.options)
    return true
  }

  resetCamera(): void {
    this.#viewer?.resetCamera()
  }

  dispose(): void {
    this.#viewer?.dispose()
    this.#viewer = null
    this.#canvas = null
  }
}
