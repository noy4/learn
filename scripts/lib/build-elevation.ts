import { mkdir, writeFile } from 'node:fs/promises';
import type { DatasetConfig } from '../dataset-config.ts';
import { decodePng } from './decode-png.ts';
import { fetchTile } from './fetch-tile.ts';
import { latToTileY, lonToTileX } from './tile-coordinates.ts';

const TILE = 256;
const CONCURRENCY = 8;

export async function buildElevation(config: DatasetConfig, outDir: URL, prefix: string) {
	const { bounds, elevation, cacheDir } = config;
	const { zoom, grid, outputs } = elevation;
	const sources = config.plugins.flatMap((plugin) => plugin.elevation ?? []);
	const sourceIds = new Set(sources.map((source) => source.id));
	for (const output of outputs) {
		for (const id of output.sources) {
			if (!sourceIds.has(id)) throw new Error(`unknown elevation source: ${id}`);
		}
	}

	const x0 = Math.floor(lonToTileX(bounds.lon0, zoom));
	const x1 = Math.floor(lonToTileX(bounds.lon1, zoom));
	const y0 = Math.floor(latToTileY(bounds.lat1, zoom));
	const y1 = Math.floor(latToTileY(bounds.lat0, zoom));
	const cells = grid * grid;
	const layers = sources.map(() => ({ acc: new Float32Array(cells), cnt: new Uint16Array(cells) }));
	const lonScale = (grid - 1) / (bounds.lon1 - bounds.lon0);
	const latScale = (grid - 1) / (bounds.lat1 - bounds.lat0);

	const keys: { x: number; y: number }[] = [];
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keys.push({ x, y });

	console.log(`tiles: x ${x0}..${x1}, y ${y0}..${y1} = ${keys.length} × ${sources.length} sources`);
	for (let offset = 0; offset < keys.length; offset += CONCURRENCY) {
		const batch = keys.slice(offset, offset + CONCURRENCY);
		const results = await Promise.all(batch.map(async ({ x, y }) => ({
			x,
			y,
			tiles: await Promise.all(sources.map((source) =>
				fetchTile(source, new URL(`${source.id}/`, cacheDir), zoom, x, y))),
		})));

		for (const { x, y, tiles } of results) {
			tiles.forEach((buffer, index) => {
				if (!buffer) return;
				const tile = decodePng(buffer);
				if (tile.width !== TILE || tile.height !== TILE) throw new Error('invalid elevation tile size');
				const layer = layers[index];
				const decode = sources[index].decode;
				for (let py = 0; py < TILE; py++) {
					const gy = y * TILE + py;
					const n = Math.PI - (2 * Math.PI * (gy + 0.5)) / (TILE * 2 ** zoom);
					const lat = (Math.atan(Math.sinh(n)) * 180) / Math.PI;
					const j = Math.round((bounds.lat1 - lat) * latScale);
					if (j < 0 || j >= grid) continue;
					for (let px = 0; px < TILE; px++) {
						const o = (py * TILE + px) * 3;
						const height = decode(tile.rgb[o], tile.rgb[o + 1], tile.rgb[o + 2]);
						if (height === null) continue;
						const lon = ((x * TILE + px) / (TILE * 2 ** zoom)) * 360 - 180;
						const i = Math.round((lon - bounds.lon0) * lonScale);
						if (i < 0 || i >= grid) continue;
						const k = j * grid + i;
						layer.acc[k] += height;
						layer.cnt[k] += 1;
					}
				}
			});
		}
		const done = offset + batch.length;
		if (done % 100 === 0 || done === keys.length) console.log(`  ${done}/${keys.length}`);
	}

	await mkdir(outDir, { recursive: true });
	const result = [];
	for (const output of outputs) {
		const indices = output.sources.map((id) => sources.findIndex((source) => source.id === id));
		const bin = Buffer.alloc(cells * 2);
		let min = Infinity;
		let max = -Infinity;
		for (let k = 0; k < cells; k++) {
			let height = 0;
			for (const index of indices) {
				const layer = layers[index];
				if (layer.cnt[k] > 0) {
					height = Math.round(layer.acc[k] / layer.cnt[k]);
					break;
				}
			}
			bin.writeInt16LE(height, k * 2);
			min = Math.min(min, height);
			max = Math.max(max, height);
		}
		const src = `${output.id}.bin`;
		await writeFile(new URL(src, outDir), bin);
		result.push({
			id: output.id,
			label: output.label,
			src: prefix + src,
			min,
			max,
			attribution: indices.map((index) => sources[index].attribution).join(' / '),
		});
		console.log(`  ${src}: ${(bin.length / 1024 / 1024).toFixed(1)} MiB, min ${min}, max ${max}`);
	}

	return {
		width: grid,
		height: grid,
		format: 'int16-le',
		row0: 'north',
		items: result,
	};
}
