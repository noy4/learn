import { effect } from '@preact/signals-react'
import * as THREE from 'three'
import type { AppModel } from './app-model'
import { loadImagery, type ImagerySourceEntry } from './data/imagery'
import type { Plugin } from './plugin'
import type { Viewer } from './viewer'

export const BASE_TERRAIN_COLOR = '#6f8fa0'

export class ImageryTexturePlugin implements Plugin {
  #material: THREE.MeshStandardMaterial | null = null
  #texture: THREE.Texture | null = null
  #textureId = ''
  #token = 0
  #cache = new Map<string, THREE.Texture>()
  #viewer: Viewer | null = null

  constructor(private readonly ctx: AppModel) {}

  subscribe(): () => void {
    return effect(() => this.#update())
  }

  #update(): void {
    const viewer = this.ctx.viewerSession.viewer.value
    const material = this.ctx.terrainPlugin.material.value
    const source = this.ctx.imagery.selected.value ?? null

    if (!viewer || !material) return
    this.#viewer = viewer
    this.#material = material
    this.#setTexture(this.#texture)
    this.#select(source)
  }

  dispose(): void {
    this.#token += 1
    this.#textureId = ''
    if (this.#material) {
      this.#material.map = null
      this.#material.color.set(BASE_TERRAIN_COLOR)
      this.#material.needsUpdate = true
    }
    this.#material = null
    this.#viewer = null
    this.#texture = null
    for (const texture of this.#cache.values()) texture.dispose()
    this.#cache.clear()
    this.ctx.imagery.status.value = 'idle'
  }

  #select(source: ImagerySourceEntry | null): void {
    const id = source?.id ?? ''
    if (id === this.#textureId) return

    if (!source) {
      this.#textureId = ''
      this.#token += 1
      this.#setTexture(null)
      this.ctx.imagery.status.value = 'idle'
      return
    }

    const token = ++this.#token
    this.#textureId = id

    const cached = this.#cache.get(id)
    if (cached) {
      this.#setTexture(cached)
      this.ctx.imagery.status.value = 'ready'
      return
    }

    this.#setTexture(null)
    this.ctx.imagery.status.value = 'loading'
    loadImagery(source)
      .then((texture) => {
        if (token !== this.#token) {
          texture.dispose()
          return
        }
        this.#cache.set(id, texture)
        this.#setTexture(texture)
        this.ctx.imagery.status.value = 'ready'
      })
      .catch(() => {
        if (token !== this.#token) return
        this.ctx.imagery.status.value = 'error'
      })
  }

  #setTexture(texture: THREE.Texture | null): void {
    this.#texture = texture
    if (!this.#material) return
    this.#material.map = texture
    this.#material.color.set(texture ? '#ffffff' : BASE_TERRAIN_COLOR)
    this.#material.needsUpdate = true
    this.#viewer?.requestRender()
  }
}
