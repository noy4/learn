import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import type { Dataset } from './data/dataset'
import type { Viewer } from './viewer'

type WaterSurfaceContext = {
  viewer: Viewer
  terrain: THREE.BufferGeometry
  dataset: Dataset
  seaLevel: number
  exaggeration: number
}

export class WaterSurfacePlugin {
  #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null

  update({ viewer, terrain, dataset, seaLevel, exaggeration }: WaterSurfaceContext): void {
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
