import { signal } from '@preact/signals-react'
import { Viewer, type ViewerOptions } from './viewer'

export class ViewerSession {
  readonly viewer = signal<Viewer | null>(null)

  #canvas: HTMLCanvasElement | null = null

  constructor(private readonly options: ViewerOptions = {}) {}

  setCanvas(canvas: HTMLCanvasElement | null): boolean {
    if (canvas === this.#canvas) return false

    this.dispose()
    this.#canvas = canvas
    if (canvas) this.viewer.value = new Viewer(canvas, this.options)
    return true
  }

  resetCamera(): void {
    this.viewer.value?.resetCamera()
  }

  dispose(): void {
    this.viewer.value?.dispose()
    this.viewer.value = null
    this.#canvas = null
  }
}
