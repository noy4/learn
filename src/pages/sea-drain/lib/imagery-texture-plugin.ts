import * as THREE from 'three'
import { loadImagery, type ImagerySourceEntry } from './data/imagery'
import type { PluginContext } from './plugin-context'

type TextureStatus = 'idle' | 'loading' | 'ready' | 'error'

type ImageryTexturePluginOptions = {
  onStatus: (status: TextureStatus) => void
}

type ImageryTextureContext = Pick<PluginContext, 'viewer'> & {
  material: THREE.MeshStandardMaterial
  source: ImagerySourceEntry | null
}

export const BASE_TERRAIN_COLOR = '#6f8fa0'

export class ImageryTexturePlugin {
  #material: THREE.MeshStandardMaterial | null = null
  #texture: THREE.Texture | null = null
  #textureId = ''
  #token = 0
  #cache = new Map<string, THREE.Texture>()
  #onStatus: (status: TextureStatus) => void
  #viewer: PluginContext['viewer'] | null = null

  constructor({ onStatus }: ImageryTexturePluginOptions) {
    this.#onStatus = onStatus
  }

  update({ viewer, material, source }: ImageryTextureContext): void {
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
    this.#onStatus('idle')
  }

  #select(source: ImagerySourceEntry | null): void {
    const id = source?.id ?? ''
    if (id === this.#textureId) return

    if (!source) {
      this.#textureId = ''
      this.#token += 1
      this.#setTexture(null)
      this.#onStatus('idle')
      return
    }

    const token = ++this.#token
    this.#textureId = id

    const cached = this.#cache.get(id)
    if (cached) {
      this.#setTexture(cached)
      this.#onStatus('ready')
      return
    }

    this.#setTexture(null)
    this.#onStatus('loading')
    loadImagery(source)
      .then((texture) => {
        if (token !== this.#token) {
          texture.dispose()
          return
        }
        this.#cache.set(id, texture)
        this.#setTexture(texture)
        this.#onStatus('ready')
      })
      .catch(() => {
        if (token !== this.#token) return
        this.#onStatus('error')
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
