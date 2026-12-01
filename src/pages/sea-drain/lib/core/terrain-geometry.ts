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
  // metadata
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

  // buffers
  // positions: x, y, z for each vertex
  const positions = new Float32Array(n * n * 3)
  // uvs: texture coordinates for each vertex
  const uvs = new Float32Array(n * n * 2)
  const elev = new Float32Array(n * n)

  // elevation
  for (let j = 0; j < n; j++) {
    const v = j / quality
    for (let i = 0; i < n; i++) {
      elev[j * n + i] = sampleUV(heights, meta, i / quality, v)
    }
  }

  if (smooth) medianBlur3(elev, n)

  // vertices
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

  // indices: indices into positions, three per triangle
  const indices = new Uint32Array(quality * quality * 6)
  let p = 0
  for (let j = 0; j < quality; j++) {
    for (let i = 0; i < quality; i++) {
      const a = j * n + i
      const b = a + 1
      const c = a + n
      const d = c + 1
      indices[p++] = a
      indices[p++] = c
      indices[p++] = b
      indices[p++] = b
      indices[p++] = c
      indices[p++] = d
    }
  }

  // finish
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setAttribute('aElev', new THREE.BufferAttribute(elev, 1))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  geometry.addGroup(0, indices.length, 0)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

const SOLID_DEPTH_RATIO = 0.1
const SOLID_DEPTH_MIN = 0.1

export function buildSolidGeometry(surface: THREE.BufferGeometry): THREE.BufferGeometry {
  // source
  if (!surface.boundingBox) surface.computeBoundingBox()
  const bounds = surface.boundingBox
  const position = surface.getAttribute('position')
  const uv = surface.getAttribute('uv')
  const elevation = surface.getAttribute('aElev')
  const surfaceIndex = surface.getIndex()
  if (
    !bounds
    || !(position instanceof THREE.BufferAttribute)
    || !(uv instanceof THREE.BufferAttribute)
    || !(elevation instanceof THREE.BufferAttribute)
    || !surfaceIndex
  ) {
    return surface
  }

  // edge
  const n = Math.sqrt(position.count) | 0
  if (n < 2 || n * n !== position.count) return surface

  // edge: ordered position indices around the surface border
  const edge: number[] = []
  for (let x = 0; x < n; x++) edge.push(x)
  for (let z = 1; z < n; z++) edge.push(z * n + n - 1)
  for (let x = n - 2; x >= 0; x--) edge.push((n - 1) * n + x)
  for (let z = n - 2; z > 0; z--) edge.push(z * n)

  // buffers
  // bottom: minimum y minus 10% of terrain height, with a 0.1 minimum margin
  const bottom = bounds.min.y - Math.max(SOLID_DEPTH_MIN, (bounds.max.y - bounds.min.y) * SOLID_DEPTH_RATIO)
  // positions: surface xyz + wall top/bottom xyz + four bottom xyz
  const positions = new Float32Array(position.count * 3 + edge.length * 6 + 12)
  // uvs: surface uv + wall top/bottom uv + four bottom uv
  const uvs = new Float32Array(position.count * 2 + edge.length * 4 + 8)
  const elevations = new Float32Array(position.count + edge.length * 2 + 4)
  position.array.forEach((value, index) => { positions[index] = value })
  uv.array.forEach((value, index) => { uvs[index] = value })
  elevation.array.forEach((value, index) => { elevations[index] = value })

  const surfaceCount = surfaceIndex.count
  const solidIndices: number[] = Array.from(surfaceIndex.array as ArrayLike<number>)
  let vertexOffset = position.count * 3
  let uvOffset = position.count * 2
  let elevationOffset = position.count
  let vertex = position.count

  for (let i = 0; i < edge.length; i++) {
    const source = edge[i]
    positions[vertexOffset++] = position.getX(source)
    positions[vertexOffset++] = position.getY(source)
    positions[vertexOffset++] = position.getZ(source)
    positions[vertexOffset++] = position.getX(source)
    positions[vertexOffset++] = bottom
    positions[vertexOffset++] = position.getZ(source)
    uvs[uvOffset++] = i / (edge.length - 1)
    uvs[uvOffset++] = 0
    uvs[uvOffset++] = i / (edge.length - 1)
    uvs[uvOffset++] = 1
    elevations[elevationOffset++] = elevation.getX(source)
    elevations[elevationOffset++] = elevation.getX(source)
  }

  // walls
  const wallStart = surfaceCount
  for (let i = 0; i < edge.length; i++) {
    const next = (i + 1) % edge.length
    const a = vertex + i * 2
    const b = a + 1
    const c = vertex + next * 2
    const d = c + 1
    solidIndices.push(a, b, c, b, d, c)
  }

  // bottom
  const bottomStart = solidIndices.length
  const bottomA = vertex + edge.length * 2
  positions[vertexOffset++] = bounds.min.x
  positions[vertexOffset++] = bottom
  positions[vertexOffset++] = bounds.min.z
  positions[vertexOffset++] = bounds.max.x
  positions[vertexOffset++] = bottom
  positions[vertexOffset++] = bounds.min.z
  positions[vertexOffset++] = bounds.max.x
  positions[vertexOffset++] = bottom
  positions[vertexOffset++] = bounds.max.z
  positions[vertexOffset++] = bounds.min.x
  positions[vertexOffset++] = bottom
  positions[vertexOffset++] = bounds.max.z
  for (let i = 0; i < 8; i += 2) {
    uvs[uvOffset++] = i < 4 ? 1 : 0
    uvs[uvOffset++] = i % 4 === 0 ? 0 : 1
  }
  solidIndices.push(bottomA, bottomA + 2, bottomA + 1, bottomA, bottomA + 3, bottomA + 2)
  elevations.fill(0, elevationOffset)

  // finish
  const solid = new THREE.BufferGeometry()
  solid.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  solid.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  solid.setAttribute('aElev', new THREE.BufferAttribute(elevations, 1))
  solid.setIndex(solidIndices)
  solid.addGroup(0, surfaceCount, 0)
  solid.addGroup(wallStart, bottomStart - wallStart, 1)
  solid.addGroup(bottomStart, 6, 1)
  solid.computeVertexNormals()
  solid.computeBoundingSphere()
  surface.dispose()
  return solid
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
