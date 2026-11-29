import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { TileSource } from '../plugins/types.ts';

export async function fetchTile(
	source: TileSource,
	cacheDir: URL,
	zoom: number,
	x: number,
	y: number,
): Promise<Buffer | null> {
	const dir = new URL(`${zoom}/${x}/`, cacheDir);
	const tilePath = new URL(`${y}.${source.ext}`, dir);
	const missPath = new URL(`${y}.404`, dir);

	if (existsSync(missPath)) return null;
	if (existsSync(tilePath)) return readFile(tilePath);

	const response = await fetch(source.url(zoom, x, y));
	if (response.status === 404) {
		await mkdir(dir, { recursive: true });
		await writeFile(missPath, '');
		return null;
	}
	if (!response.ok) throw new Error(`${source.id} ${zoom}/${x}/${y}: HTTP ${response.status}`);

	const tile = Buffer.from(await response.arrayBuffer());
	await mkdir(dir, { recursive: true });
	await writeFile(tilePath, tile);
	return tile;
}
