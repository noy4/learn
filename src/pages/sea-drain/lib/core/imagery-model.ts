import { computed, effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import type { AppModel } from './app-model'
import { loadImagery, type ImagerySourceEntry } from '../data/imagery'
import type { Plugin } from './plugin'

type ImageryStatus = 'idle' | 'loading' | 'ready' | 'error'

export class ImageryModel implements Plugin {
  readonly sources = signal<ImagerySourceEntry[]>([])
  readonly selectedId = signal('')
  readonly selected = computed(() => {
    const id = this.selectedId.value
    return id ? this.sources.value.find((source) => source.id === id) : undefined
  })
  readonly status = signal<ImageryStatus>('idle')

  #lastSelectedId = ''
  #texture: THREE.Texture | null = null
  #textureId = ''
  #token = 0
  #cache = new Map<string, THREE.Texture>()

  constructor(private readonly ctx: AppModel) { }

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

  subscribe(): () => void {
    return effect(() => this.#update())
  }

  dispose(): void {
    this.#invalidateTextureLoad()
    this.#textureId = ''
    this.ctx.terrain.setTexture(null)
    this.#texture = null
    for (const texture of this.#cache.values()) texture.dispose()
    this.#cache.clear()
    this.status.value = 'idle'
  }

  #update(): void {
    const geometry = this.ctx.terrain.geometry.value
    const source = this.selected.value ?? null

    if (!geometry) return
    this.#setTexture(this.#texture)
    this.#select(source)
  }

  #select(source: ImagerySourceEntry | null): void {
    const id = source?.id ?? ''
    if (id === this.#textureId) return

    if (!source) {
      this.#textureId = ''
      this.#invalidateTextureLoad()
      this.#setTexture(null)
      this.status.value = 'idle'
      return
    }

    const token = ++this.#token
    this.#textureId = id

    const cached = this.#cache.get(id)
    if (cached) {
      this.#setTexture(cached)
      this.status.value = 'ready'
      return
    }

    this.#setTexture(null)
    this.status.value = 'loading'
    loadImagery(source)
      .then((texture) => {
        if (token !== this.#token) {
          texture.dispose()
          return
        }
        this.#cache.set(id, texture)
        this.#setTexture(texture)
        this.status.value = 'ready'
      })
      .catch(() => {
        if (token !== this.#token) return
        this.status.value = 'error'
      })
  }

  #setTexture(texture: THREE.Texture | null): void {
    this.#texture = texture
    this.ctx.terrain.setTexture(texture)
  }

  #invalidateTextureLoad(): void {
    this.#token += 1
  }
}
