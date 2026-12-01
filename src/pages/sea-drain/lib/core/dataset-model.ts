import { signal } from '@preact/signals-react'
import { loadDataset, type Dataset } from '../data/dataset'

export class DatasetModel {
  readonly dataset = signal<Dataset | null>(null)
  readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle')
  readonly error = signal<string | null>(null)
  #token = 0

  dispose(): void {
    this.#token++
    if (this.status.value === 'loading') this.status.value = 'idle'
  }

  async load(): Promise<Dataset | null> {
    if (this.dataset.value) return this.dataset.value
    const token = ++this.#token
    this.status.value = 'loading'
    this.error.value = null
    try {
      const dataset = await loadDataset()
      if (token !== this.#token) return null
      this.dataset.value = dataset
      this.status.value = 'ready'
      return dataset
    } catch (err) {
      if (token !== this.#token) return null
      this.error.value = err instanceof Error ? err.message : String(err)
      this.status.value = 'error'
      return null
    }
  }
}
