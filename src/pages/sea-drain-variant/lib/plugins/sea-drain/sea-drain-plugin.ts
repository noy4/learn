import { effect, signal } from '@preact/signals-react'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import { SeaDrainControls } from './SeaDrainControls'
import { WaterStyleControl } from './WaterStyleControl'
import type { AppModel } from '../../core/app-model'
import type { Plugin } from '../../core/plugin'

const PLAYBACK_SPEED = 500

export type WaterStyle = 'transparent' | 'depth'

export class SeaDrainPlugin implements Plugin {
  readonly waterStyle = signal<WaterStyle>('transparent')
  readonly seaLevel = signal(0)
  readonly minSeaLevel = signal(0)
  readonly playing = signal(false)

  #frame = 0
  #lastTime = 0
  #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null

  constructor(private readonly ctx: AppModel) { }

  subscribe(): () => void {
    const { terrain } = this.ctx
    const disposers = [
      // sync min sea level
      effect(() => {
        this.#setMinSeaLevel(terrain.selected.value?.min)
      }),
      effect(() => this.#updateSurface()),
      this.ctx.controlPanel.register({
        id: 'sea-drain',
        section: 'primary',
        mount: (target) => {
          const root = createRoot(target)
          root.render(createElement(SeaDrainControls, { plugin: this }))
          return () => root.unmount()
        },
      }),
      this.ctx.sidebarPanel.register({
        id: 'sea-drain-water-style',
        mount: (target) => {
          const root = createRoot(target)
          root.render(createElement(WaterStyleControl, { plugin: this }))
          return () => root.unmount()
        },
      }),
    ]
    return () => disposers.forEach((fn) => fn())
  }

  #setMinSeaLevel(value = 0): void {
    const minSeaLevel = Math.min(0, value)
    if (minSeaLevel === this.minSeaLevel.peek()) return
    this.minSeaLevel.value = minSeaLevel
    this.setSeaLevel(this.seaLevel.peek())
  }

  togglePlayback(): void {
    if (this.playing.value) {
      this.pause()
      return
    }
    if (this.seaLevel.value <= this.minSeaLevel.value) return

    this.playing.value = true
    this.#lastTime = performance.now()
    this.#frame = requestAnimationFrame(this.#tick)
  }

  setWaterStyle(style: WaterStyle): void {
    this.waterStyle.value = style
  }

  reset(): void {
    this.pause()
    this.seaLevel.value = 0
  }

  pause(): void {
    if (this.#frame) cancelAnimationFrame(this.#frame)
    this.#frame = 0
    this.playing.value = false
  }

  setSeaLevel(value: number): void {
    const seaLevel = Math.max(this.minSeaLevel.value, Math.min(0, Math.round(value)))
    if (seaLevel !== this.seaLevel.value) this.seaLevel.value = seaLevel
    if (seaLevel <= this.minSeaLevel.value) this.pause()
  }

  dispose(): void {
    this.pause()
    if (!this.#mesh) return
    this.#mesh.removeFromParent()
    this.#mesh.geometry.dispose()
    this.#mesh.material.dispose()
    this.#mesh = null
  }

  #updateSurface(): void {
    const viewer = this.ctx.viewer.value
    const terrain = this.ctx.terrain.geometry.value
    const dataset = this.ctx.dataset.dataset.value
    const seaLevel = this.seaLevel.value
    const exaggeration = this.ctx.terrain.exaggeration.value

    if (!viewer || !terrain || !dataset) return
    if (!this.#mesh) {
      if (!terrain.boundingBox) terrain.computeBoundingBox()
      const bounds = terrain.boundingBox
      if (!bounds) return
      const size = bounds.getSize(new THREE.Vector3())
      const material = new THREE.MeshStandardMaterial({
        color: 0x1687c9,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        roughness: 0.25,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
      this.#mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), material)
      this.#mesh.rotation.x = -Math.PI / 2
      viewer.scene.add(this.#mesh)
    }

    const units = metersPerUnit({
      ...dataset.bounds,
      width: dataset.elevation.width,
      height: dataset.elevation.height,
    })
    this.#mesh.position.y = (seaLevel / units) * exaggeration
    viewer.requestRender()
  }

  #tick = (time: number): void => {
    if (!this.playing.value) return
    const elapsed = Math.min(time - this.#lastTime, 100)
    this.#lastTime = time
    this.seaLevel.value = Math.max(
      this.minSeaLevel.value,
      this.seaLevel.value - (PLAYBACK_SPEED * elapsed) / 1000,
    )
    if (this.seaLevel.value <= this.minSeaLevel.value) {
      this.pause()
      return
    }
    this.#frame = requestAnimationFrame(this.#tick)
  }
}
