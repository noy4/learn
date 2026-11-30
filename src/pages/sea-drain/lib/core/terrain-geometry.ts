import * as THREE from 'three'
import { metersPerUnit, sampleUV } from '#lib/terrain'
import type { Dataset } from '../data/dataset'

export type Quality = 128 | 256 | 512

export function buildGeometry({
  dataset,
  heights,
  quality,
  smooth,
  exaggeration,
}: {
  dataset: Dataset
  heights: Int16Array
  quality: Quality
  smooth: boolean
  exaggeration: number
}): THREE.BufferGeometry {
  const meta = {
    ...dataset.bounds,
    width: dataset.elevation.width,
    height: dataset.elevation.height,
  }
  const n = quality + 1
  const units = metersPerUnit(meta)
  const lonSpan = meta.lon1 - meta.lon0
  const latSpan = meta.lat1 - meta.lat0
  const midLat = (((meta.lat0 + meta.lat1) / 2) * Math.PI) / 180
  const aspect = (lonSpan * Math.cos(midLat)) / latSpan

  const positions = new Float32Array(n * n * 3)
  const uvs = new Float32Array(n * n * 2)
  const elev = new Float32Array(n * n)

  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      elev[j * n + i] = sampleUV(heights, meta, i / quality, v)
    }
  }

  if (smooth) medianBlur3(elev, n)

  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      const u = i / quality
      const k = j * n + i
      positions[k * 3] = (u - 0.5) * aspect * 2
      positions[k * 3 + 1] = (elev[k] / units) * exaggeration
      positions[k * 3 + 2] = (v - 0.5) * 2
      uvs[k * 2] = u
      uvs[k * 2 + 1] = v
    }
  }

  const index = new Uint32Array(quality * quality * 6)
  let p = 0
  for (let j = 0; j < quality; j++) {
    for (let i = 0; i < quality; i++) {
      const a = j * n + i
      const b = a + 1
      const c = a + n
      const d = c + 1
      index[p++] = a
      index[p++] = c
      index[p++] = b
      index[p++] = b
      index[p++] = c
      index[p++] = d
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function medianBlur3(values: Float32Array, n: number): void {
  const out = new Float32Array(values.length)
  const window = new Float32Array(9)

  for (let y = 0; y < n; y++) {
    const yu = y > 0 ? y - 1 : 0
    const yd = y < n - 1 ? y + 1 : n - 1
    for (let x = 0; x < n; x++) {
      const xl = x > 0 ? x - 1 : 0
      const xr = x < n - 1 ? x + 1 : n - 1

      let k = 0
      for (let yy = yu; yy <= yd; yy++) {
        const row = yy * n
        window[k++] = values[row + xl]
        window[k++] = values[row + x]
        window[k++] = values[row + xr]
      }

      out[y * n + x] = median9(window)
    }
  }

  values.set(out)
}

function median9(v: Float32Array): number {
  for (let i = 1; i < 9; i++) {
    const value = v[i]
    let j = i - 1
    while (j >= 0 && v[j] > value) {
      v[j + 1] = v[j]
      j -= 1
    }
    v[j + 1] = value
  }
  return v[4]
}
