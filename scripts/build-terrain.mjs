// 日本全域の標高グリッドを生成する。
//   陸 : 国土地理院 標高タイル dem_png
//   海 : Terrarium (Mapzen elevation-tiles-prod / ETOPO1・GEBCO 由来)
// 同じグリッドで 3 種類（gsi / terrarium / merged）を出力し、フロントで
// 切り替えられるようにする。
//
//   node scripts/build-terrain.mjs
//
// 依存パッケージなし（PNG は zlib で自前デコード）。

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

const BBOX = { lon0: 127, lon1: 147, lat0: 26, lat1: 46 };
const ZOOM = 9;
const GRID = 4096;
const TILE = 256;
const CONCURRENCY = 8;
const OUT_DIR = new URL('../public/data/', import.meta.url);
const CACHE_DIR = new URL('../.cache/', import.meta.url);

const SOURCES = [
	{
		id: 'gsi',
		attribution: '国土地理院 標高タイル dem_png（陸）',
		cache: new URL('gsi-dem/', CACHE_DIR),
		url: (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/dem_png/${z}/${x}/${y}.png`,
		decode: decodeGsi,
	},
	{
		id: 'terrarium',
		attribution: 'Terrarium / ETOPO1・GEBCO（海）',
		cache: new URL('terrarium/', CACHE_DIR),
		url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
		decode: decodeTerrarium,
	},
];

const lonToTileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToTileY = (lat, z) => {
	const rad = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
};

/** 8bit RGB・非インターレースの PNG を RGB のまま返す。 */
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

/** GSI: 24bit 符号付き × 0.01m。(128,0,0) は欠損。 */
function decodeGsi(r, g, b) {
	if (r === 128 && g === 0 && b === 0) return null;
	const x = r * 65536 + g * 256 + b;
	const h = (x >= 0x800000 ? x - 0x1000000 : x) * 0.01;
	return h < -11000 || h > 9000 ? null : h;
}

/** Terrarium: (R*256 + G + B/256) - 32768 m。異常値は無効扱い。 */
function decodeTerrarium(r, g, b) {
	const h = r * 256 + g + b / 256 - 32768;
	return h < -11000 || h > 9000 ? null : h;
}

/** 取得済みキャッシュ優先でタイル PNG を返す。404 は null。 */
async function fetchTilePng(source, x, y) {
	const dir = new URL(`${ZOOM}/${x}/`, source.cache);
	const pngPath = new URL(`${y}.png`, dir);
	const missPath = new URL(`${y}.404`, dir);

	if (existsSync(missPath)) return null;
	if (existsSync(pngPath)) return readFile(pngPath);

	const res = await fetch(source.url(ZOOM, x, y));
	if (res.status === 404) {
		await mkdir(dir, { recursive: true });
		await writeFile(missPath, '');
		return null;
	}
	if (!res.ok) throw new Error(`${source.id} ${ZOOM}/${x}/${y}: HTTP ${res.status}`);

	const png = Buffer.from(await res.arrayBuffer());
	await mkdir(dir, { recursive: true });
	await writeFile(pngPath, png);
	return png;
}

async function main() {
	const x0 = Math.floor(lonToTileX(BBOX.lon0, ZOOM));
	const x1 = Math.floor(lonToTileX(BBOX.lon1, ZOOM));
	const y0 = Math.floor(latToTileY(BBOX.lat1, ZOOM));
	const y1 = Math.floor(latToTileY(BBOX.lat0, ZOOM));
	const total = (x1 - x0 + 1) * (y1 - y0 + 1);

	console.log(`tiles: x ${x0}..${x1}, y ${y0}..${y1} = ${total} × ${SOURCES.length} sources`);

	const W = GRID;
	const H = GRID;
	const cells = W * H;

	// ソースごとに 1 セルあたりの平均を取る（ソースは 1 セルに複数画素が入る）。
	const layers = SOURCES.map(() => ({ acc: new Float32Array(cells), cnt: new Uint16Array(cells) }));

	const lonScale = (W - 1) / (BBOX.lon1 - BBOX.lon0);
	const latScale = (H - 1) / (BBOX.lat1 - BBOX.lat0);

	/** タイルを出力グリッドへ加算する。 */
	const accumulate = (layer, decode, tile, tx, ty) => {
		const baseX = tx * TILE;
		const baseY = ty * TILE;

		for (let py = 0; py < TILE; py++) {
			const gy = baseY + py;
			const n = Math.PI - (2 * Math.PI * (gy + 0.5)) / (TILE * 2 ** ZOOM);
			const lat = (Math.atan(Math.sinh(n)) * 180) / Math.PI;
			const j = Math.round((BBOX.lat1 - lat) * latScale);
			if (j < 0 || j >= H) continue;
			const row = j * W;

			for (let px = 0; px < TILE; px++) {
				const o = (py * TILE + px) * 3;
				const e = decode(tile.rgb[o], tile.rgb[o + 1], tile.rgb[o + 2]);
				if (e === null) continue;

				const gx = baseX + px;
				const lon = (gx / (TILE * 2 ** ZOOM)) * 360 - 180;
				const i = Math.round((lon - BBOX.lon0) * lonScale);
				if (i < 0 || i >= W) continue;

				const k = row + i;
				layer.acc[k] += e;
				layer.cnt[k] += 1;
			}
		}
	};

	const keys = [];
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push({ x, y });

	let done = 0;
	for (let i = 0; i < keys.length; i += CONCURRENCY) {
		const batch = keys.slice(i, i + CONCURRENCY);
		const results = await Promise.all(
			batch.map(async ({ x, y }) => {
				const pngs = await Promise.all(SOURCES.map((s) => fetchTilePng(s, x, y)));
				return { x, y, pngs };
			}),
		);
		for (const { x, y, pngs } of results) {
			pngs.forEach((png, s) => {
				if (png) accumulate(layers[s], SOURCES[s].decode, decodePng(png), x, y);
			});
			done += 1;
		}
		if (done % 100 === 0 || done === total) console.log(`  ${done}/${total}`);
	}

	// 同一グリッドで 3 種類を出力する。合成は GSI 優先、欠損は Terrarium。
	const gsi = layers[0];
	const terrarium = layers[1];

	const pick = (k, sources) => {
		for (const id of sources) {
			const layer = id === 'gsi' ? gsi : terrarium;
			if (layer.cnt[k] > 0) return Math.round(layer.acc[k] / layer.cnt[k]);
		}
		return 0;
	};

	const outputs = [
		{ id: 'gsi', label: 'GSI', src: 'gsi.bin', sources: ['gsi'] },
		{ id: 'terrarium', label: 'Terrarium', src: 'terrarium.bin', sources: ['terrarium'] },
		{ id: 'merged', label: '合成', src: 'merged.bin', sources: ['gsi', 'terrarium'] },
	];

	const variants = [];

	for (const out of outputs) {
		const heights = new Int16Array(cells);
		let min = Infinity;
		let max = -Infinity;
		let above = 0;

		for (let k = 0; k < cells; k++) {
			const h = pick(k, out.sources);
			heights[k] = h;
			if (h < min) min = h;
			if (h > max) max = h;
			if (h > 0) above += 1;
		}

		const bin = Buffer.alloc(heights.length * 2);
		for (let i = 0; i < heights.length; i++) bin.writeInt16LE(heights[i], i * 2);
		await mkdir(OUT_DIR, { recursive: true });
		await writeFile(new URL(out.src, OUT_DIR), bin);

		variants.push({
			id: out.id,
			label: out.label,
			src: out.src,
			min,
			max,
			landRatio: Number((above / cells).toFixed(4)),
			attribution: SOURCES.filter((source) => out.sources.includes(source.id))
				.map((source) => source.attribution)
				.join(' / '),
		});

		console.log(`  ${out.src}: ${(bin.length / 1024 / 1024).toFixed(1)} MiB, min ${min}, max ${max}`);
	}

	const meta = {
		...BBOX,
		W,
		H,
		format: 'int16-le',
		row0: 'north',
		zoom: ZOOM,
		sources: ['国土地理院 標高タイル dem_png（陸）', 'Terrarium / ETOPO1・GEBCO（海）'],
		variants,
		default: 'merged',
		generatedAt: new Date().toISOString(),
	};
	await writeFile(new URL('terrain.json', OUT_DIR), `${JSON.stringify(meta, null, 2)}\n`);

	console.log(`ok: ${W}x${H}, zoom ${ZOOM}, variants ${variants.map((v) => v.id).join(' / ')}`);
}

await main();
