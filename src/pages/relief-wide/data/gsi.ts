import type { TerrainMeta } from '../../relief/terrain';

/** 富士山周辺。dem_png は z=14 のみ提供なので bbox はタイル数が現実的な範囲に絞る。 */
export const GSI_BBOX = { lon0: 138.68, lon1: 138.82, lat0: 35.31, lat1: 35.41 } as const;
export const GSI_ZOOM = 14;
/** 出力グリッドの一辺。ここから品質ボタンでさらに間引く。 */
export const GSI_GRID = 1024;

const TILE_SIZE = 256;
const TILE_URL = (z: number, x: number, y: number) =>
	`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`;

export interface GsiTerrain {
	meta: TerrainMeta;
	heights: Float32Array;
	stats: { tiles: number; tilesX: number; tilesY: number };
}

/** 経度 → タイル座標（小数）。 */
function lonToTileX(lon: number, z: number): number {
	return ((lon + 180) / 360) * 2 ** z;
}

/** 緯度 → タイル座標（小数、Web メルカトル）。 */
function latToTileY(lat: number, z: number): number {
	const rad = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
}

/**
 * GSI 標高タイルの RGB を標高(m) に戻す。
 * x = R*65536 + G*256 + B を 24bit 符号付きとみなし 0.01 倍。
 * (128, 0, 0) は無効値。
 */
function decodeElevation(r: number, g: number, b: number): number | null {
	if (r === 128 && g === 0 && b === 0) return null;
	const x = r * 65536 + g * 256 + b;
	return (x >= 0x800000 ? x - 0x1000000 : x) * 0.01;
}

/** PNG をデコードして RGBA を取り出す。 */
async function decodeTile(url: string): Promise<Uint8ClampedArray | null> {
	const res = await fetch(url);
	// 提供範囲外は 404。穴として扱い、呼び出し側で 0m 埋めする。
	if (res.status === 404) return null;
	if (!res.ok) throw new Error(`GSI tile: HTTP ${res.status} ${url}`);

	const bitmap = await createImageBitmap(await res.blob());
	const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE);
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) throw new Error('GSI tile: 2D context unavailable');
	ctx.drawImage(bitmap, 0, 0);
	bitmap.close();
	return ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
}

/**
 * bbox を覆う GSI 標高タイルを取得し、row0=north のグリッドに組み立てる。
 * タイルは同時 8 本まで、進捗は onProgress(done, total)。
 */
export async function loadGsiTerrain(
	onProgress?: (done: number, total: number) => void,
): Promise<GsiTerrain> {
	const { lon0, lon1, lat0, lat1 } = GSI_BBOX;
	const z = GSI_ZOOM;

	const x0 = Math.floor(lonToTileX(lon0, z));
	const x1 = Math.floor(lonToTileX(lon1, z));
	const y0 = Math.floor(latToTileY(lat1, z));
	const y1 = Math.floor(latToTileY(lat0, z));
	const tilesX = x1 - x0 + 1;
	const tilesY = y1 - y0 + 1;
	const total = tilesX * tilesY;

	const tiles = new Map<string, Uint8ClampedArray | null>();
	let done = 0;

	const keys: { x: number; y: number }[] = [];
	for (let y = y0; y <= y1; y++)
		for (let x = x0; x <= x1; x++)
			keys.push({ x, y });

	// 小さな並列数で順に取得（サーバー負荷と進捗表示のバランス）。
	const CONCURRENCY = 8;
	for (let i = 0; i < keys.length; i += CONCURRENCY) {
		const batch = keys.slice(i, i + CONCURRENCY);
		const results = await Promise.all(
			batch.map(({ x, y }) => decodeTile(TILE_URL(z, x, y))),
		);
		results.forEach((data, k) => {
			const { x, y } = batch[k];
			tiles.set(`${x},${y}`, data);
			done += 1;
			onProgress?.(done, total);
		});
	}

	const W = GSI_GRID;
	const H = GSI_GRID;
	const heights = new Float32Array(W * H);
	let min = Infinity;
	let max = -Infinity;

	for (let j = 0; j < H; j++) {
		const v = j / (H - 1);
		const lat = lat1 - (lat1 - lat0) * v;
		const gy = latToTileY(lat, z) * TILE_SIZE;

		for (let i = 0; i < W; i++) {
			const u = i / (W - 1);
			const lon = lon0 + (lon1 - lon0) * u;
			const gx = lonToTileX(lon, z) * TILE_SIZE;

			// タイル内の小数座標（タイル境界は最近傍でクランプ）。
			const tx = Math.floor(gx / TILE_SIZE);
			const ty = Math.floor(gy / TILE_SIZE);
			const data = tiles.get(`${tx},${ty}`);
			const px = Math.min(TILE_SIZE - 1, Math.max(0, Math.floor(gx - tx * TILE_SIZE)));
			const py = Math.min(TILE_SIZE - 1, Math.max(0, Math.floor(gy - ty * TILE_SIZE)));

			let h = 0;
			if (data) {
				const o = (py * TILE_SIZE + px) * 4;
				h = decodeElevation(data[o], data[o + 1], data[o + 2]) ?? 0;
			}

			heights[j * W + i] = h;
			if (h < min) min = h;
			if (h > max) max = h;
		}
	}

	const meta: TerrainMeta = {
		lon0,
		lon1,
		lat0,
		lat1,
		W,
		H,
		min: Math.round(min),
		max: Math.round(max),
		landRatio: 0,
	};

	return { meta, heights, stats: { tiles: total, tilesX, tilesY } };
}
