import { batch, computed, effect, signal } from '@preact/signals-react'
import {
  loadElevationSource,
  type Elevation,
  type ElevationSourceEntry,
} from './data/elevation'
import type { Quality } from './terrain-geometry'

export type TerrainStatus = 'idle' | 'loading' | 'ready' | 'error'

export class TerrainModel {
  readonly exaggeration = signal(20)
  readonly quality = signal<Quality>(512)
  readonly smooth = signal(true)

  readonly elevation = signal<Elevation | null>(null)
  readonly selectedId = signal('')
  readonly sources = computed(() => this.elevation.value?.items ?? [])
  readonly selected = computed(() => {
    const id = this.selectedId.value
    return id ? this.sources.value.find((source) => source.id === id) : undefined
  })
  readonly heights = signal<Int16Array | null>(null)
  readonly status = signal<TerrainStatus>('idle')
  readonly error = signal<string | null>(null)
  readonly progress = signal(0)

  #token = 0

  setExaggeration(value: number): void {
    this.exaggeration.value = Math.max(1, Math.min(100, Math.round(value)))
  }

  setQuality(value: Quality): void {
    this.quality.value = value
  }

  toggleSmooth(): void {
    this.smooth.value = !this.smooth.value
  }

  setSource(id: string): void {
    this.selectedId.value = id
  }

  setElevation(elevation: Elevation): void {
    batch(() => {
      this.elevation.value = elevation
      if (!elevation.items.some((source) => source.id === this.selectedId.value)) {
        this.selectedId.value = elevation.items[0]?.id ?? ''
      }
    })
  }

  subscribe(): () => void {
    const dispose = effect(() => {
      const elevation = this.elevation.value
      const source = this.selected.value
      if (elevation && source) this.load()
    })
    return () => {
      dispose()
      this.cancel()
    }
  }

  cancel(): void {
    this.#token += 1
  }

  async load(): Promise<void> {
    const elevation = this.elevation.value
    const source = this.selected.value
    if (!elevation || !source) return

    const token = ++this.#token
    this.status.value = 'loading'
    this.error.value = null
    this.progress.value = 0

    try {
      const data = await loadElevationSource(elevation, source.id, '/data/', (ratio) => {
        if (token === this.#token) this.progress.value = ratio
      })
      if (token !== this.#token) return

      this.heights.value = data.heights
      this.status.value = 'ready'
    } catch (err) {
      if (token !== this.#token) return
      this.error.value = err instanceof Error ? err.message : String(err)
      this.status.value = 'error'
    }
  }
}
