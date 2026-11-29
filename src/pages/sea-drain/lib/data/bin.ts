import type { TerrainMeta } from '#lib/terrain';

/** 切り替え可能なデータセット 1 種。 */
export interface TerrainVariant {
	id: string;
	label: string;
	/** /data/ からの相対パス。 */
	src: string;
	attribution?: string;
	min: number;
	max: number;
}

/** 地形計算用に正規化したメタデータ。 */
export type TerrainFileMeta = TerrainMeta & {
	elevation: TerrainVariant[];
	imagery?: unknown;
};

export interface TerrainData {
	heights: Int16Array;
	variant: TerrainVariant;
}

/** Content-Length が取れる場合は読み込み進捗を通知しながら本体を取得する。 */
async function fetchBinary(
	url: string,
	onProgress?: (ratio: number) => void,
): Promise<ArrayBuffer> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);

	const total = Number(res.headers.get('content-length') ?? 0);
	if (!res.body || !onProgress || total <= 0) return res.arrayBuffer();

	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let loaded = 0;

	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		loaded += value.byteLength;
		onProgress(Math.min(1, loaded / total));
	}

	const out = new Uint8Array(loaded);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out.buffer;
}

/** `dataset.json` を読み、形式を検証して返す。 */
export async function loadTerrainMeta(metaUrl = '/data/dataset.json'): Promise<TerrainFileMeta> {
	const res = await fetch(metaUrl);
	if (!res.ok) throw new Error(`${metaUrl}: HTTP ${res.status}`);
	const meta = (await res.json()) as {
		bounds: { lon0: number; lon1: number; lat0: number; lat1: number };
		elevation: { width: number; height: number; format: string; row0: string; items: TerrainVariant[] };
		imagery?: unknown;
	};

	if (meta.elevation?.format !== 'int16-le' || meta.elevation?.row0 !== 'north') {
		throw new Error(`未対応の形式: ${meta.elevation?.format ?? '?'} / ${meta.elevation?.row0 ?? '?'}`);
	}
	if (!Array.isArray(meta.elevation.items) || meta.elevation.items.length === 0) {
		throw new Error(`${metaUrl}: elevation が空です`);
	}
	const { lon0, lon1, lat0, lat1 } = meta.bounds ?? {};
	const { width, height } = meta.elevation;
	if (![lon0, lon1, lat0, lat1].every(Number.isFinite) || lon0 >= lon1 || lat0 >= lat1 ||
		!Number.isInteger(width) || width < 2 || !Number.isInteger(height) || height < 2) {
		throw new Error(`${metaUrl}: 範囲またはグリッド寸法が不正です`);
	}
	return { lon0, lon1, lat0, lat1, width, height, elevation: meta.elevation.items, imagery: meta.imagery };
}

/** 指定した variant の高さグリッドを取得する。 */
export async function loadTerrainVariant(
	meta: TerrainFileMeta,
	id: string,
	srcBase = '/data/',
	onProgress?: (ratio: number) => void,
): Promise<TerrainData> {
	const variant = meta.elevation.find((v) => v.id === id);
	if (!variant) throw new Error(`未知のデータセット: ${id}`);

	const url = new URL(variant.src, new URL(srcBase, window.location.href)).href;
	const buffer = await fetchBinary(url, onProgress);

	const expected = meta.width * meta.height * 2;
	if (buffer.byteLength !== expected) {
		throw new Error(`${variant.src}: ${expected} bytes を期待、実際は ${buffer.byteLength}`);
	}

	return { heights: new Int16Array(buffer), variant };
}
