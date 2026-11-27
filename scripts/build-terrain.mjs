// 日本全域の GSI 標高タイル(dem_png) を取得し、2048² の int16 グリッドに
// 再サンプルして public/data/terrain.bin + terrain.json を書き出す。
//
//   node scripts/build-terrain.mjs
//
// 依存パッケージなし（PNG は zlib で自前デコード）。

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

const BBOX = { lon0: 122, lon1: 148, lat0: 20, lat1: 46 };
const ZOOM = 8;
const GRID = 2048;
const TILE = 256;
const CONCURRENCY = 8;
const OUT_DIR = new URL('../public/data/', import.meta.url);
// 取得済みタイルは使い回す（.cache/ は git 対象外）。
const CACHE_DIR = new URL('../.cache/gsi-dem/', import.meta.url);

const tileUrl = (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`;

const lonToTileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToTileY = (lat, z) => {
	const rad = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
};

/** 8bit RGB・非インターレースの PNG を RGBA ではなく RGB のまま返す。 */
function decodePng(buffer) {
	if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');

	let pos = 8;
	let width = 0;
	let height = 0;
	const idat = [];

	while (pos < buffer.length) {
		const length = buffer.readUInt32BE(pos);
		const type = buffer.toString('ascii', pos + 4, pos + 8);
		const data = buffer.subarray(pos + 8, pos + 8 + length);
		pos += 12 + length;

		if (type === 'IHDR') {
			width = data.readUInt32BE(0);
			height = data.readUInt32BE(4);
			const bitDepth = data[8];
			const colorType = data[9];
			const interlace = data[12];
			if (bitDepth !== 8 || colorType !== 2 || interlace !== 0) {
				throw new Error(`unsupported PNG: depth=${bitDepth} color=${colorType} interlace=${interlace}`);
			}
		} else if (type === 'IDAT') {
			idat.push(data);
		} else if (type === 'IEND') {
			break;
		}
	}

	const raw = inflateSync(Buffer.concat(idat));
	const bpp = 3;
	const stride = width * bpp;
	const out = Buffer.alloc(height * stride);
	let prev = Buffer.alloc(stride);
	let p = 0;

	for (let y = 0; y < height; y++) {
		const filter = raw[p++];
		const line = Buffer.from(raw.subarray(p, p + stride));
		p += stride;

		for (let i = 0; i < stride; i++) {
			const a = i >= bpp ? line[i - bpp] : 0;
			const b = prev[i];
			const c = i >= bpp ? prev[i - bpp] : 0;
			let value = line[i];
			if (filter === 1) value += a;
			else if (filter === 2) value += b;
			else if (filter === 3) value += (a + b) >> 1;
			else if (filter === 4) {
				const pa = Math.abs(b - c);
				const pb = Math.abs(a - c);
				const pc = Math.abs(a + b - 2 * c);
				value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			}
			line[i] = value & 0xff;
		}

		line.copy(out, y * stride);
		prev = line;
	}

	return { width, height, rgb: out };
}

/** RGB → 標高(m)。(128,0,0) は無効値で null。 */
function decodeElevation(r, g, b) {
	if (r === 128 && g === 0 && b === 0) return null;
	const x = r * 65536 + g * 256 + b;
	return (x >= 0x800000 ? x - 0x1000000 : x) * 0.01;
}

async function fetchTile(x, y) {
	const dir = new URL(`${ZOOM}/${x}/`, CACHE_DIR);
	const pngPath = new URL(`${y}.png`, dir);
	const missPath = new URL(`${y}.404`, dir);

	// 404（海・データ無し）もマーカーで覚えておく。
	if (existsSync(missPath)) return null;

	let png;
	if (existsSync(pngPath)) {
		png = await readFile(pngPath);
	} else {
		const res = await fetch(tileUrl(ZOOM, x, y));
		if (res.status === 404) {
			await mkdir(dir, { recursive: true });
			await writeFile(missPath, '');
			return null;
		}
		if (!res.ok) throw new Error(`tile ${ZOOM}/${x}/${y}: HTTP ${res.status}`);
		png = Buffer.from(await res.arrayBuffer());
		await mkdir(dir, { recursive: true });
		await writeFile(pngPath, png);
	}

	const { width, height, rgb } = decodePng(png);
	const heights = new Float32Array(width * height);
	for (let i = 0; i < heights.length; i++) {
		heights[i] = decodeElevation(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) ?? 0;
	}
	return { width, height, heights };
}

async function main() {
	const x0 = Math.floor(lonToTileX(BBOX.lon0, ZOOM));
	const x1 = Math.floor(lonToTileX(BBOX.lon1, ZOOM));
	const y0 = Math.floor(latToTileY(BBOX.lat1, ZOOM));
	const y1 = Math.floor(latToTileY(BBOX.lat0, ZOOM));
	const total = (x1 - x0 + 1) * (y1 - y0 + 1);

	console.log(`tiles: x ${x0}..${x1}, y ${y0}..${y1} = ${total}`);

	const tiles = new Map();
	const keys = [];
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push({ x, y });

	let done = 0;
	for (let i = 0; i < keys.length; i += CONCURRENCY) {
		const batch = keys.slice(i, i + CONCURRENCY);
		const results = await Promise.all(batch.map(({ x, y }) => fetchTile(x, y)));
		results.forEach((tile, k) => {
			if (tile) tiles.set(`${batch[k].x},${batch[k].y}`, tile);
			done += 1;
		});
		if (done % 20 === 0 || done === total) console.log(`  ${done}/${total}`);
	}

	/** タイル座標系のウィンドウ内をタイル横断でサンプル（range 外は 0）。 */
	const sample = (gx, gy) => {
		const tx = Math.floor(gx / TILE);
		const ty = Math.floor(gy / TILE);
		const tile = tiles.get(`${tx},${ty}`);
		if (!tile) return 0;
		const px = Math.min(TILE - 1, Math.max(0, Math.floor(gx - tx * TILE)));
		const py = Math.min(TILE - 1, Math.max(0, Math.floor(gy - ty * TILE)));
		return tile.heights[py * TILE + px];
	};

	const W = GRID;
	const H = GRID;
	const heights = new Int16Array(W * H);
	let min = Infinity;
	let max = -Infinity;
	let above = 0;

	for (let j = 0; j < H; j++) {
		const lat = BBOX.lat1 - ((BBOX.lat1 - BBOX.lat0) * j) / (H - 1);
		const gy = latToTileY(lat, ZOOM) * TILE;
		for (let i = 0; i < W; i++) {
			const lon = BBOX.lon0 + ((BBOX.lon1 - BBOX.lon0) * i) / (W - 1);
			const gx = lonToTileX(lon, ZOOM) * TILE;
			const h = Math.round(sample(gx, gy));
			heights[j * W + i] = h;
			if (h < min) min = h;
			if (h > max) max = h;
			if (h > 0) above += 1;
		}
	}

	await mkdir(OUT_DIR, { recursive: true });

	// int16 LE で書き出す（プラットフォームの endian に依存させない）。
	const bin = Buffer.alloc(heights.length * 2);
	for (let i = 0; i < heights.length; i++) bin.writeInt16LE(heights[i], i * 2);
	await writeFile(new URL('terrain.bin', OUT_DIR), bin);

	const meta = {
		...BBOX,
		W,
		H,
		format: 'int16-le',
		row0: 'north',
		zoom: ZOOM,
		sources: ['国土地理院 標高タイル dem_png'],
		min,
		max,
		landRatio: Number((above / heights.length).toFixed(4)),
		generatedAt: new Date().toISOString(),
	};
	await writeFile(new URL('terrain.json', OUT_DIR), `${JSON.stringify(meta, null, 2)}\n`);

	console.log(`ok: ${W}x${H}, min ${min}, max ${max}, land ${(meta.landRatio * 100).toFixed(1)}%`);
	console.log(`    bin ${(bin.length / 1024 / 1024).toFixed(1)} MiB`);
}

await main();
