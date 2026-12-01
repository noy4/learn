import { publicUrl } from '#lib/public-url'
import type { ElevationSourceEntry } from './elevation'
import type { ImagerySourceEntry } from './imagery'

export type Dataset = {
  bounds: { lon0: number; lon1: number; lat0: number; lat1: number }
  elevation: {
    width: number
    height: number
    format: 'int16-le'
    row0: 'north'
    items: ElevationSourceEntry[]
  }
  imagery?: ImagerySourceEntry[]
}

export async function loadDataset(url = publicUrl('/data/dataset.json')): Promise<Dataset> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const data = (await res.json()) as {
    bounds: { lon0: number; lon1: number; lat0: number; lat1: number }
    elevation: {
      width: number
      height: number
      format: string
      row0: string
      items: ElevationSourceEntry[]
    }
    imagery?: ImagerySourceEntry[]
  }

  if (data.elevation?.format !== 'int16-le' || data.elevation?.row0 !== 'north') {
    throw new Error(
      `未対応の形式: ${data.elevation?.format ?? '?'} / ${data.elevation?.row0 ?? '?'}`,
    )
  }
  if (!Array.isArray(data.elevation.items) || data.elevation.items.length === 0) {
    throw new Error(`${url}: elevation が空です`)
  }
  const { lon0, lon1, lat0, lat1 } = data.bounds ?? {}
  const { width, height } = data.elevation
  if (
    ![lon0, lon1, lat0, lat1].every(Number.isFinite) ||
    lon0 >= lon1 ||
    lat0 >= lat1 ||
    !Number.isInteger(width) ||
    width < 2 ||
    !Number.isInteger(height) ||
    height < 2
  ) {
    throw new Error(`${url}: 範囲またはグリッド寸法が不正です`)
  }
  return data as Dataset
}
