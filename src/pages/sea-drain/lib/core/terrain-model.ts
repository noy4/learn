import { batch, computed, effect, signal } from '@preact/signals-react'
import * as THREE from 'three'
import type { Dataset } from '../data/dataset'
import { loadElevationSource, type Elevation } from '../data/elevation'
import type { AppModel } from './app-model'
import { buildGeometry, buildSolidGeometry, type Quality } from './terrain-geometry'
import type { Plugin } from './plugin'

const TERRAIN_SURFACE_COLOR = '#b8a37a'
const TERRAIN_BASE_COLOR = '#1d242d'
const TERRAIN_IMAGERY_TINT = '#ffffff'

export type TerrainStatus = 'idle' | 'loading' | 'ready' | 'error'
export type TerrainShape = 'surface' | 'solid'

export type TerrainOptions = {
  dataset: Dataset
  heights: Int16Array
  quality: Quality
  smooth: boolean
  exaggeration: number
  shape: TerrainShape
}

export class TerrainModel implements Plugin {
  readonly exaggeration = signal(20)
  readonly shape = signal<TerrainShape>('solid')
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
  readonly geometry = signal<THREE.BufferGeometry | null>(null)

  #token = 0
  #built: TerrainOptions | null = null
  #shaderContributions = new Map<string, (shader: THREE.WebGLProgramParametersWithUniforms) => void>()
  #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial[]> | null = null

  constructor(private readonly ctx: AppModel) { }

  setExaggeration(value: number): void { this.exaggeration.value = Math.max(1, Math.min(100, Math.round(value))) }
  setShape(shape: TerrainShape): void { this.shape.value = shape }
  setQuality(value: Quality): void { this.quality.value = value }
  toggleSmooth(): void { this.smooth.value = !this.smooth.value }
  setSource(id: string): void { this.selectedId.value = id }

  addSurfaceShaderContribution(
    id: string,
    contribution: (shader: THREE.WebGLProgramParametersWithUniforms) => void,
  ): () => void {
    this.#shaderContributions.set(id, contribution)
    this.#mesh?.material[0] && (this.#mesh.material[0].needsUpdate = true)
    this.ctx.viewer.value?.requestRender()
    return () => {
      this.#shaderContributions.delete(id)
      this.#mesh?.material[0] && (this.#mesh.material[0].needsUpdate = true)
      this.ctx.viewer.value?.requestRender()
    }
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
    const disposers = [
      effect(() => {
        const elevation = this.elevation.value
        const source = this.selected.value
        if (elevation && source) this.load()
      }),
      effect(() => this.#update()),
    ]
    return () => {
      disposers.forEach((fn) => fn())
      this.#invalidateLoad()
    }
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
      const data = await loadElevationSource(elevation, source, undefined, (ratio) => {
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

  #invalidateLoad(): void {
    this.#token += 1
  }

  #update(): void {
    const viewer = this.ctx.viewer.value
    const dataset = this.ctx.dataset.dataset.value
    const heights = this.heights.value
    const exaggeration = this.exaggeration.value
    const quality = this.quality.value
    const smooth = this.smooth.value
    const shape = this.shape.value

    if (!viewer || !dataset || !heights) return
    const options = {
      dataset,
      heights,
      exaggeration,
      quality,
      smooth,
      shape,
    }
    const stale =
      !this.#mesh ||
      this.#built?.dataset !== options.dataset ||
      this.#built?.quality !== options.quality ||
      this.#built.exaggeration !== options.exaggeration ||
      this.#built.smooth !== options.smooth ||
      this.#built.heights !== options.heights ||
      this.#built.shape !== options.shape

    if (!stale) return

    // geometry
    const surfaceGeometry = buildGeometry(options)
    const geometry = shape === 'solid'
      ? buildSolidGeometry(surfaceGeometry)
      : surfaceGeometry
    // update or create mesh
    if (this.#mesh) {
      this.#mesh.geometry.dispose()
      this.#mesh.geometry = geometry
    } else {
      // surface
      const surfaceMaterial = new THREE.MeshStandardMaterial({
        color: TERRAIN_SURFACE_COLOR,
        roughness: 0.9,
        metalness: 0,
        side: THREE.DoubleSide,
      })
      // compose surface shader contributions from plugins
      surfaceMaterial.onBeforeCompile = (shader) => {
        for (const contribution of this.#shaderContributions.values()) contribution(shader)
      }
      // base
      const baseMaterial = new THREE.MeshStandardMaterial({
        color: TERRAIN_BASE_COLOR,
        roughness: 1,
        metalness: 0,
        side: THREE.DoubleSide,
      })
      // scene
      this.#mesh = new THREE.Mesh(geometry, [surfaceMaterial, baseMaterial])
      viewer.scene.add(this.#mesh)
    }
    this.geometry.value = this.#mesh.geometry
    this.#built = options
    viewer.requestRender()
  }

  setTexture(texture: THREE.Texture | null): void {
    const surfaceMaterial = this.#mesh?.material[0]
    const baseMaterial = this.#mesh?.material[1]
    if (!surfaceMaterial || !baseMaterial) return
    surfaceMaterial.map = texture
    surfaceMaterial.color.set(texture ? TERRAIN_IMAGERY_TINT : TERRAIN_SURFACE_COLOR)
    surfaceMaterial.needsUpdate = true
    baseMaterial.color.set(TERRAIN_BASE_COLOR)
    baseMaterial.needsUpdate = true
    this.ctx.viewer.value?.requestRender()
  }

  dispose(): void {
    if (!this.#mesh) return
    this.#mesh.removeFromParent()
    this.#mesh.geometry.dispose()
    this.#mesh.material.forEach((material) => material.dispose())
    this.#mesh = null
    this.geometry.value = null
    this.#built = null
  }
}
