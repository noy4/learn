import { mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { DatasetConfig } from '../dataset-config.ts';
import type { ImagerySource } from '../plugins/types.ts';
import { fetchTile } from './fetch-tile.ts';
import { latToTileY, lonToTileX } from './tile-coordinates.ts';

const TILE = 256;
const CONCURRENCY = 8;

export async function buildImagery(
	config: DatasetConfig,
	outDir: URL,
	prefix: string,
) {
	const sources = config.plugins.flatMap((plugin) => plugin.imagery ?? []);
	const imagery = [];
	for (const source of sources) {
		imagery.push(await buildImage(config, source, outDir, prefix));
	}
	return imagery;
}

async function buildImage(
	config: DatasetConfig,
	source: ImagerySource,
	outDir: URL,
	prefix: string,
) {
	const { bounds, cacheDir, imagery: { zoom, grid } } = config;
	const x0 = Math.floor(lonToTileX(bounds.lon0, zoom));
	const x1 = Math.floor(lonToTileX(bounds.lon1, zoom));
	const y0 = Math.floor(latToTileY(bounds.lat1, zoom));
	const y1 = Math.floor(latToTileY(bounds.lat0, zoom));
	const keys: { x: number; y: number }[] = [];
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push({ x, y });

	console.log(`source: ${source.id}, zoom ${zoom}, tiles x ${x0}..${x1}, y ${y0}..${y1} = ${keys.length}`);
	const tiles = new Map<string, Buffer>();
	for (let offset = 0; offset < keys.length; offset += CONCURRENCY) {
		const batch = keys.slice(offset, offset + CONCURRENCY);
		const results = await Promise.all(batch.map(async ({ x, y }) => {
			const buffer = await fetchTile(source, new URL(`${source.id}/`, cacheDir), zoom, x, y);
			const data = buffer ? await sharp(buffer).resize(TILE, TILE).ensureAlpha().raw().toBuffer() : null;
			return { x, y, data };
		}));
		for (const { x, y, data } of results) if (data) tiles.set(`${x},${y}`, data);
		const done = offset + batch.length;
		if (done % 200 === 0 || done === keys.length) console.log(`  fetched ${done}/${keys.length}`);
	}

	console.log('  resampling to equal-lat grid...');
	const raw = Buffer.alloc(grid * grid * 4);
	const lonScale = (grid - 1) / (bounds.lon1 - bounds.lon0);
	const latScale = (grid - 1) / (bounds.lat1 - bounds.lat0);
	for (let j = 0; j < grid; j++) {
		const lat = bounds.lat1 - j / latScale;
		const globalY = latToTileY(lat, zoom) * TILE;
		const ty = Math.floor(globalY / TILE);
		const py = Math.min(Math.floor(globalY - ty * TILE), TILE - 1);
		for (let i = 0; i < grid; i++) {
			const lon = bounds.lon0 + i / lonScale;
			const globalX = lonToTileX(lon, zoom) * TILE;
			const tx = Math.floor(globalX / TILE);
			const px = Math.min(Math.floor(globalX - tx * TILE), TILE - 1);
			const tile = tiles.get(`${tx},${ty}`);
			if (tile) tile.copy(raw, (j * grid + i) * 4, (py * TILE + px) * 4, (py * TILE + px) * 4 + 4);
		}
		if (j % 1024 === 0) console.log(`  resample ${j}/${grid}`);
	}
	tiles.clear();

	const src = `${source.id}-z${zoom}.webp`;
	const outPath = fileURLToPath(new URL(src, outDir));
	await mkdir(outDir, { recursive: true });
	await sharp(raw, { raw: { width: grid, height: grid, channels: 4 } })
		.webp({ quality: 90, effort: 4, alphaQuality: 100 })
		.toFile(outPath);
	const { size } = await stat(outPath);
	console.log(`  ${src}: ${grid}x${grid}, ${(size / 1024 / 1024).toFixed(1)} MiB`);

	return {
		id: source.id,
		label: source.label,
		src: prefix + src,
		attribution: source.attribution,
	};
}
