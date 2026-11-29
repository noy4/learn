import { signal } from '@preact/signals-react'
import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import type { Dataset } from './data/dataset'
import type { Viewer } from './viewer'

type MarkerContext = {
  viewer: Viewer
  dataset: Dataset
  heights: Int16Array
  exaggeration: number
}

export class ExtremeMarkerPlugin {
  readonly visible = signal(true)

  #group: THREE.Group | null = null

  toggle(): void {
    this.visible.value = !this.visible.value
  }

  update({ viewer, dataset, heights, exaggeration }: MarkerContext): void {
    let minIndex = 0
    let maxIndex = 0
    for (let i = 1; i < heights.length; i++) {
      if (heights[i] < heights[minIndex]) minIndex = i
      if (heights[i] > heights[maxIndex]) maxIndex = i
    }

    const meta = {
      ...dataset.bounds,
      width: dataset.elevation.width,
      height: dataset.elevation.height,
    }
    const midLat = ((meta.lat0 + meta.lat1) / 2) * Math.PI / 180
    const aspect = (meta.lon1 - meta.lon0) * Math.cos(midLat) / (meta.lat1 - meta.lat0)
    const units = metersPerUnit(meta)

    if (!this.#group) {
      this.#group = new THREE.Group()
      const geometry = new THREE.SphereGeometry(0.02, 20, 20)
      this.#group.add(
        new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xff6b4a })),
        new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x4ad7ff })),
      )
      viewer.scene.add(this.#group)
    }

    this.#group.visible = this.visible.value
    for (const [markerIndex, heightIndex] of [maxIndex, minIndex].entries()) {
      const x = heightIndex % meta.width
      const y = Math.floor(heightIndex / meta.width)
      this.#group.children[markerIndex].position.set(
        (x / (meta.width - 1) - 0.5) * aspect * 2,
        (heights[heightIndex] / units) * exaggeration,
        (y / (meta.height - 1) - 0.5) * 2,
      )
    }
    viewer.requestRender()
  }

  dispose(): void {
    if (!this.#group) return
    this.#group.removeFromParent()
    for (const child of this.#group.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose()
        child.material.dispose()
      }
    }
    this.#group = null
  }
}
