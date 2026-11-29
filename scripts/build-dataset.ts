import { randomUUID } from 'node:crypto';
import { rename, writeFile } from 'node:fs/promises';
import { datasetConfig } from './dataset-config.ts';
import { buildElevation } from './lib/build-elevation.ts';
import { buildImagery } from './lib/build-imagery.ts';

const outDir = new URL('../public/data/', import.meta.url);
const cacheDir = new URL('../.cache/', import.meta.url);

async function main() {
	const imagerySources = datasetConfig.plugins.flatMap((plugin) => plugin.imagery ?? []);

	const variantIds = datasetConfig.elevation.variants.map((variant) => variant.id);
	if (!variantIds.includes(datasetConfig.elevation.default)) throw new Error('unknown default elevation variant');

	const runId = randomUUID();
	const prefix = `datasets/${runId}/`;
	const runDir = new URL(prefix, outDir);
	const elevation = await buildElevation(datasetConfig, runDir, cacheDir);
	const textures = [];
	for (const source of imagerySources) {
		const texture = await buildImagery(datasetConfig, source, runDir, cacheDir);
		textures.push({ ...texture, src: prefix + texture.src });
	}

	const variants = elevation.variants.map((variant) => ({ ...variant, src: prefix + variant.src }));
	const dataset = { ...elevation, variants, generatedAt: new Date().toISOString(), textures };
	const temporaryPath = new URL(`dataset.${runId}.json.tmp`, outDir);
	await writeFile(temporaryPath, `${JSON.stringify(dataset, null, 2)}\n`);
	await rename(temporaryPath, new URL('dataset.json', outDir));
	console.log('ok: dataset.json');
}

await main();
