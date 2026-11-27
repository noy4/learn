/** 標高グリッドの地理情報。`relief/terrain.ts` の TerrainMeta と構造互換。 */
export interface TerrainMeta {
	lon0: number;
	lon1: number;
	lat0: number;
	lat1: number;
	W: number;
	H: number;
	min: number;
	max: number;
	landRatio: number;
}

/** terrain.json の全フィールド。 */
export type TerrainFileMeta = TerrainMeta & {
	format: 'int16-le';
	row0: 'north';
	zoom?: number;
	sources?: string[];
	generatedAt?: string;
};

export interface TerrainData {
	meta: TerrainFileMeta;
	/** 標高グリッド（m, row0=north）。 */
	heights: Int16Array;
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

/**
 * `public/data/terrain.json` + `terrain.bin`（int16-le, row0=north）を読む。
 * scripts/build-terrain.mjs が生成する形式。
 */
export async function loadTerrainData(
	onProgress?: (ratio: number) => void,
	metaUrl = '/data/terrain.json',
): Promise<TerrainData> {
	const metaRes = await fetch(metaUrl);
	if (!metaRes.ok) throw new Error(`terrain.json: HTTP ${metaRes.status}`);
	const meta = (await metaRes.json()) as TerrainFileMeta;

	if (meta.format !== 'int16-le' || meta.row0 !== 'north') {
		throw new Error(`未対応の形式: ${meta.format ?? '?'} / ${meta.row0 ?? '?'}`);
	}

	const binUrl = new URL('terrain.bin', new URL(metaUrl, window.location.href)).href;
	const buffer = await fetchBinary(binUrl, onProgress);

	const expected = meta.W * meta.H * 2;
	if (buffer.byteLength !== expected) {
		throw new Error(`terrain.bin: ${expected} bytes を期待、実際は ${buffer.byteLength}`);
	}

	return { meta, heights: new Int16Array(buffer) };
}
