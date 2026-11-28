// 地形のテクスチャ（空中写真・地図タイル）を 1 枚の画像に合成する。
// 出力は標高グリッド（build-terrain.mjs）と同じ「等間隔緯度・経度」の 4096² /
// GRID² 画像で、UV をそのまま貼れる。terrain.json の `textures` に追記する。
//
//   node scripts/build-imagery.mjs [--source=esri-imagery] [--zoom=9] [--grid=8192]
//
// mercator タイルを一点ずつ「等緯度グリッド」へ再投影する（最近傍）。
// sharp の resize では mercator の緯度非線形を吸収できないため自前で行う。

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const BBOX = { lon0: 127, lon1: 147, lat0: 26, lat1: 46 };
const TILE = 256;
const CONCURRENCY = 8;
const OUT_DIR = new URL('../public/data/', import.meta.url);
const CACHE_DIR = new URL('../.cache/', import.meta.url);

const argv = Object.fromEntries(
	process.argv.slice(2).map((arg) => {
		const [key, value = 'true'] = arg.replace(/^--/, '').split('=');
		return [key, value];
	}),
);
const SOURCE_ID = argv.source ?? 'esri-imagery';
const ZOOM = Number(argv.zoom ?? 9);
const GRID = Number(argv.grid ?? 8192);

/** 追加候補はここに並べる。id はキャッシュ・出力ファイル名に使う。 */
const SOURCES = [
	{
		id: 'esri-imagery',
		label: 'Esri World Imagery',
		ext: 'jpg',
		attribution: 'Esri, Maxar, Earthstar Geographics',
		url: (z, x, y) =>
			`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
	},
	{
		id: 'gsi-ort',
		label: '国土地理院 空中写真',
		ext: 'jpg',
		attribution: '国土地理院 空中写真 (ort)',
		url: (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/ort/${z}/${x}/${y}.jpg`,
	},
	{
		id: 'gsi-relief',
		label: '国土地理院 色別標高図',
		ext: 'png',
		attribution: '国土地理院 色別標高図 (relief)',
		url: (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/relief/${z}/${x}/${y}.png`,
	},
];

const source = SOURCES.find((s) => s.id === SOURCE_ID);
if (!source) {
	throw new Error(`unknown source: ${SOURCE_ID} (available: ${SOURCES.map((s) => s.id).join(', ')})`);
}

const lonToTileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const latToTileY = (lat, z) => {
	const rad = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z;
};

/** 画像取得。404 はキャッシュマーカーで記憶する。 */
async function fetchTile(x, y) {
	const dir = new URL(`${source.id}/${ZOOM}/${x}/`, CACHE_DIR);
	const imgPath = new URL(`${y}.${source.ext}`, dir);
	const missPath = new URL(`${y}.404`, dir);

	if (existsSync(missPath)) return null;
	if (existsSync(imgPath)) return readFile(imgPath);

	const res = await fetch(source.url(ZOOM, x, y));
	if (res.status === 404) {
		await mkdir(dir, { recursive: true });
		await writeFile(missPath, '');
		return null;
	}
	if (!res.ok) throw new Error(`${source.id} ${ZOOM}/${x}/${y}: HTTP ${res.status}`);

	const buffer = Buffer.from(await res.arrayBuffer());
	await mkdir(dir, { recursive: true });
	await writeFile(imgPath, buffer);
	return buffer;
}

/** タイル 1 枚を RGBA の 256² に展開する。失敗時は null。 */
async function decodeTile(x, y) {
	const buffer = await fetchTile(x, y);
	if (!buffer) return null;
	const { data } = await sharp(buffer)
		.resize(TILE, TILE)
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	return data;
}

/**
 * 等間隔緯度・経度の GRID² グリッドを埋める。
 * 各出力ピクセルの (lon,lat) を web mercator の画素座標へ変換し、
 * 該当タイルの画素を最近傍で拾う。これで mercator の緯度歪みが消える。
 */
function resample(decodeCache, x0, y0) {
	const out = Buffer.alloc(GRID * GRID * 4, 0);
	const lonScale = (GRID - 1) / (BBOX.lon1 - BBOX.lon0);
	const latScale = (GRID - 1) / (BBOX.lat1 - BBOX.lat0);

	for (let j = 0; j < GRID; j++) {
		const lat = BBOX.lat1 - j / latScale;
		const rad = (lat * Math.PI) / 180;
		// グローバル画素座標（タイル全体を通した通し番号）
		const globalY = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** ZOOM * TILE;
		const ty = Math.floor(globalY / TILE);
		const py = Math.floor(globalY - ty * TILE);
		const localY = Math.min(py, TILE - 1);

		for (let i = 0; i < GRID; i++) {
			const lon = BBOX.lon0 + i / lonScale;
			const globalX = lonToTileX(lon, ZOOM) * TILE;
			const tx = Math.floor(globalX / TILE);
			const px = Math.min(Math.floor(globalX - tx * TILE), TILE - 1);

			const tile = decodeCache.get(`${tx},${ty}`);
			const dst = (j * GRID + i) * 4;
			if (!tile) {
				out[dst + 3] = 0;
				continue;
			}
			const src = (localY * TILE + px) * 4;
			out[dst] = tile[src];
			out[dst + 1] = tile[src + 1];
			out[dst + 2] = tile[src + 2];
			out[dst + 3] = tile[src + 3];
		}
		if (j % 1024 === 0) console.log(`  resample ${j}/${GRID}`);
	}

	return out;
}

async function main() {
	const x0 = Math.floor(lonToTileX(BBOX.lon0, ZOOM));
	const x1 = Math.floor(lonToTileX(BBOX.lon1, ZOOM));
	const y0 = Math.floor(latToTileY(BBOX.lat1, ZOOM));
	const y1 = Math.floor(latToTileY(BBOX.lat0, ZOOM));
	const total = (x1 - x0 + 1) * (y1 - y0 + 1);

	console.log(`source: ${source.id}, zoom ${ZOOM}, tiles x ${x0}..${x1}, y ${y0}..${y1} = ${total}`);

	const keys = [];
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push({ x, y });

	// デコード済みタイルを保持しながら進める。
	const decodeCache = new Map();
	let done = 0;
	for (let i = 0; i < keys.length; i += CONCURRENCY) {
		const batch = keys.slice(i, i + CONCURRENCY);
		const decoded = await Promise.all(batch.map(async ({ x, y }) => ({ x, y, data: await decodeTile(x, y) })));
		for (const { x, y, data } of decoded) if (data) decodeCache.set(`${x},${y}`, data);
		done += batch.length;
		if (done % 200 === 0 || done === total) console.log(`  fetched ${done}/${total}`);
	}

	console.log('  resampling to equal-lat grid…');
	const raw = resample(decodeCache, x0, y0);
	decodeCache.clear();

	const outFile = `${source.id}-z${ZOOM}.webp`;
	const outPath = new URL(outFile, OUT_DIR).pathname;
	await mkdir(OUT_DIR, { recursive: true });
	await sharp(raw, { raw: { width: GRID, height: GRID, channels: 4 } })
		.webp({ quality: 90, effort: 4, alphaQuality: 100 })
		.toFile(outPath);

	const stat = await readFile(outPath);
	console.log(`  ${outFile}: ${GRID}x${GRID}, ${(stat.length / 1024 / 1024).toFixed(1)} MiB`);

	const metaPath = new URL('terrain.json', OUT_DIR);
	let meta = { ...BBOX };
	if (existsSync(metaPath)) meta = JSON.parse(await readFile(metaPath, 'utf8'));

	const textures = (meta.textures ?? []).filter((t) => t.id !== source.id);
	textures.push({
		id: source.id,
		label: source.label,
		src: outFile,
		zoom: ZOOM,
		projection: 'equirectangular', // 等間隔緯度経度（UV 直結）
		attribution: source.attribution,
	});
	meta.textures = textures;
	await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
	console.log(`ok: terrain.json textures → ${textures.map((t) => t.id).join(' / ')}`);
}

await main();
