import { effect } from '@preact/signals-react'
import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import type { AppModel } from './app-model'
import type { Plugin } from './plugin'

export class WaterSurfacePlugin implements Plugin {
  #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null

  constructor(private readonly ctx: AppModel) {}

  subscribe(): () => void {
    return effect(() => this.#update())
  }

  #update(): void {
    const viewer = this.ctx.viewerSession.viewer.value
    const terrain = this.ctx.terrainPlugin.geometry.value
    const dataset = this.ctx.dataset.dataset.value
    const seaLevel = this.ctx.seaDrain.seaLevel.value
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

  dispose(): void {
    if (!this.#mesh) return
    this.#mesh.removeFromParent()
    this.#mesh.geometry.dispose()
    this.#mesh.material.dispose()
    this.#mesh = null
  }
}
