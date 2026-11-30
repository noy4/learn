import { computed, signal } from '@preact/signals-react'
import type { ImagerySourceEntry } from '../data/imagery'

type ImageryStatus = 'idle' | 'loading' | 'ready' | 'error'

export class ImageryModel {
  readonly sources = signal<ImagerySourceEntry[]>([])
  readonly selectedId = signal('')
  readonly selected = computed(() => {
    const id = this.selectedId.value
    return id ? this.sources.value.find((source) => source.id === id) : undefined
  })
  readonly status = signal<ImageryStatus>('idle')
  #lastSelectedId = ''

  setSources(sources: ImagerySourceEntry[] = []): void {
    const selectedId = this.selectedId.value
    if (selectedId && !sources.some((source) => source.id === selectedId)) {
      this.selectedId.value = ''
    }
    this.sources.value = sources
    if (!this.#lastSelectedId && sources[0]) this.select(sources[0].id)
  }

  select(id: string): void {
    if (id && !this.sources.value.some((source) => source.id === id)) return
    if (id) this.#lastSelectedId = id
    this.selectedId.value = id
  }

  toggle(): void {
    if (this.selectedId.value) {
      this.select('')
      return
    }

    const sources = this.sources.value
    const source = sources.find((item) => item.id === this.#lastSelectedId) ?? sources[0]
    if (source) this.select(source.id)
  }
}
