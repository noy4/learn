/**
 * 標高グリッドの共通ユーティリティ。高さはメートル、row 0 = 北。
 *
 * 地面は bbox の緯度スパンに対して `z = v * 2 - 1` で張るため、
 * シーン1ユニット = `latSpan / 2` 度。`metersPerUnit` はこの換算。
 */

/** グリッドの地理情報。 */
export interface TerrainMeta {
	lon0: number;
	lon1: number;
	lat0: number;
	lat1: number;
	width: number;
	height: number;
}

const METERS_PER_DEGREE = 111_320;

export function metersPerUnit(meta: TerrainMeta): number {
	return (Math.abs(meta.lat1 - meta.lat0) * METERS_PER_DEGREE) / 2;
}

/** int16 / float32 どちらの高さグリッドも扱う。 */
export type HeightGrid = Int16Array | Float32Array;

/** Grid sample in normalized u/v (v = 0 north). */
export function sampleUV(heights: HeightGrid, meta: TerrainMeta, u: number, v: number): number {
	const { width, height } = meta;
	const x = Math.min(Math.max(u, 0), 1) * (width - 1);
	const y = Math.min(Math.max(v, 0), 1) * (height - 1);
	const ix = Math.min(Math.floor(x), width - 2);
	const iy = Math.min(Math.floor(y), height - 2);
	const fx = x - ix;
	const fy = y - iy;
	const i = iy * width + ix;
	const a = heights[i];
	const b = heights[i + 1];
	const c = heights[i + width];
	const d = heights[i + width + 1];
	return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
